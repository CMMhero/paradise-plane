import { expect, test } from "vite-plus/test";
import { STILL_MS, storeWidth } from "./canvas-store";

/** Runs a slide of the card from `from` to `to` and lists every size the canvas was set to. */
function slide(from: number, to: number) {
  let store = from;
  const sizes: number[] = [];
  const at = (card: number, still: number) => {
    const next = storeWidth(store, card, to, still);
    if (next !== store) sizes.push((store = next));
    expect(store).toBeGreaterThanOrEqual(card);
  };
  for (let step = 0; step <= 16; step++) at(Math.round(from + ((to - from) * step) / 16), 0);
  at(to, STILL_MS);
  return sizes;
}

test("a panel sliding open or shut sets the canvas's size once", () => {
  expect(slide(1168, 804)).toEqual([804]);
  expect(slide(804, 1168)).toEqual([1168]);
});

test("dragging the edge does not set it for every pixel, and it ends exact", () => {
  let store = 700;
  let sets = 0;
  for (let card = 700; card <= 860; card += 4) {
    const next = storeWidth(store, card, card, 0);
    if (next !== store) sets += 1;
    store = next;
    expect(store).toBeGreaterThanOrEqual(card);
  }
  expect(sets).toBeLessThanOrEqual(2);
  expect(storeWidth(store, 860, 860, STILL_MS)).toBe(860);
});

test("the first size, and a phone that does not say where it is going", () => {
  expect(storeWidth(0, 390, 0, 0)).toBe(390);
  expect(storeWidth(390, 844, 0, 0)).toBe(844);
  expect(storeWidth(844, 390, 0, STILL_MS)).toBe(390);
});
