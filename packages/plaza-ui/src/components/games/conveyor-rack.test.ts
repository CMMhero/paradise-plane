import { expect, test } from "vite-plus/test";
import { fillRack } from "./conveyor-rack";

test("fills the lanes in turn, keeps every pipe in its lane and never leaves a lane empty while pipes wait", () => {
  const all = Array.from({ length: 12 }, (_, i) => `p${i + 1}`);
  let rack = fillRack([], all, 2, 2);
  expect(rack).toEqual([
    ["p1", "p3"],
    ["p2", "p4"],
  ]);
  let waiting = all;
  // Always taking from the top lane.
  while (waiting.length > 0) {
    const taken = rack[0]![0] ?? rack[1]![0]!;
    waiting = waiting.filter((id) => id !== taken);
    const before = rack;
    rack = fillRack(rack, waiting, 2, 2);
    expect(rack.flat()).toHaveLength(Math.min(4, waiting.length));
    for (const [lane, ids] of before.entries()) {
      for (const id of ids) if (id !== taken) expect(rack[lane]).toContain(id);
    }
  }
});

test("changes nothing when nothing was taken", () => {
  const rack = fillRack([], ["a", "b", "c"], 1, 4);
  expect(fillRack(rack, ["a", "b", "c"], 1, 4)).toEqual(rack);
});
