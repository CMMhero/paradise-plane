import { describe, expect, test } from "vite-plus/test";
import {
  BOOK_TABS,
  canTurn,
  dragTurn,
  flipFaces,
  layoutPages,
  leafAngle,
  pagerLabel,
  PHONE_LAYOUT,
  sectionStarts,
  settleTurn,
  SPREAD_LAYOUT,
  tabCount,
  tabFromParam,
  viewStart,
} from "./book-pages";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("bookmarks", () => {
  test("four bookmarks in order, each with its ?tab= key", () => {
    expect(BOOK_TABS.map((tab) => tab.key)).toEqual(["cards", "awards", "profile", "character"]);
  });

  test("a ?tab= value opens its bookmark; old keys land where their section went; anything else opens Cards", () => {
    expect(tabFromParam("awards")).toBe("awards");
    expect(tabFromParam("character")).toBe("character");
    expect(tabFromParam("cosmetics")).toBe("character");
    expect(tabFromParam("borders")).toBe("profile");
    expect(tabFromParam("achievements")).toBe("awards");
    expect(tabFromParam(null)).toBe("cards");
    expect(tabFromParam("nope")).toBe("cards");
  });

  test("each bookmark counts its own sections", () => {
    const progress = {
      cards: { owned: 3, total: 10 },
      cosmetics: { owned: 1, total: 4 },
      border: { owned: 1, total: 2 },
      name_style: { owned: 0, total: 3 },
      achievements: { owned: 5, total: 9 },
    };
    expect(tabCount(progress, "cards")).toBe("3/10");
    expect(tabCount(progress, "awards")).toBe("5/9");
    expect(tabCount(progress, "profile")).toBe("1/5");
    expect(tabCount(progress, "character")).toBe("1/4");
  });
});

describe("page layout", () => {
  const layout = { cols: 3, rows: 4 };

  test("one section fills pages of rows × cols tiles and carries on, its heading repeated as continued", () => {
    const pages = layoutPages([{ key: "a", title: "A", items: range(30) }], layout);
    expect(pages.map((page) => page.map((chunk) => chunk.items.length))).toEqual([[12], [12], [6]]);
    expect(pages.map((page) => page[0]!.continued)).toEqual([false, true, true]);
  });

  test("small sections share a page; a heading is never stranded at the foot of one", () => {
    const pages = layoutPages(
      [
        { key: "a", title: "A", items: range(3) },
        { key: "b", title: "B", items: range(3) },
        { key: "c", title: "C", items: range(3) },
        { key: "d", title: "D", items: range(7) },
      ],
      layout,
    );
    // a, b and c take a row each (5 lines apiece, 15 of 16): d starts on the next page.
    expect(pages.map((page) => page.map((chunk) => `${chunk.key}${chunk.items.length}`))).toEqual([
      ["a3", "b3", "c3"],
      ["d7"],
    ]);
  });

  test("a section splits mid-way to fill the rows left on a page", () => {
    const pages = layoutPages(
      [
        { key: "a", title: "A", items: range(2) },
        { key: "b", title: "B", items: range(12) },
      ],
      layout,
    );
    expect(pages.map((page) => page.map((chunk) => `${chunk.key}${chunk.items.length}`))).toEqual([
      ["a2", "b6"],
      ["b6"],
    ]);
  });

  test("an empty section shows its note, or is left out when it has none", () => {
    const pages = layoutPages(
      [
        { key: "a", title: "A", items: [], empty: "None yet." },
        { key: "b", title: "B", items: [] },
      ],
      layout,
    );
    expect(pages).toEqual([
      [{ key: "a", title: "A", count: undefined, continued: false, items: [], empty: "None yet." }],
    ]);
  });

  test("nothing at all still opens one blank page", () => {
    expect(layoutPages([], layout)).toEqual([[]]);
  });

  test("a phone page is 2 × 3", () => {
    const pages = layoutPages([{ key: "a", title: "A", items: range(13) }], { cols: 2, rows: 3 });
    expect(pages.map((page) => page[0]!.items.length)).toEqual([6, 6, 1]);
  });
});

