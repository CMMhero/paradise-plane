import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { bigPlant, plant, POND_SHAPE, pond, tree, type GreenMark } from "./prop-green";
import { greensOf } from "./room-art";
import { recordingPaint, type PaintCall } from "./room-art-kit";

const paintAt = (draw: (p: ReturnType<typeof recordingPaint>) => void) => {
  const calls: PaintCall[] = [];
  const marks: GreenMark[] = [];
  draw(recordingPaint(calls, true, (kind, x, y) => void marks.push({ kind, x, y })));
  return { calls, marks };
};

describe("greenery", () => {
  test("a plant, a big plant and a tree each say where they stand, once", () => {
    const { marks } = paintAt((p) => {
      plant(p, 100, 100);
      bigPlant(p, 200, 100);
      tree(p, 300, 100);
    });
    expect(marks).toEqual([
      { kind: "plant", x: 100, y: 100 },
      { kind: "bigPlant", x: 200, y: 100 },
      { kind: "tree", x: 300, y: 100 },
    ]);
  });

  test("the same spot grows the same plant", () => {
    const once = paintAt((p) => plant(p, 64, 112)).calls;
    expect(paintAt((p) => plant(p, 64, 112)).calls).toEqual(once);
  });

  test("the live leaves stand where the room's decor put the plants", () => {
    const garden = greensOf(roomById("garden"));
    expect(garden.filter((mark) => mark.kind === "tree")).toHaveLength(2); // the other three are palms
    expect(garden.filter((mark) => mark.kind === "reeds").length).toBeGreaterThan(0);
    expect(greensOf(roomById("garden"))).toBe(garden);
    expect(greensOf(roomById("lounge")).length).toBeGreaterThan(3);
  });

  test("the pond stays round its middle, reeds and stones on its shore", () => {
    const { cx, cy, rx, ry } = POND_SHAPE;
    const { marks } = paintAt(pond);
    for (const { x, y } of marks) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      expect(d).toBeGreaterThan(0.75);
      expect(d).toBeLessThan(1.25);
    }
  });
});
