import type { CollectionMe } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test, vi } from "vite-plus/test";
import { simStore } from "../../lib/collection-sim";
import { CollectionHub, equipErrorMessage, equipPick } from "./collection-page";
import { packCounts, overallCompletion } from "./collection-model";
import { CollectionApiError } from "../../lib/collection-api";

const item = (id: string, over: Partial<CollectionMe["border"][number]> = {}): CollectionMe["border"][number] => ({
  id,
  name: id,
  rarity: "rare",
  owned: false,
  equipped: false,
  rules: [{ kind: "level", level: 12 }],
  requirement: "Level 12",
  seasons: [],
  grandfathered: false,
  animated: false,
  ...over,
});

const fixture = {
  context: { level: 3, cards_owned: 0, trophy_place: null, season_rank: null, badges: [], seasons: [] },
  equipped: { border: "none", name_style: "plain", card_style: "default", background: "none" },
  progress: { border: { owned: 1, total: 3 }, overall: { owned: 1, total: 3 } },
  completion: 0.33,
  cards: {
    unique: 0,
    total: 0,
    slots: 0,
    slot_total: 0,
    packs_waiting: 3,
    packs_by_kind: { standard: 2, god: 1 },
    trophies: 0,
  },
  cosmetics: [],
  border: [
    item("none", { owned: true, equipped: true, rules: [{ kind: "always" }], requirement: "Free" }),
    item("shimmer", { animated: true }),
    item("season-top10", { seasons: [{ season: "2026-Q4", label: "2026-Q4 Top 10" }], grandfathered: true }),
  ],
  name_style: [],
  card_style: [],
  background: [],
  achievements: [],
  badges: [],
  season_rewards: [],
} as unknown as CollectionMe;

const html = (admin = false) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/collection?tab=borders"]}>
        <CollectionHub data={fixture} name="Ana Test" isAdmin={admin} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("collection hub", () => {
  test("shows counts, locked requirement text, season labels and the kept-from-before mark", () => {
    const out = html();
    expect(out).toContain("Collection");
    expect(out).toContain("1 of 3 collected");
    expect(out).toContain("Locked: Level 12");
    expect(out).toContain("2026-Q4 Top 10");
    expect(out).toContain("Kept from before");
    expect(out).not.toContain("Simulation");
  });

  test("only admins see the simulation switch", () => {
    expect(html(true)).toContain("Simulation");
  });

  test("pack counts by kind skip empty kinds", () => {
    expect(packCounts(fixture.cards.packs_by_kind)).toEqual([
      { kind: "standard", count: 2 },
      { kind: "god", count: 1 },
    ]);
    expect(overallCompletion({ border: { owned: 1, total: 4 }, achievements: { owned: 1, total: 4 } })).toBe(0.25);
  });
});

describe("equip", () => {
  test("in the simulation nothing is written, no fetch", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const write = vi.fn();
    const simulate = vi.fn((pick) => simStore.equip(pick));
    const wrote = await equipPick({ simulated: true, pick: { border: "shimmer" }, write, simulate });
    expect(wrote).toBe(false);
    expect(write).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(simStore.get().equipped.border).toBe("shimmer");
    simStore.reset();
    vi.unstubAllGlobals();
  });

  test("for real it writes, and a locked answer shows the server message", async () => {
    const write = vi.fn(async () => undefined);
    expect(await equipPick({ simulated: false, pick: { border: "none" }, write, simulate: vi.fn() })).toBe(true);
    expect(write).toHaveBeenCalledWith({ border: "none" });
    expect(equipErrorMessage(new CollectionApiError(403, "locked", { message: "Reach level 12" }))).toBe(
      "Reach level 12",
    );
    expect(equipErrorMessage(new CollectionApiError(403, "locked", null))).toBe("That one is still locked.");
  });
});