describe("turning pages", () => {
  test("a spread starts on an even page; a phone on any page", () => {
    expect(viewStart(5, 2)).toBe(4);
    expect(viewStart(5, 1)).toBe(5);
  });

  test("the pager names the pages in view", () => {
    expect(pagerLabel(0, 2, 6)).toBe("Pages 1–2 of 6");
    expect(pagerLabel(4, 2, 5)).toBe("Page 5 of 5");
    expect(pagerLabel(2, 1, 6)).toBe("Page 3 of 6");
  });

  test("a turn needs a page to go to", () => {
    expect(canTurn(0, 2, 2, 1)).toBe(false);
    expect(canTurn(0, 2, 3, 1)).toBe(true);
    expect(canTurn(0, 2, 3, -1)).toBe(false);
    expect(canTurn(2, 1, 3, 1)).toBe(false);
  });

  test("forward on a spread: the right page lifts, its back is the next left page, the next right waits beneath", () => {
    expect(flipFaces(2, 2, 7, 1)).toEqual({ under: [2, 5], front: 3, back: 4, side: "right", incoming: false });
    // Past the last page the sheet is blank paper.
    expect(flipFaces(4, 2, 7, 1)).toMatchObject({ under: [4, null], front: 5, back: 6 });
  });

  test("back on a spread: the left page lifts toward the right and shows the previous right page", () => {
    expect(flipFaces(2, 2, 7, -1)).toEqual({ under: [0, 3], front: 2, back: 1, side: "left", incoming: false });
  });

  test("a phone turns one leaf: away to the left, or the previous page swinging back in", () => {
    expect(flipFaces(1, 1, 3, 1)).toEqual({ under: [2], front: 1, back: null, side: "single", incoming: false });
    expect(flipFaces(1, 1, 3, -1)).toEqual({ under: [1], front: 0, back: null, side: "single", incoming: true });
  });

  test("the leaf turns around the spine: flat at 0, over at 1", () => {
    expect(leafAngle({ side: "right", incoming: false }, 0)).toBe(-0);
    expect(leafAngle({ side: "right", incoming: false }, 1)).toBe(-180);
    expect(leafAngle({ side: "left", incoming: false }, 0.5)).toBe(90);
    expect(leafAngle({ side: "single", incoming: true }, 0)).toBe(-180);
    expect(leafAngle({ side: "single", incoming: true }, 1)).toBe(-0);
  });

  test("a drag turns the leaf by the distance moved toward the turn, clamped", () => {
    expect(dragTurn(800, 600, 1, 800)).toBe(0.25);
    expect(dragTurn(800, 900, 1, 800)).toBe(0);
    expect(dragTurn(100, 500, -1, 800)).toBe(0.5);
    expect(dragTurn(0, -5000, 1, 800)).toBe(1);
    expect(dragTurn(0, 10, 1, 0)).toBe(0);
  });

  test("a released drag lands over past half way or when flicked on, and falls back otherwise", () => {
    expect(settleTurn(0.6, 0)).toBe(1);
    expect(settleTurn(0.4, 0)).toBe(0);
    expect(settleTurn(0.2, 0.003)).toBe(1);
    expect(settleTurn(0.8, -0.003)).toBe(0);
  });
});

describe("section shortcuts and page sizes", () => {
  test("each section's first page, in order, once", () => {
    const pages = layoutPages(
      [
        { key: "a", title: "A", items: range(20) },
        { key: "b", title: "B", items: [], empty: "None yet." },
        { key: "c", title: "C", items: range(2) },
      ],
      { cols: 3, rows: 3 },
    );
    expect(sectionStarts(pages)).toEqual([
      { key: "a", title: "A", page: 0 },
      { key: "b", title: "B", page: 2 },
      { key: "c", title: "C", page: 2 },
    ]);
  });

  test("a page of tiles holds nine on a spread and four on a phone, so it fits the fixed page height", () => {
    expect(SPREAD_LAYOUT.cols * SPREAD_LAYOUT.rows).toBe(9);
    expect(PHONE_LAYOUT.cols * PHONE_LAYOUT.rows).toBe(4);
    const one = (layout: { cols: number; rows: number }) =>
      layoutPages([{ key: "a", title: "A", items: range(40) }], layout).map((page) => page[0]!.items.length);
    expect(one(SPREAD_LAYOUT)[0]).toBe(9);
    expect(one(PHONE_LAYOUT)[0]).toBe(4);
  });
});
