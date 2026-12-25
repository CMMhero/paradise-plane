import type { CollectionMe } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vite-plus/test";
import { shortUnlock } from "./collection-items";
import { CollectionHub, equipErrorMessage } from "./collection-page";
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
  equipped: { border: "none", name_style: "plain", card_style: "default", background: "none", title: "none" },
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

const html = (tab = "profile") =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/collection?tab=${tab}`]}>
        <CollectionHub data={fixture} name="Ana Test" />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("collection hub", () => {
  test("shows counts and one quiet line per tile: rarity and state, with the detail left to the dialog", () => {
    const out = html();
    expect(out).toContain("Collection");
    expect(out).toContain("1 / 3 collected");
    expect(out).toMatch(/Avatar borders.*1\/3/);
    expect(out).toContain("Worn");
    expect(out).toContain("Locked");
    // Every tile says its state in words, on screen and not only to a screen reader; a locked one says how to get it.
    const states = [...out.matchAll(/data-testid="tile-state">(.*?)<\/span><\/span>/g)].map((m) => m[1]);
    expect(states.length).toBe(out.match(/data-testid="collection-item"/g)!.length);
    for (const state of states) expect(state).toMatch(/(Worn|Owned|Locked)$/);
    expect(out).toContain('data-testid="tile-unlock"');
    // What is worn says so on its picture, and only that one.
    expect(out.match(/data-testid="wearing-mark"/g)).toHaveLength(1);
    expect(out.match(/data-worn="true"/g)).toHaveLength(1);
    // Requirements, season labels and the kept-from-before mark belong to the detail dialog, not the tile.
    expect(out).not.toContain("Locked: Level 12");
    expect(out).not.toContain("Kept from before");
    expect(out).not.toContain("Simulation");
  });

  test("no admin tools: no simulation switch, pack grants or admin catalog tab", () => {
    const out = html();
    expect(out).not.toContain("Simulation");
    expect(out).not.toContain("Admin catalog");
    expect(out).not.toContain("Grant packs");
  });

  test("one clear order: header, the packs row, then the book; no Wrapped card on the hub", () => {
    const out = html();
    const header = out.indexOf('data-testid="overall"');
    const packs = out.indexOf('data-testid="packs-row"');
    const book = out.indexOf('data-testid="collection-book"');
    expect(header).toBeGreaterThan(-1);
    expect(packs).toBeGreaterThan(header);
    expect(book).toBeGreaterThan(packs);
    expect(out).not.toContain("Plaza Wrapped");
  });

  test("the packs row holds the daily pack and the packs waiting, whichever bookmark is open", () => {
    for (const tab of ["cards", "awards", "profile", "character"]) {
      const out = html(tab);
      const row = out.slice(out.indexOf('data-testid="packs-row"'), out.indexOf('data-testid="collection-book"'));
      // The daily pack is loading here (no network), so its placeholder holds its half of the row.
      expect(row).toContain('aria-label="Loading"');
      expect(row).toContain('data-testid="packs-waiting"');
      expect(row).toContain("3 packs waiting");
      expect(row).toContain("Open packs");
    }
  });

  test("every bookmark has the same tools over the book (the toolbar) and the same book parts", () => {
    for (const tab of ["cards", "awards", "profile", "character"]) {
      const out = html(tab);
      const tools = out.slice(out.indexOf('class="cb-tools"'), out.indexOf('class="cb-book"'));
      expect(tools, tab).toContain('role="search"');
      expect(tools, tab).not.toContain("Cover");
      expect(tools, tab).not.toContain('role="alert"');
      for (const part of ["cb-head", "cb-strip", "cb-spread", "cb-pager"])
        expect(out, `${tab} ${part}`).toContain(part);
    }
  });

  test("pack counts by kind skip empty kinds", () => {
    expect(packCounts(fixture.cards.packs_by_kind)).toEqual([
      { kind: "standard", count: 2 },
      { kind: "god", count: 1 },
    ]);
    expect(overallCompletion({ border: { owned: 1, total: 4 }, achievements: { owned: 1, total: 4 } })).toBe(0.25);
  });
});

describe("equip errors", () => {
  test("a locked answer shows the server message, or a plain fallback", () => {
    expect(equipErrorMessage(new CollectionApiError(403, "locked", { message: "Reach level 12" }))).toBe(
      "Reach level 12",
    );
    expect(equipErrorMessage(new CollectionApiError(403, "locked", null))).toBe("That one is still locked.");
    expect(equipErrorMessage(new Error("x"))).toBe("Could not change that. Try again.");
  });
});

test("a tile gives the first way to an item, whole", () => {
  expect(shortUnlock("Level 30, or level 20 (done earlier)")).toBe("Level 30");
  expect(shortUnlock("Reach level 11")).toBe("Reach level 11");
});
