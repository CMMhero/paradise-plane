import {
  CLEAR_WEATHER,
  LOBBY_ROOM_IDS,
  nextPlaneStart,
  PLANE_FLIGHT_MS,
  planeAt,
  roomById,
  deedById,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  cloudVisibility,
  drawPlaneInGlass,
  drawPlaneShadow,
  groundTrack,
  PLANE_HIDDEN_CLOUD,
  SHADOW_ALPHA,
  shadowAlpha,
} from "./plane-draw";
import { roomHasSky } from "./room-art";
import { skyAt } from "./sky";
import { setWeather } from "./weather";

/** A Jakarta clock time (UTC+7) on a fixed day, as an epoch. */
const jakarta = (h: number, m = 0) => Date.UTC(2026, 11, 21, h - 7, m, 0);
/** Mid-flight of the first flight at or after a Jakarta hour. */
const flying = (h: number) => nextPlaneStart(jakarta(h)) + PLANE_FLIGHT_MS / 2;
const idle = (h: number) => nextPlaneStart(jakarta(h)) + PLANE_FLIGHT_MS + 60_000;

/** A context that counts every call by name. */
function recorder() {
  const calls: Record<string, number> = {};
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return () => void (calls[key] = (calls[key] ?? 0) + 1);
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, total: () => Object.values(calls).reduce((a, b) => a + b, 0) };
}

const GLASS = { x: 84, y: 16, w: 64, h: 26 };

afterEach(() => setWeather(CLEAR_WEATHER));

describe("visibility rules", () => {
  test("cloud hides the plane gradually and fully from the cut-off", () => {
    expect(cloudVisibility(0)).toBe(1);
    expect(cloudVisibility(0.4)).toBe(1);
    expect(cloudVisibility(0.6)).toBeGreaterThan(0);
    expect(cloudVisibility(0.6)).toBeLessThan(1);
    expect(cloudVisibility(PLANE_HIDDEN_CLOUD)).toBe(0);
    expect(cloudVisibility(1)).toBe(0);
  });

  test("the shadow needs sun: none at night or under heavy overcast, darkest in full sun", () => {
    expect(shadowAlpha(0)).toBe(0);
    expect(shadowAlpha(0.3)).toBe(0);
    expect(shadowAlpha(0.4)).toBeGreaterThan(0);
    expect(shadowAlpha(1)).toBe(SHADOW_ALPHA);
    expect(shadowAlpha(skyAt(jakarta(23)).sunStrength)).toBe(0);
    expect(shadowAlpha(skyAt(jakarta(12), { cloud: 0.9 }).sunStrength)).toBe(0);
    expect(shadowAlpha(skyAt(jakarta(12)).sunStrength)).toBe(SHADOW_ALPHA);
    expect(shadowAlpha(skyAt(jakarta(12), { cloud: 0.7 }).sunStrength)).toBeLessThan(SHADOW_ALPHA);
  });
});

describe("ground track", () => {
  const W = 2112;
  const H = 960;
  const at = (progress: number, heading: number, lane = 0) =>
    groundTrack({ x: 0, y: 0 }, { ...planeAt(0), active: true, progress, heading, lane }, W, H);

  test("crosses the room from outside one edge to outside the other, whatever the heading", () => {
    for (let k = 0; k < 16; k++) {
      const heading = (k / 16) * Math.PI * 2;
      const from = at(0, heading);
      const to = at(0.999, heading);
      const out = (p: { x: number; y: number }) => p.x < 0 || p.x > W || p.y < 0 || p.y > H;
      expect(out(from), `start ${k}`).toBe(true);
      expect(out(to), `end ${k}`).toBe(true);
      const mid = at(0.5, heading);
      expect(mid.x).toBeCloseTo(W / 2, 5);
      expect(mid.y).toBeCloseTo(H / 2, 5);
    }
  });

  test("moves along its heading and a lane shifts the track sideways", () => {
    const a = at(0.4, 0);
    const b = at(0.6, 0);
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.y).toBeCloseTo(a.y, 5);
    const side = at(0.5, 0, 1);
    expect(side.y).toBeGreaterThan(H / 2);
    expect(side.x).toBeCloseTo(W / 2, 5);
  });
});

