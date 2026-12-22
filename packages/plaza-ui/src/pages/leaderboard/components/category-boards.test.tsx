import type { CategoryBoard, CategoryEntry } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { CategoryList, OwnRankCard } from "./category-boards";

const entry = (over: Partial<CategoryEntry>): CategoryEntry => ({
  rank: 1,
  sub: "a",
  name: "Ann",
  avatar_url: null,
  division: null,
  value: 10,
  display: "10 pts",
  detail: "1 tier · 0 gold",
  movement: null,
  is_me: false,
  ...over,
});

const board = (entries: CategoryEntry[], me: CategoryEntry | null): CategoryBoard => ({
  category: {
    id: "achievements",
    label: "Achievements",
    description: "",
    periods: [{ id: "all", label: "All time" }],
    default_period: "all",
  },
  period: "all",
  window_label: null,
  entries,
  me,
  ranked_count: entries.length,
});

describe("category list", () => {
  test("shows rank, name, detail and the value, and marks the viewer's row", () => {
    const html = renderToStaticMarkup(
      <CategoryList
        board={board(
          [entry({}), entry({ sub: "b", name: "Budi", rank: 2, is_me: true, movement: { direction: "up", by: 2 } })],
          null,
        )}
        empty="Nobody yet."
      />,
    );
    expect(html).toContain("Ann");
    expect(html).toContain("1 tier · 0 gold");
    expect(html).toContain("10 pts");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("You");
    // The movement arrow comes with a spoken sentence.
    expect(html).toContain("Up 2 places");
  });

  test("a null movement renders no arrow, and an empty board shows the empty text", () => {
    expect(renderToStaticMarkup(<CategoryList board={board([entry({})], null)} empty="x" />)).not.toContain(
      "Same place",
    );
    expect(renderToStaticMarkup(<CategoryList board={board([], null)} empty="Nobody yet." />)).toContain("Nobody yet.");
  });

  test("the top three get a podium chip, fourth place does not", () => {
    const html = renderToStaticMarkup(
      <CategoryList
        board={board(
          [1, 2, 3, 4].map((rank) => entry({ rank, sub: `s${rank}`, name: `P${rank}` })),
          null,
        )}
        empty="x"
      />,
    );
    expect(html.match(/background-color:#f0b94a/g)).toHaveLength(1);
    expect(html.match(/background-color:#cfd6df/g)).toHaveLength(1);
    expect(html.match(/background-color:#c0763a/g)).toHaveLength(1);
    expect(html.match(/bg-layer-2 text-secondary/g)).toHaveLength(1);
  });
});

describe("own rank card", () => {
  test("says where the viewer stands, or that they are not on the board", () => {
    const ranked = entry({ rank: 3, is_me: true, name: "Me" });
    const a = renderToStaticMarkup(<OwnRankCard board={{ ...board([], ranked), ranked_count: 12 }} />);
    expect(a).toContain("You are 3 of 12 on achievements");
    const b = renderToStaticMarkup(<OwnRankCard board={board([], entry({ rank: null, is_me: true, display: "–" }))} />);
    expect(b).toContain("not on the achievements board yet");
    expect(renderToStaticMarkup(<OwnRankCard board={board([], null)} />)).toBe("");
  });
});
