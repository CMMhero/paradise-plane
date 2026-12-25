import { roomById } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { CRANE_CYCLE_S, craneAlpha, craneAt, GIRDER, TROLLEY } from "./crane";
import { bundleEnds, bundleSize } from "./prop-yard";

const T = 1_766_000_000_000;

test("the trolley glides from end to end and back, without a jump, the same for everyone", () => {
  let last = craneAt(T, false);
  let least = last.x;
  let most = last.x;
  for (let ms = 100; ms <= CRANE_CYCLE_S * 1000; ms += 100) {
    const pose = craneAt(T + ms, false);
    expect(Math.abs(pose.x - last.x)).toBeLessThan(3);
    expect(Math.abs(pose.swing)).toBeLessThan(0.08);
    least = Math.min(least, pose.x);
    most = Math.max(most, pose.x);
    last = pose;
  }
  expect(least).toBeCloseTo(TROLLEY.left, 0);
  expect(most).toBeCloseTo(TROLLEY.right, 0);
  expect(craneAt(T + CRANE_CYCLE_S * 1000, false).x).toBeCloseTo(craneAt(T, false).x, 6);
});

test("most of the time it waits; with reduced motion always", () => {
  let still = 0;
  for (let s = 0; s < CRANE_CYCLE_S; s++) if (craneAt(T + s * 1000, false).v === 0) still += 1;
  expect(still / CRANE_CYCLE_S).toBeGreaterThan(0.5);
  for (let s = 0; s < CRANE_CYCLE_S; s += 7)
    expect(craneAt(T + s * 1000, true)).toEqual({ x: TROLLEY.right, v: 0, swing: 0 });
});

test("it turns see-through over someone and is whole a few steps away", () => {
  const y = GIRDER.y + GIRDER.h / 2;
  expect(craneAlpha(700, y, [])).toBe(1);
  expect(craneAlpha(700, y, [{ x: 700, y: y + 18 }])).toBeLessThan(0.3);
  expect(craneAlpha(700, y, [{ x: 900, y }])).toBe(1);
});

test("the girder hangs clear of the stock terminal, the board and the racks", () => {
  for (const o of roomById("warehouse").objects)
    expect(o.y + o.h <= GIRDER.y || o.y >= GIRDER.y + GIRDER.h, o.id).toBe(true);
});

test("a six-sided bundle has all its pipes, inside its size, standing on its base", () => {
  const { w, h } = bundleSize(3, 4);
  const ends = bundleEnds(100, 50, 3, 4);
  expect(ends).toHaveLength(19);
  for (const [x, y] of ends) {
    expect(Math.abs(x - 100)).toBeLessThanOrEqual(w / 2 - 4 + 0.001);
    expect(y).toBeLessThanOrEqual(46.001);
    expect(y).toBeGreaterThanOrEqual(50 - h + 3.999);
  }
});
