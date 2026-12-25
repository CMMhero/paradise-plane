import { describe, expect, test } from "vite-plus/test";
import { centredScroll, stripEdges, wheelToSideways } from "./chip-strip";

describe("chip strip", () => {
  test("edges fade only where there is more of the row", () => {
    expect(stripEdges(0, 300, 300)).toEqual({ start: false, end: false });
    expect(stripEdges(0, 300, 600)).toEqual({ start: false, end: true });
    expect(stripEdges(150, 300, 600)).toEqual({ start: true, end: true });
    expect(stripEdges(300, 300, 600)).toEqual({ start: true, end: false });
    // Sub-pixel rounding at either end is not "more".
    expect(stripEdges(0.4, 300, 600).start).toBe(false);
    expect(stripEdges(299.6, 300, 600).end).toBe(false);
  });

  test("the active chip is centered, clamped to the row's ends", () => {
    expect(centredScroll(400, 80, 300, 900)).toBe(290);
    expect(centredScroll(10, 80, 300, 900)).toBe(0);
    expect(centredScroll(850, 50, 300, 900)).toBe(600);
    // A row that fits never scrolls.
    expect(centredScroll(100, 80, 300, 300)).toBe(0);
  });

  test("a vertical wheel (or Shift + wheel) scrolls sideways; a sideways swipe is left to the browser", () => {
    expect(wheelToSideways(0, 40, false)).toBe(40);
    expect(wheelToSideways(0, -40, false)).toBe(-40);
    expect(wheelToSideways(30, 5, false)).toBe(0);
    expect(wheelToSideways(0, 40, true)).toBe(40);
    expect(wheelToSideways(25, 0, true)).toBe(25);
    // Firefox counts lines.
    expect(wheelToSideways(0, 3, false, 1)).toBe(48);
    expect(wheelToSideways(0, 1, false, 2, 320)).toBe(320);
  });

  test("the strip never wraps and keeps the strip's height", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("./flip-book.css", import.meta.url), "utf8");
    const chips = css.slice(css.indexOf("\n.cb-chips {"), css.indexOf("}", css.indexOf("\n.cb-chips {")));
    expect(chips).toContain("flex-wrap: nowrap");
    expect(chips).toContain("overflow-x: auto");
    expect(chips).toContain("scroll-snap-type: x");
    expect(chips).toContain("scrollbar-width: none");
    expect(chips).toContain("mask-image");
  });
});
