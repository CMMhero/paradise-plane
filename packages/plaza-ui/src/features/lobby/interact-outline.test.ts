import { describe, expect, test } from "vite-plus/test";
import { livingTarget, outlined } from "./interact-outline";
import type { InteractTarget } from "./interact-targets";

const ring: InteractTarget = {
  kind: "pet",
  petId: "p",
  id: "pet:p",
  label: "Pat P",
  verb: "Pat",
  emoji: "🐾",
  pos: { x: 10, y: 10 },
  reach: { x: 10, y: 10 },
  hit: 18,
  priority: 2,
};
describe("a living outline", () => {
  test("whose edge the frame loop lights: people (and their showcase) and pets", () => {
    expect(livingTarget(ring)).toEqual({ pet: "p" });
    expect(livingTarget({ ...ring, kind: "person", sub: "ana", name: "Ana" } as InteractTarget)).toEqual({
      sub: "ana",
    });
    expect(livingTarget({ ...ring, kind: "stand" } as unknown as InteractTarget)).toEqual({});
  });

  test("without a canvas to spare the figure is still drawn", () => {
    let drawn = 0;
    outlined({} as never, "#f00", 1, 20, () => (drawn += 1));
    expect(drawn).toBe(1);
  });
});
