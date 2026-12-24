import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vite-plus/test";
import type { ViewItem } from "./collection-model";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ACTIVE_CARDS, COLLECTIONS } from "../../components/cards/catalog";
import type { CardsMe } from "../../lib/cards-api";
import { CollectionBook } from "./collection-book";
import { ChipGroup, EmptyFilter, FilterBar, FilterBarPlaceholder } from "./filter-toolbar";
import { viewItemMeta } from "./item-filter";
import { useItemFilter } from "./item-filters";

const noop = () => {};
const item = (id: string, name: string, rarity: ViewItem["rarity"], owned: boolean): ViewItem => ({
  id,
  name,
  rarity,
  owned,
  equipped: false,
  rules: [],
  requirement: "Level 3",
  seasons: [],
  grandfathered: false,
  animated: false,
});
const items = [
  item("a", "Alpha", "epic", true),
  item("b", "Bravo", "common", false),
  item("c", "Charlie", "epic", false),
];
function Harness() {
  const { bar, shown, empty, reset } = useItemFilter({
    section: "profile",
    label: "Borders",
    items,
    metaOf: viewItemMeta,
  });
  return (
    <>
      {bar}
      {empty ? (
        <EmptyFilter what="borders" onClear={reset} />
      ) : (
        <ul>
          {shown.map((i) => (
            <li key={i.id}>{i.name}</li>
          ))}
        </ul>
      )}
    </>
  );
}
const page = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <Harness />
    </MemoryRouter>,
  );

describe("filter toolbar", () => {
  test("a labelled search region with sort, one Filters button and a polite results line, not sticky", () => {
    const html = renderToStaticMarkup(
      <FilterBar
        label="Cards"
        text="gate"
        onText={noop}
        owned="owned"
        onOwned={noop}
        active={3}
        onReset={noop}
        summary="Showing 4 of 412, 120 owned"
        sort={<span data-testid="sort-slot" />}
      />,
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-label="Cards"');
    expect(html).toContain('type="search"');
    expect(html).toContain('data-testid="sort-slot"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Showing 4 of 412, 120 owned");
    // Every other control sits behind the one Filters button (a sheet), with the count of filters on.
    expect(html).toMatch(
      /aria-haspopup="dialog"[^>]*aria-label="Filters, 3 on"|aria-label="Filters, 3 on"[^>]*aria-haspopup="dialog"/,
    );
    expect(html).not.toContain("sticky");
    expect(html).not.toContain("Show unlocked only");
  });

  test("chips carry aria-pressed and the rarity colour dot", () => {
    const html = renderToStaticMarkup(
      <ChipGroup
        label="Rarity"
        options={[
          { value: "rare", label: "Rare", color: "#4b8fe0" },
          { value: "epic", label: "Epic", color: "#a46be8" },
        ]}
        selected={["epic"]}
        onChange={noop}
      />,
    );
    expect(html).toMatch(/aria-pressed="false"[^>]*>(<span[^>]*><\/span>)?Rare|Rare<\/button>/);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain("background:#4b8fe0");
  });

  test("the empty state offers Clear filters", () => {
    expect(renderToStaticMarkup(<EmptyFilter what="cards" onClear={noop} />)).toContain("Clear filters");
  });
});

describe("filtered items", () => {
  test("no query shows everything", () => {
    const html = page("/collection");
    for (const name of ["Alpha", "Bravo", "Charlie"]) expect(html).toContain(name);
    expect(html).toContain("Showing 3 of 3, 1 owned");
  });

  test("a shared link's query is applied on arrival", () => {
    const html = page("/collection?tab=profile&rarity=epic&owned=1");
    expect(html).toContain("Alpha");
    expect(html).not.toContain("Bravo");
    expect(html).not.toContain("Charlie");
    expect(html).toContain("Showing 1 of 3, 1 owned");
  });

  test("a query with no match shows the empty state, not an empty list", () => {
    const html = page("/collection?q=zzz");
    expect(html).toContain("No borders match these filters.");
    expect(html).toContain("Clear filters");
  });
});

describe("toolbar height between bookmarks", () => {
  test("the loading placeholder has the toolbar's row and results line, at the toolbar's heights", () => {
    const html = renderToStaticMarkup(<FilterBarPlaceholder label="Cards" />);
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-busy="true"');
    // The search input is h-11 on a phone and h-9 from sm, like the real toolbar's row.
    expect(html).toMatch(/h-11[^"]*sm:h-9/);
    expect(html).toContain("text-12");
  });
});

describe("card book under a filter", () => {
  const me: CardsMe = {
    packs: [],
    owned: [
      {
        card_id: ACTIVE_CARDS[0]!.id,
        finish: "standard",
        count: 1,
        first_at: "2026-12-01T00:00:00Z",
        serials: [],
        editions: [],
      },
    ],
    totals: {
      unique: 1,
      slots: 1,
      total_cards: 1,
      by_collection: Object.fromEntries(COLLECTIONS.map((c) => [c.id, { owned: 0, total: 9 }])),
    },
    cover: "bara",
    covers: [{ id: "bara", name: "Bara", unlocked: true, requirement: "Free" }],
  };
  const book = (url: string) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[url]}>
          <CollectionBook me={me} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  test("the strip holds the collections and the finish switch; the cover picker is not over the book", () => {
    const html = book("/collection");
    const strip = html.slice(html.indexOf('data-testid="book-strip"'), html.indexOf("cb-spread"));
    expect(strip).toContain('aria-label="Collections"');
    expect(strip).toContain("Show every finish");
    // The menu of every collection stands beside the scrolling row: inside it, focus coming back scrolls the row away.
    expect(strip.indexOf("choose a collection")).toBeGreaterThan(-1);
    expect(strip.indexOf("choose a collection")).toBeLessThan(strip.indexOf('class="cb-chips"'));
    expect(html).not.toContain('aria-label="Book cover"');
    // The tools over the book are the filter toolbar alone, as on every other bookmark.
    const tools = html.slice(html.indexOf('class="cb-tools"'), html.indexOf("cb-book"));
    expect(tools).toContain('data-testid="filter-bar"');
  });

  test("a filter keeps the strip (one line saying what shows) instead of dropping it", () => {
    const html = book("/collection?q=zzzz-nothing");
    expect(html).toContain('data-testid="book-strip"');
    expect(html).toContain("Matching cards from every collection");
    expect(html).not.toContain('aria-label="Collections"');
    expect(html).toContain('data-testid="filter-empty"');
  });
});
