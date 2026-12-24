import { LOBBY_ARRIVALS } from "@plaza/contracts";
import { describe, expect, it } from "vite-plus/test";
import { ARRIVAL_MS, arrivalMs, arrivalShift, arrivalPhase, arrivalPose, drawArriving } from "./arrival-fx";

const effects = LOBBY_ARRIVALS.filter((e) => e !== "none");

function fakeCtx() {
  let depth = 0;
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) => {
      if (key === "save") return () => void (depth += 1);
      if (key === "restore") return () => void (depth -= 1);
      return key in target ? target[key] : () => {};
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, depth: () => depth };
}

describe("arrival effects", () => {
  it("run 0.8 to 1.4 seconds, then are over", () => {
    for (const effect of effects) {
      const ms = arrivalMs(effect);
      expect(ms, effect).toBeGreaterThanOrEqual(800);
      expect(ms, effect).toBeLessThanOrEqual(ARRIVAL_MS);
      expect(arrivalPhase({ at: 1000 }, effect, 1000, false)).toBe(0);
      expect(arrivalPhase({ at: 1000 }, effect, 1000 + ms, false)).toBeNull();
    }
  });

  it("stay quiet with reduced motion, without an arrival or a pick", () => {
    expect(arrivalPhase({ at: 0 }, "poof", 100, true)).toBeNull();
    expect(arrivalPhase(null, "poof", 100, false)).toBeNull();
    expect(arrivalPhase({ at: 0 }, "none", 100, false)).toBeNull();
  });

  it("leave the figure standing as usual at the end, without a jump", () => {
    for (const effect of effects) {
      const { hidden, sx, sy, dy, hole, from, slit } = arrivalPose(effect, 0.999);
      expect({ hidden, hole, from, slit }, effect).toEqual({ hidden: false, hole: 0, from: null, slit: null });
      for (const v of [sx, sy]) expect(v, effect).toBeCloseTo(1, 2);
      expect(dy, effect).toBeCloseTo(0, 1);
    }
  });

  it("keep the figure at the spot until it is out, then let it catch up", () => {
    const at = { at: 1000 };
    expect(arrivalShift(at, "lift", 1300, false)).toBeCloseTo(0);
    let last = 0;
    for (let now = 1000; now < 3000; now += 50) {
      const k = arrivalShift(at, "lift", now, false);
      expect(k).toBeGreaterThanOrEqual(last);
      last = k;
    }
    expect(last).toBeCloseTo(1);
    expect(arrivalShift(at, "lift", 1000, true)).toBe(1);
    expect(arrivalShift(null, "lift", 1000, false)).toBe(1);
  });

  it("draw at any moment and leave the canvas as it was", () => {
    for (const effect of effects)
      for (let p = 0; p < 1; p += 0.05) {
        const { ctx, depth } = fakeCtx();
        let drawn = 0;
        drawArriving(ctx, effect, p, { x: 5, y: 5 }, { x: 9, y: 5 }, () => (drawn += 1));
        expect(drawn).toBe(arrivalPose(effect, p).hidden ? 0 : 1);
        expect(depth(), `${effect} ${p}`).toBe(0);
      }
  });
});
