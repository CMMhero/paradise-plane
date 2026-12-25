import { describe, expect, it } from "vite-plus/test";
import { setLite } from "./figure-pets-kit";
import { beating, feathered, skinned, type Skin, type Wing } from "./figure-pets-wings";

const BIRD: Wing = { arm: 3, fore: 4.6, hand: 3, prim: [8, 8, 1.2], sec: [7, 6, 1.2], thick: 1.4 };
const BAT: Skin = { arm: 2.6, fore: 4.2, hand: 0.4, fingers: [6.6, 7, 6], root: [2, 3] };

/** A canvas that keeps every point given to it. */
function tracer() {
  const pts: number[] = [];
  const add = (...a: number[]) => void pts.push(...a);
  const ctx = {
    moveTo: add,
    lineTo: add,
    quadraticCurveTo: add,
    bezierCurveTo: add,
    beginPath() {},
    closePath() {},
    fill() {},
    stroke() {},
    ellipse(x: number, y: number) {
      add(x, y);
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, pts };
}
const bird = (open: number, flap: number, strength: number) => {
  const { ctx, pts } = tracer();
  feathered(ctx, BIRD, beating(open, flap, strength), "#202020", "#404040", "#606060", "#808080");
  return pts;
};
const skin = (open: number, flap: number, strength: number) => {
  const { ctx, pts } = tracer();
  skinned(ctx, BAT, beating(open, flap, strength), "#202020", "#404040");
  return pts;
};
const furthest = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));
const reach = (pts: number[]) =>
  Math.max(...pts.filter((_, i) => i % 2 === 0).map((_, i) => Math.hypot(pts[i * 2]!, pts[i * 2 + 1]!)));

describe("wings", () => {
  for (const [name, draw] of [
    ["feathered", bird],
    ["skinned", skin],
  ] as const) {
    it(`a ${name} one opens and beats without a jump`, () => {
      setLite(false);
      let last = draw(0, 0, 0);
      for (let k = 0.01; k <= 1; k += 0.01) {
        const now = draw(k, k * 6, k);
        expect(furthest(now, last)).toBeLessThan(1.2);
        last = now;
      }
    });
  }
  it("folds short and opens long", () => {
    setLite(false);
    expect(reach(bird(1, 0, 0))).toBeGreaterThan(reach(bird(0, 0, 0)) * 1.4);
  });
  it("draws in every state small and large", () => {
    for (const lite of [false, true]) {
      setLite(lite);
      for (const open of [0, 0.3, 1, 2])
        for (const p of [...bird(open, 1, 1), ...skin(open, 1, 1)]) expect(Number.isFinite(p)).toBe(true);
    }
    setLite(false);
  });
});
