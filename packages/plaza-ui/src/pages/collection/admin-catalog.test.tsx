import { summarizeCategories, type CatalogItem, type CollectionCatalog } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vite-plus/test";
import type { CollectionMe } from "@plaza/contracts";
import { simulateCardsMe } from "../../lib/collection-sim-cards";
import { AdminCatalogView } from "./admin-catalog";
import { catalogMeta, sharePercent } from "./admin-catalog-parts";
import { CollectionHub } from "./collection-page";

const row = (over: Partial<CatalogItem>): CatalogItem => ({
  id: "x",
  category: "border",
  group: null,
  series: null,
  name: "X",
  rarity: "rare",
  tier: null,
  requirement: "Level 8",
  rules: [],
  released: true,
  hidden: false,
  animated: false,
  owned_by: 0,
  owned_pct: 0,
  emoji: null,
  note: null,
  card: null,
  tiers: [],
  pack: null,
  ...over,
});

const items: CatalogItem[] = [
  row({ id: "rare", name: "Duplex ring", owned_by: 3, owned_pct: 0.25 }),
  row({ id: "mythic", name: "Titanium ring", rarity: "mythic", requirement: "Level 18", owned_by: 0, owned_pct: 0 }),
  row({ id: "none", name: "No border", rarity: "common", requirement: "Free", owned_by: 12, owned_pct: 1 }),
  row({
    id: "trophy-person-1",
    category: "trophies",
    name: "Season champion trophy",
    rarity: null,
    tier: "Gold",
    owned_by: 1,
    owned_pct: 1 / 12,
  }),
  row({
    id: "gold",
    category: "covers",
    name: "Gold",
    rarity: null,
    released: false,
    requirement: "Coming with Wrapped",
  }),
];
const data: CollectionCatalog = {
  generated_at: "2026-12-21T03:00:00.000Z",
  cache_seconds: 60,
  active_members: 12,
  categories: summarizeCategories(items),
  series: [],
  items,
};

const render = (url: string, view = data) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <AdminCatalogView data={view} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("admin catalog", () => {
  test("shows a card per category with totals, and the preview toggle", () => {
    const out = render("/?catalog=border");
    expect(out).toContain('data-testid="catalog-overview"');
    expect(out).toContain("Avatar borders");
    expect(out).toContain("Book covers");
    expect(out).toContain("3 items, 3 released");
    expect(out).toContain("Preview as owned");
    expect(out).toContain("Owned by 3");
    expect(out).toContain("25%");
  });

  test("highlights what nobody owns and shows the requirement", () => {
    const out = render("/?catalog=border");
    expect(out).toContain("Owned by nobody yet");
    expect(out).toContain("Level 18");
    expect(out).toContain('data-nobody="true"');
    expect(out).toContain("1 owned by nobody yet");
  });

  test("flags an item that is not released", () => {
    const out = render("/?catalog=covers");
    expect(out).toContain("Not released");
    expect(out).toContain("Coming with Wrapped");
  });

  test("the toolbar searches and filters like the other tabs", () => {
    const out = render("/?catalog=border&q=titan");
    expect(out).toContain("Titanium ring");
    expect(out).not.toContain("Duplex ring");
    expect(render("/?catalog=border&owned=1")).not.toContain("Titanium ring");
  });

  test("a share rounds without hiding a real owner", () => {
    expect(sharePercent(0.004, 1)).toBe("<1%");
    expect(sharePercent(0, 0)).toBe("0%");
    expect(sharePercent(0.456, 5)).toBe("46%");
    expect(catalogMeta(items[1]!).owned).toBe(false);
    expect(catalogMeta(items[0]!).owned).toBe(true);
  });
});

describe("the hub tab", () => {
  const me = {
    context: { level: 3, cards_owned: 0, trophy_place: null, season_rank: null, badges: [], seasons: [] },
    equipped: { border: "none", name_style: "plain", card_style: "default", background: "none" },
    progress: {},
    completion: 0,
    cards: { unique: 0, total: 0, slots: 0, slot_total: 0, packs_waiting: 0, packs_by_kind: {}, trophies: 0 },
    cosmetics: [],
    border: [],
    name_style: [],
    card_style: [],
    background: [],
    achievements: [],
    badges: [],
    season_rewards: [],
  } as unknown as CollectionMe;
  const hub = (admin: boolean) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/collection"]}>
          <CollectionHub data={me} name="Ana" isAdmin={admin} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  test("only a Plaza admin gets the Admin catalog tab", () => {
    expect(hub(true)).toContain("Admin catalog");
    expect(hub(false)).not.toContain("Admin catalog");
  });
});

describe("simulation covers the cards", () => {
  test("a full book of the released series with every cover open", () => {
    const sim = simulateCardsMe({
      packs: [],
      owned: [],
      totals: { unique: 0, slots: 0, total_cards: 0, by_collection: {} },
      cover: "bara",
      covers: [
        { id: "bara", name: "Bara", unlocked: true, requirement: "Free" },
        { id: "gold", name: "Gold", unlocked: false, requirement: "Coming with Wrapped" },
      ],
    });
    expect(sim.covers.every((c) => c.unlocked)).toBe(true);
    expect(sim.totals.unique).toBeGreaterThan(0);
    expect(sim.owned.length).toBe(sim.totals.slots);
    expect(sim.owned.some((o) => o.finish === "rainbow")).toBe(true);
  });
});
