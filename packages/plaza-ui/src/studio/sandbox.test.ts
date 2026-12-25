import {
  ACTIVE_CARDS,
  ALL_CARD_BY_ID,
  CardsMe,
  CollectionMe,
  CollectionStudio,
  COSMETIC_KINDS,
  COSMETICS,
  DailyPackClaim,
  DailyPackStatus,
  DEFAULT_STYLES,
  ITEM_PACK_KINDS,
  ITEM_PACK_SPECS,
  ItemPacksMe,
  Me,
  OpenedItemPack,
  OpenedPack,
  PACK_KINDS,
  PACK_SPECS,
  PeopleStyles,
  rulesOpen,
  SHOP_ITEMS,
  ShowcaseMe,
  type CollectionItem,
} from "@plaza/contracts";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { createSandbox, type Sandbox, type StudioMode } from "./sandbox";

/** What the server sends, small: every style, the shop's gadgets, two achievements (one secret), the covers. */
const styleItems = (kind: (typeof COSMETIC_KINDS)[number]): CollectionItem[] =>
  COSMETICS[kind].map((def) => ({
    id: def.id,
    name: def.name,
    rarity: def.rarity,
    owned: rulesOpen(def.rules, { level: 1 }),
    equipped: DEFAULT_STYLES[kind] === def.id,
    rules: [...def.rules],
    requirement: "",
    seasons: [],
    grandfathered: false,
    animated: false,
    unlocked_at: null,
  }));
const achievement = (code: string, hidden: boolean) => ({
  code,
  group: "work" as const,
  name: `Name ${code}`,
  emoji: "🏅",
  description: "How to get it",
  hint: "A riddle",
  unit: "",
  value: 0,
  tiers: [{ tier: 40 as const, threshold: 5, awarded_at: null, held_by: 0, xp: 5 }],
  hidden,
  unlocked_at: null,
});
const parsed = CollectionStudio.safeParse({
  seasons: [],
  cosmetics: SHOP_ITEMS.filter((item) => item.kind === "item").map((item) => ({
    ...styleItems("border")[0]!,
    id: `gadget:${item.value}`,
    field: "gadget",
    value: item.value,
    name: item.name,
    rarity: item.rarity,
    rules: [...item.rules],
    owned: false,
    equipped: false,
  })),
  ...Object.fromEntries(COSMETIC_KINDS.map((kind) => [kind, styleItems(kind)])),
  achievements: [achievement("open", false), achievement("secret", true)],
  season_rewards: [],
  covers: [
    { id: "bara", name: "Bara", unlocked: true, requirement: "Free" },
    { id: "gold", name: "Gold", unlocked: false, requirement: "Reach level 20" },
  ],
});