describe("through a window", () => {
  test("draws nothing when no flight is on, and nothing under reduced motion", () => {
    const sky = skyAt(jakarta(12));
    const quiet = recorder();
    drawPlaneInGlass(quiet.ctx, GLASS, sky, idle(12), false);
    expect(quiet.total()).toBe(0);
    const still = recorder();
    drawPlaneInGlass(still.ctx, GLASS, sky, flying(12), true);
    expect(still.total()).toBe(0);
  });

  test("by day: a silhouette with a contrail, inside the glass area", () => {
    const now = flying(12);
    const { ctx, calls } = recorder();
    drawPlaneInGlass(ctx, GLASS, skyAt(now), now, false);
    expect(calls.fill).toBe(1);
    expect(calls.stroke).toBe(3);
    expect(calls.save).toBe(1);
    expect(calls.restore).toBe(1);
  });

  test("the crossing runs the way the flight heads", () => {
    for (const dir of [1, -1] as const) {
      let start = nextPlaneStart(jakarta(12));
      while (planeAt(start).dir !== dir) start = nextPlaneStart(start + PLANE_FLIGHT_MS);
      const xs: number[] = [];
      for (const p of [0.1, 0.5, 0.9]) {
        const now = start + p * PLANE_FLIGHT_MS;
        const state: Record<string, unknown> = {};
        let x = Number.NaN;
        const ctx = new Proxy(state, {
          get: (t, k: string) => (k === "translate" ? (tx: number) => void (x = tx) : k in t ? t[k] : () => {}),
          set: (t, k: string, v) => ((t[k] = v), true),
        }) as unknown as CanvasRenderingContext2D;
        drawPlaneInGlass(ctx, GLASS, skyAt(now), now, false);
        xs.push(x);
      }
      expect(Math.sign(xs[2]! - xs[0]!)).toBe(dir);
      expect(xs[1]!).toBeGreaterThan(GLASS.x - 12);
      expect(xs[1]!).toBeLessThan(GLASS.x + GLASS.w + 12);
    }
  });

  test("at night only blinking lights, no silhouette and no contrail", () => {
    const now = flying(23);
    const { ctx, calls } = recorder();
    drawPlaneInGlass(ctx, GLASS, skyAt(now), now, false);
    expect(calls.fill ?? 0).toBe(0);
    expect(calls.stroke ?? 0).toBe(0);
    expect(calls.fillRect).toBeGreaterThan(0);
  });

  test("heavy cloud or a storm hides it; thin cloud only dims it", () => {
    const now = flying(12);
    const storm = recorder();
    drawPlaneInGlass(storm.ctx, GLASS, skyAt(now, { cloud: 0.9 }), now, false);
    expect(storm.total()).toBe(0);
    const thin = recorder();
    drawPlaneInGlass(thin.ctx, GLASS, skyAt(now, { cloud: 0.6 }), now, false);
    expect(thin.calls.fill).toBe(1);
  });
});

describe("on the ground", () => {
  const draw = (now: number, still = false, cloud = 0) => {
    const r = recorder();
    drawPlaneShadow(r.ctx, 2112, 960, skyAt(now, { cloud }), now, still);
    return r;
  };

  test("a shadow in full sun: two soft passes of one path, state saved and restored", () => {
    const r = draw(flying(12));
    expect(r.calls.fill).toBe(2);
    expect(r.calls.save).toBe(1);
    expect(r.calls.restore).toBe(1);
  });

  test("nothing without a flight, at night, under heavy cloud or with reduced motion", () => {
    expect(draw(idle(12)).total()).toBe(0);
    expect(draw(flying(23)).total()).toBe(0);
    expect(draw(flying(12), false, 0.9).total()).toBe(0);
    expect(draw(flying(12), true).total()).toBe(0);
  });

  test("the shadow is never an image of the plane: nothing is drawn above the ground", () => {
    const r = draw(flying(12));
    expect(r.calls.stroke ?? 0).toBe(0);
    expect(r.calls.drawImage ?? 0).toBe(0);
  });
});

describe("the deed's rooms", () => {
  test("are exactly the rooms with sky (windows or the open garden)", () => {
    const withSky = LOBBY_ROOM_IDS.filter((id) => roomHasSky(roomById(id))).sort();
    expect([...(deedById("plane-look")!.rooms ?? [])].sort()).toEqual(withSky);
  });
});
