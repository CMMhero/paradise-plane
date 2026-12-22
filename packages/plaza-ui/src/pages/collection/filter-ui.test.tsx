import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vite-plus/test";
import type { ViewItem } from "./collection-model";
import { ChipGroup, EmptyFilter, FilterBar } from "./filter-toolbar";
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
