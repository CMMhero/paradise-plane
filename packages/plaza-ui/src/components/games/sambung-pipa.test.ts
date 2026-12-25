import { flow, Side } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { reachOf } from "./sambung-pipa";

const { N, E, S, W } = Side;

test("the water's way is counted in tiles from the tank, by the shortest way, and never round a row's end", () => {
  // Three by three: in at the left of row 1, down, along the bottom and up the right side; the middle joins too.
  const tiles = [E | W, E | W, E | W, W | S | E, W | E, W | S, N | E, W | E, N | W];
  const { filled } = flow({ size: 3, tankRow: 1, valveRow: 1, tiles });
  expect(filled).toEqual([false, false, false, true, true, true, true, true, true]);
  expect(reachOf(3, 1, tiles, filled)).toEqual([0, 0, 0, 0, 1, 2, 1, 2, 3]);
  // Nothing in: nobody waits.
  expect(
    reachOf(
      3,
      1,
      tiles,
      tiles.map(() => false),
    ),
  ).toEqual(tiles.map(() => 0));
});
