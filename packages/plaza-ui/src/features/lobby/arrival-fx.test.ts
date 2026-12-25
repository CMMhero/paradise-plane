import { LOBBY_ARRIVALS, roomById, WALK_SPEED } from "@plaza/contracts";
import { describe, expect, it } from "vite-plus/test";
import {
  ARRIVAL_MS,
  arrivalMs,
  comingEffect,
  departurePhase,
  arrivalHolds,
  arrivalLag,
  setOff,
  arrivalPhase,
  arrivalPose,
  drawArriving,
} from "./arrival-fx";
import { createTrack, insertSample, poseAt } from "./interp";
import { createPredictor, predict } from "./motion";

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
      const { hidden, sx, sy, dy, hole, from, upto, slit } = arrivalPose(effect, 0.999);
      expect({ hidden, hole, from, upto, slit }, effect).toEqual({
        hidden: false,
        hole: 0,
        from: null,
        upto: null,
        slit: null,
      });
      for (const v of [sx, sy]) expect(v, effect).toBeCloseTo(1, 2);
      expect(dy, effect).toBeCloseTo(0, 1);
    }
  });

  it("hold whoever comes in for exactly their own length, never for reduced motion, none or an old arrival", () => {
    for (const effect of effects) {
      const at = { at: 1000 };
      const over = 1000 + arrivalMs(effect);
      expect(arrivalMs(effect), effect).toBeLessThanOrEqual(3_000);
      expect(arrivalHolds(at, effect, 1000, false), effect).toBe(true);
      expect(arrivalHolds(at, effect, over - 1, false), effect).toBe(true);
      expect(arrivalHolds(at, effect, over, false), effect).toBe(false);
      expect(arrivalHolds(at, effect, 1100, true), effect).toBe(false);
      // The clock was set back meanwhile: not held at all rather than for an hour.
      expect(arrivalHolds(at, effect, -3_600_000, false), effect).toBe(false);
    }
    expect(arrivalHolds({ at: 1000 }, "none", 1000, false)).toBe(false);
    expect(arrivalHolds(null, "lift", 1000, false)).toBe(false);
    expect(setOff(null, "lift", 1000, false)).toBe(1);
    expect(setOff({ at: 1000 }, "lift", 1100, true)).toBe(1);
  });

  it("a key held down on arrival starts the walk from standing once the effect is over, at walking speed at most", () => {
    for (const frameMs of [16, 90]) {
      const at = { at: 1000 };
      const over = 1000 + arrivalMs("lift");
      const room = roomById("hallway");
      const from = { x: 700, y: 520 };
      const you = createPredictor(room, from, "down");
      let fastest = 0;
      for (let now = 1000; now < over + 1_500; now += frameMs) {
        const intent = arrivalHolds(at, "lift", now, false) ? null : { dx: 1, dy: 0 };
        const { x } = you.pos;
        predict(you, intent, frameMs * setOff(at, "lift", now, false));
        const speed = ((you.pos.x - x) / frameMs) * 1000;
        if (now < over) expect(you.pos).toEqual(from);
        else if (now < over + 60) expect(speed).toBeLessThan(WALK_SPEED * 0.5);
        fastest = Math.max(fastest, speed);
      }
      expect(you.pos.x).toBeGreaterThan(from.x + 100);
      expect(fastest).toBeLessThan(WALK_SPEED * 1.08);
    }
  });

  it("others see the same though the server walked them on at once: standing, then never much faster than a walk", () => {
    const track = createTrack({ t: 0, x: 0, y: 0, f: "right" });
    const over = arrivalMs("lift");
    let heard = 0;
    let last = 0;
    for (let now = 0; now < 9_000; now += 16) {
      track.lag = arrivalLag({ at: 0 }, "lift", now, false);
      for (; heard + 66 <= now; heard += 66) {
        const t = heard + 66;
        insertSample(track, { t, x: (Math.min(t, 6_000) * WALK_SPEED) / 1000, y: 0, f: "right" }, now - 120);
      }
      const { x, moving } = poseAt(track, now - 120, 16);
      if (now < over) expect([x, moving]).toEqual([0, false]);
      expect(x - last).toBeGreaterThan(-0.5);
      expect(((x - last) / 16) * 1000, String(now)).toBeLessThan(WALK_SPEED * 1.35);
      last = x;
    }
    // All of it was walked in the end.
    expect(last).toBeCloseTo((6_000 * WALK_SPEED) / 1000, 0);
    expect(arrivalLag({ at: 0 }, "lift", 9_000, false)).toBe(0);
  });

  it("leaving and teleporting follow the arrival until picked, and going away runs it backwards", () => {
    const look = { arrival: "poof", leaving: "follow", teleport: "portal" } as const;
    expect([comingEffect(look, "in"), comingEffect(look, "exit"), comingEffect(look, "tp")]).toEqual([
      "poof",
      "poof",
      "portal",
    ]);
    expect(comingEffect({ ...look, leaving: "none" }, "exit")).toBe("none");
    for (const effect of effects) {
      let last = 1;
      for (let now = 0; now < 5000; now += 40) {
        const p = departurePhase(0, effect, now);
        if (p === null) break;
        expect(p, effect).toBeLessThan(last);
        last = p;
      }
      expect(last, effect).toBeLessThan(0.1);
      expect(departurePhase(0, effect, 5000)).toBeNull();
    }
  });

  it("a crowd gets the simple show, the person in it all the same", () => {
    const { ctx, depth } = fakeCtx();
    let drawn = 0;
    drawArriving(ctx, "crane", 0.5, { x: 0, y: 0 }, { x: 0, y: 0 }, () => (drawn += 1), true);
    expect(drawn).toBe(1);
    expect(depth()).toBe(0);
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
