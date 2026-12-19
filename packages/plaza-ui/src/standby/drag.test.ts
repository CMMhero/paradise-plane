import { afterEach, describe, expect, test } from "vite-plus/test";
import { aim, clamp, edgeScroll, invert, motionReduced, negligible, type Aim } from "./drag";

const start: Aim = { target: { x: 1, y: 1 }, pending: null };

describe("aim: hysteresis on cell boundaries", () => {
  test("inside the dead band nothing retargets", () => {
    expect(aim(start, { x: 1.45, y: 0.6 }, 0)).toEqual(start);
  });

  test("more than 40% into the neighbouring cell retargets at once", () => {
    expect(aim(start, { x: 1.91, y: 1 }, 0)).toEqual({ target: { x: 2, y: 1 }, pending: null });
    expect(aim(start, { x: 1, y: 0.09 }, 0)).toEqual({ target: { x: 1, y: 0 }, pending: null });
  });

  test("a fast drag several cells over lands on the cell under it, not the next one", () => {
    expect(aim(start, { x: 3.8, y: 1.2 }, 0).target).toEqual({ x: 4, y: 1 });
  });

  test("just past halfway it waits for a 150 ms dwell, then retargets", () => {
    const waiting = aim(start, { x: 1.6, y: 1 }, 1000);
    expect(waiting).toEqual({ target: { x: 1, y: 1 }, pending: { cell: { x: 2, y: 1 }, since: 1000 } });
    expect(aim(waiting, { x: 1.62, y: 1 }, 1100).target).toEqual({ x: 1, y: 1 });
    expect(aim(waiting, { x: 1.62, y: 1 }, 1150)).toEqual({ target: { x: 2, y: 1 }, pending: null });
  });

  test("wobbling across the boundary restarts the dwell, so it never flip-flops", () => {
    let state = start;
    let now = 0;
    for (const x of [1.55, 1.45, 1.55, 1.45, 1.55, 1.45]) {
      state = aim(state, { x, y: 1 }, (now += 100));
      expect(state.target).toEqual({ x: 1, y: 1 });
    }
  });

  test("going back needs the same margin the other way", () => {
    const there: Aim = { target: { x: 2, y: 1 }, pending: null };
    expect(aim(there, { x: 1.45, y: 1 }, 0).target).toEqual({ x: 2, y: 1 });
    expect(aim(there, { x: 1.09, y: 1 }, 0).target).toEqual({ x: 1, y: 1 });
  });

  test("returning to the current cell drops a pending retarget", () => {
    const waiting = aim(start, { x: 1.6, y: 1 }, 0);
    expect(aim(waiting, { x: 1.2, y: 1 }, 50)).toEqual(start);
  });

  test("a strong axis moves now while the weak one still dwells", () => {
    const next = aim(start, { x: 2.95, y: 1.6 }, 0);
    expect(next).toEqual({ target: { x: 3, y: 1 }, pending: { cell: { x: 3, y: 2 }, since: 0 } });
  });
});

describe("edgeScroll", () => {
  test("scrolls only in the bands at the top and bottom, faster toward the edge", () => {
    expect(edgeScroll(400, 0, 800)).toBe(0);
    expect(edgeScroll(50, 0, 800)).toBeLessThan(0);
    expect(edgeScroll(0, 0, 800)).toBe(-18);
    expect(edgeScroll(790, 0, 800)).toBeGreaterThan(edgeScroll(760, 0, 800));
    expect(edgeScroll(900, 0, 800)).toBe(18);
  });

  test("a short scroller gets a narrower band", () => {
    expect(edgeScroll(30, 0, 100)).toBe(0);
    expect(edgeScroll(10, 0, 100)).toBeLessThan(0);
  });
});

describe("invert and clamp", () => {
  test("invert gives the offset and scale from the new box back to the old one", () => {
    expect(
      invert({ left: 10, top: 20, width: 200, height: 100 }, { left: 110, top: 20, width: 100, height: 100 }),
    ).toEqual({ dx: -100, dy: 0, sx: 2, sy: 1 });
    expect(negligible({ dx: 0.2, dy: -0.1, sx: 1, sy: 1.001 })).toBe(true);
    expect(negligible({ dx: 3, dy: 0, sx: 1, sy: 1 })).toBe(false);
  });

  test("clamp keeps a value in range, and an empty range collapses to its minimum", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 1, 0)).toBe(1);
  });
});

describe("motionReduced", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  afterEach(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else delete (globalThis as { document?: unknown }).document;
  });

  test("Space's Gerak: kurangi turns board motion off", () => {
    const attr = (value: string | null) => ({ documentElement: { getAttribute: () => value } });
    Object.defineProperty(globalThis, "document", { value: attr("kurangi"), configurable: true });
    expect(motionReduced()).toBe(true);
    Object.defineProperty(globalThis, "document", { value: attr("halus"), configurable: true });
    expect(motionReduced()).toBe(false);
  });
});
