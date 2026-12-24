import { expect, test } from "vite-plus/test";
import { nextRow } from "./menu-nav";

const box = (left: number, top: number, width = 100, height = 40) => ({ left, top, width, height });

test("a list: up and down step, wrap round, and left and right do nothing", () => {
  const list = [box(0, 0), box(0, 40), box(0, 80)];
  expect(nextRow(list, 0, "ArrowDown")).toBe(1);
  expect(nextRow(list, 2, "ArrowDown")).toBe(0);
  expect(nextRow(list, 0, "ArrowUp")).toBe(2);
  expect(nextRow(list, 1, "ArrowRight")).toBe(1);
  expect(nextRow(list, 1, "Home")).toBe(0);
  expect(nextRow(list, 1, "End")).toBe(2);
  expect(nextRow(list, 1, "a")).toBeNull();
  expect(nextRow([], 0, "ArrowDown")).toBeNull();
});

test("from the search box down goes to the first row, up to the last", () => {
  const list = [box(0, 0), box(0, 40)];
  expect(nextRow(list, -1, "ArrowDown")).toBe(0);
  expect(nextRow(list, -1, "ArrowUp")).toBe(1);
});

test("a strip of four tiles over two columns: moves go by where the rows lie", () => {
  const tiles = [0, 1, 2, 3].map((n) => box(n * 50, 0, 50, 60));
  const rows = [box(0, 80), box(100, 80), box(0, 120)];
  const all = [...tiles, ...rows];
  expect(nextRow(all, 0, "ArrowRight")).toBe(1);
  expect(nextRow(all, 3, "ArrowRight")).toBe(3);
  expect(nextRow(all, 3, "ArrowDown")).toBe(5);
  expect(nextRow(all, 0, "ArrowDown")).toBe(4);
  // The last line has one row: the right column comes down to it.
  expect(nextRow(all, 5, "ArrowDown")).toBe(6);
  expect(nextRow(all, 6, "ArrowUp")).toBe(4);
  expect(nextRow(all, 4, "ArrowLeft")).toBe(4);
});
