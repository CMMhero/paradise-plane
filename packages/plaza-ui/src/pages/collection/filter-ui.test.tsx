import { SERIES } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vite-plus/test";
import { bookSlots } from "./book-slots";
import { DEFAULT_CARD_FILTER, filterSlots } from "./book-filter";
import { FilteredGrid } from "./book-filters";
import type { ViewItem } from "./collection-model";
import { ChipGroup, EmptyFilter, FilterBar } from "./filter-toolbar";
import { viewItemMeta } from "./item-filter";
import { FilteredItems } from "./item-filters";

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
const page = (url: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[url]}>
      <FilteredItems section="borders" label="Borders" what="borders" items={items} metaOf={viewItemMeta}>
        {(shown) => (
          <ul>
            {shown.map((i) => (
              <li key={i.id}>{i.name}</li>
            ))}
          </ul>
        )}
      </FilteredItems>
    </MemoryRouter>,
  );

describe("filter toolbar", () => {
  test("a labelled search region with a switch, a reset badge and a polite results line", () => {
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
      />,
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-label="Cards"');
    expect(html).toContain("Show unlocked only");
    expect(html).toMatch(/role="switch"[^>]*aria-checked="true"/);
    expect(html).toContain('type="search"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Showing 4 of 412, 120 owned");
    expect(html).toContain('aria-label="3 filters on"');
    // On a phone every control but search sits behind one Filters button that opens a bottom sheet.
    expect(html).toMatch(/aria-haspopup="dialog"[^>]*aria-expanded="false"[^>]*>Filters/);
  });

  test("reset is disabled with nothing on", () => {
    const html = renderToStaticMarkup(
      <FilterBar label="Cards" text="" onText={noop} owned="all" onOwned={noop} active={0} onReset={noop} summary="" />,
    );
    expect(html).toMatch(/data-testid="filter-reset"[^>]*disabled|disabled[^>]*data-testid="filter-reset"/);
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
    const html = page("/collection?tab=borders&rarity=epic&owned=1");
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

describe("filtered grid", () => {
  const every = SERIES.flatMap((s) => s.cards).slice(0, 120);
  const result = filterSlots(bookSlots(every, [], {}), DEFAULT_CARD_FILTER, { now: Date.now(), collections: [] });

  test("mounts one batch of pockets and offers the rest", () => {
    const html = renderToStaticMarkup(<FilteredGrid result={result} onInspect={noop} onClear={noop} />);
    expect(html.match(/data-slot-state=/g)).toHaveLength(36);
    expect(html).toContain("Show more (84 left)");
  });

  test("no results: the empty state with its clear button", () => {
    const html = renderToStaticMarkup(
      <FilteredGrid result={{ ...result, slots: [], shown: 0 }} onInspect={noop} onClear={noop} />,
    );
    expect(html).toContain("No cards match these filters.");
  });
});