const real = vi.fn(() => Promise.reject(new Error("the studio must not use the network")));
let box: Sandbox;
beforeEach(() => {
  vi.stubGlobal("fetch", real);
  expect(parsed.error).toBeUndefined();
  box = createSandbox({ data: parsed.data!, mode: "new" });
});
afterEach(() => {
  expect(real).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

const send = (method: string, path: string, body?: unknown) =>
  box.fetch(`/plaza/api${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const get = async (path: string) => (await send("GET", path)).json();
const as = (mode: StudioMode) => box.reset(mode);

test("every answer fits the contract the pages parse, in both modes", async () => {
  for (const mode of ["everything", "new"] as const) {
    as(mode);
    Me.parse(await get("/me"));
    CardsMe.parse(await get("/cards/me"));
    CollectionMe.parse(await get("/collection/me"));
    ItemPacksMe.parse(await get("/packs/me"));
    DailyPackStatus.parse(await get("/cards/daily"));
    ShowcaseMe.parse(await get("/lobby/showcase"));
    PeopleStyles.parse(await get("/collection/styles?sub=studio&looks=1"));
  }
});

test("everything owned means everything; a new member has only what is free", async () => {
  as("everything");
  const all = CollectionMe.parse(await get("/collection/me"));
  expect(all.completion).toBe(1);
  expect([...all.border, ...all.background, ...all.cosmetics].every((item) => item.owned)).toBe(true);
  expect(all.achievements.map((a) => a.name)).toEqual(["Name open", "Name secret"]);
  expect(CardsMe.parse(await get("/cards/me")).covers.every((cover) => cover.unlocked)).toBe(true);

  as("new");
  const none = CollectionMe.parse(await get("/collection/me"));
  expect(none.cards.unique).toBe(0);
  expect(none.border.some((item) => !item.owned)).toBe(true);
  expect(none.border.find((item) => item.equipped)?.id).toBe(DEFAULT_STYLES.border);
  expect(none.achievements.find((a) => a.code === "secret")).toMatchObject({ name: "???", description: "A riddle" });
});

test("every card pack opens with its own size and theme, once", async () => {
  for (const kind of PACK_KINDS) {
    const [id] = box.stock({ kind, category: "flanges" }, 1);
    const pack = OpenedPack.parse(await (await send("POST", `/cards/packs/${id}/open`)).json());
    expect(pack.cards).toHaveLength(PACK_SPECS[kind].size);
    expect(pack.cards.every((card) => ALL_CARD_BY_ID.get(card.card_id)?.collection === "flanges")).toBe(true);
    expect(await (await send("POST", `/cards/packs/${id}/open`)).json()).toEqual(pack);
  }
  expect(CardsMe.parse(await get("/cards/me")).packs).toHaveLength(0);
  expect(CollectionMe.parse(await get("/collection/me")).context.packs_opened).toBe(PACK_KINDS.length);
});

test("opened cards and items join the new member's collection", async () => {
  const [id] = box.stock({ kind: "god", category: null }, 3);
  await send("POST", `/cards/packs/${id}/open`);
  expect(CollectionMe.parse(await get("/collection/me")).cards.unique).toBeGreaterThan(0);
  expect(CardsMe.parse(await get("/cards/me")).packs).toHaveLength(2);

  for (const kind of ITEM_PACK_KINDS) {
    const [item] = box.stock({ kind, category: null }, 1);
    const pack = OpenedItemPack.parse(await (await send("POST", `/packs/items/${item}/open`)).json());
    expect(pack.items).toHaveLength(ITEM_PACK_SPECS[kind].size);
    const owned = new Set(ItemPacksMe.parse(await get("/packs/me")).owned.map((row) => row.key));
    expect(pack.items.every((row) => owned.has(row.key))).toBe(true);
  }
});

test("the shop charges once per request and refuses what is owned", async () => {
  const item = SHOP_ITEMS.find((candidate) => candidate.kind === "border")!;
  const body = { item: item.key, request_id: crypto.randomUUID() };
  expect((await send("POST", "/packs/buy", body)).status).toBe(201);
  expect(await (await send("POST", "/packs/buy", body)).json()).toMatchObject({ created: false });
  expect((await send("POST", "/packs/buy", { ...body, request_id: crypto.randomUUID() })).status).toBe(409);
  expect(ItemPacksMe.parse(await get("/packs/me")).coins.spent).toBe(item.price);
  expect((await send("PUT", "/collection/equip", { border: item.value })).status).toBe(200);
  expect(CollectionMe.parse(await get("/collection/me")).equipped.border).toBe(item.value);
});

test("locked picks stay locked for a new member", async () => {
  const locked = CollectionMe.parse(await get("/collection/me")).border.find((item) => !item.owned)!;
  expect((await send("PUT", "/collection/equip", { border: locked.id })).status).toBe(403);
  expect((await send("PUT", "/cards/cover", { cover: "gold" })).status).toBe(403);
  as("everything");
  expect((await send("PUT", "/collection/equip", { border: locked.id })).status).toBe(200);
  expect((await send("PUT", "/cards/cover", { cover: "gold" })).status).toBe(204);
});

test("the daily pack is claimed once", async () => {
  expect(DailyPackClaim.parse(await (await send("POST", "/cards/daily/claim")).json()).created).toBe(true);
  expect(DailyPackClaim.parse(await (await send("POST", "/cards/daily/claim")).json()).created).toBe(false);
  expect(DailyPackStatus.parse(await get("/cards/daily")).claimable).toBe(false);
});

test("starting over forgets everything; an unknown path is a 404, never a request", async () => {
  const [id] = box.stock({ kind: "elite", category: null }, 1);
  await send("POST", `/cards/packs/${id}/open`);
  as("new");
  expect(CardsMe.parse(await get("/cards/me")).owned).toHaveLength(0);
  as("everything");
  expect(CardsMe.parse(await get("/cards/me")).totals.unique).toBe(ACTIVE_CARDS.length);
  expect((await send("GET", "/lobby/anything")).status).toBe(404);
});

/** A page that starts calling something new must be answered here too, or the studio shows an error in its place. */
test("the api files behind the studio's pages call only paths the sandbox answers", async () => {
  const lib = new URL("../lib/", import.meta.url);
  const files = ["cards-api.ts", "packs-api.ts", "collection-api.ts"].filter((f) => readdirSync(lib).includes(f));
  const NOT_IN_STUDIO = ["/collection/presets", "/packs/visit"];
  const paths = files.flatMap((file) =>
    [...readFileSync(new URL(file, lib), "utf8").matchAll(/(?:apiFetch|call(?:<[^>]*>)?)\(\s*["`](\/[^"`?$]*)/g)].map(
      (match) => match[1]!,
    ),
  );
  expect(paths.length).toBeGreaterThan(8);
  for (const path of new Set(paths)) {
    if (NOT_IN_STUDIO.some((known) => path.startsWith(known)) || path.endsWith("/")) continue;
    const answers = await Promise.all(["GET", "POST", "PUT"].map((method) => send(method, path, {})));
    expect(
      answers.some((answer) => answer.status !== 404),
      path,
    ).toBe(true);
  }
});
