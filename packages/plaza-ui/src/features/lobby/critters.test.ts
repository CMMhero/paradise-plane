import { roomById } from "@plaza/contracts";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { feedsThisHour } from "./aquarium-feeds";
import { clearStamps, stampsHeld } from "./critter-stamps";
import {
  critterSnapshot,
  drawCrittersAbove,
  drawCrittersBelow,
  feedBirds,
  feedPond,
  feedTank,
  resetCritters,
  stepCritters,
  type CritterFrame,
  type CritterProbe,
} from "./critters";

const GARDEN = roomById("garden");
const CAFE = roomById("cafe");
/** A Wednesday in 2026, moved to the start of a 25 s bird slot so perches do not change mid-test. */
const T0 = Math.ceil(Date.UTC(2026, 11, 16, 3, 0, 0) / 25_000) * 25_000 + 1000;

const frame = (over: Partial<CritterFrame> = {}): CritterFrame => ({
  room: GARDEN,
  now: T0,
  dtMs: 0,
  people: [],
  reducedMotion: false,
  ...over,
});

/** Steps from `from` to `to` in `stepMs` slices; returns the last time stepped. */
function run(base: Partial<CritterFrame>, from: number, to: number, stepMs = 50): number {
  let now = from;
  for (; now <= to; now += stepMs) stepCritters(frame({ ...base, now, dtMs: stepMs }));
  return now - stepMs;
}

const of = (kind: string): CritterProbe[] => critterSnapshot().filter((c) => c.kind === kind);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** A context that accepts every call and counts fills (rectangles and paths). */
function fakeContext() {
  const calls = { fills: 0 };
  const ctx = new Proxy({ calls } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === "fillRect" || key === "fill") return () => void calls.fills++;
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D & { calls: typeof calls };
}

beforeEach(resetCritters);

describe("determinism", () => {
  test("the same time gives the same positions after a reset", () => {
    stepCritters(frame());
    const a = critterSnapshot();
    resetCritters();
    stepCritters(frame());
    expect(critterSnapshot()).toEqual(a);
    expect(a.length).toBeGreaterThan(20);
  });

  test("critters move as time passes", () => {
    stepCritters(frame());
    const a = of("fish").map((f) => ({ x: f.x, y: f.y }));
    stepCritters(frame({ now: T0 + 7000, dtMs: 50 }));
    const b = of("fish");
    expect(b.some((f, i) => dist(f, a[i]!) > 5)).toBe(true);
  });
});

describe("water bounds", () => {
  test("pond fish stay in the water; ducks swim there or walk its bank, off the lily pads", () => {
    const pads = [
      [660, 470],
      [840, 440],
      [760, 500],
    ] as const;
    let ashore = 0;
    for (let t = 0; t < 600_000; t += 1500) {
      stepCritters(frame({ now: T0 + t, dtMs: 50 }));
      for (const c of [...of("fish"), ...of("duck")]) {
        if (c.state === "ashore") ashore++;
        expect(c.x).toBeGreaterThanOrEqual(600);
        expect(c.x).toBeLessThanOrEqual(920);
        expect(c.y).toBeGreaterThanOrEqual(414);
        expect(c.y).toBeLessThanOrEqual(c.kind === "duck" ? 604 : 566);
        if (c.kind === "duck")
          for (const [px, py] of pads) expect(c.x >= px && c.x <= px + 22 && c.y >= py && c.y <= py + 14).toBe(false);
      }
    }
    expect(ashore).toBeGreaterThan(20);
  });

  test("fish stay in bounds while swarming to food at the pond's edge", () => {
    feedPond({ x: 960, y: 500 }, T0);
    for (let t = 0; t < 9000; t += 100) {
      stepCritters(frame({ now: T0 + t, dtMs: 100 }));
      for (const f of of("fish")) {
        expect(f.x).toBeLessThanOrEqual(920);
        expect(f.x).toBeGreaterThanOrEqual(600);
      }
    }
  });
});

describe("spooking", () => {
  test("a bird near a person flies away smoothly, then comes back to a perch", () => {
    stepCritters(frame());
    const start = of("bird")[0]!;
    expect(start.state).toBe("perched");
    const person = [{ x: start.x, y: start.y + 20 }];
    let prev = { x: start.x, y: start.y };
    let maxStep = 0;
    let now = T0;
    for (; now < T0 + 3000; now += 50) {
      stepCritters(frame({ now, dtMs: 50, people: person }));
      const b = of("bird")[0]!;
      maxStep = Math.max(maxStep, dist(b, prev));
      prev = b;
    }
    const flown = of("bird")[0]!;
    expect(dist(flown, start)).toBeGreaterThan(70);
    expect(flown.state === "fleeing" || flown.state === "away").toBe(true);
    // It never teleported: the fastest step is one frame of flight (< 25 units in 50 ms).
    expect(maxStep).toBeLessThan(25);

    // Nobody near any more: it returns within the slot (the flee lasts at most 11 s plus the flight).
    const end = run({ people: [] }, now, T0 + 20_000);
    const back = of("bird")[0]!;
    expect(back.state).toBe("perched");
    expect(end).toBeLessThan(T0 + 25_000);
    expect(dist(back, flown)).toBeGreaterThan(70);
  });

  test("a person walking past quickly only alerts a bird: it eases, it does not bolt", () => {
    stepCritters(frame());
    const start = of("bird")[0]!;
    stepCritters(frame({ now: T0 + 50, dtMs: 50, people: [{ x: start.x, y: start.y + 10 }] }));
    stepCritters(frame({ now: T0 + 100, dtMs: 50, people: [] }));
    expect(of("bird")[0]!.state).toBe("perched");
  });

  test("a frog hops off its pad when someone is near and returns later", () => {
    stepCritters(frame());
    const pad = { x: 671, y: 476 };
    expect(of("frog")[0]!.state).toBe("pad");
    run({ people: [{ x: pad.x, y: pad.y + 30 }] }, T0, T0 + 1000);
    const frog = of("frog")[0]!;
    expect(frog.state).toBe("submerged");
    // The other frog is far from the person and stays put.
    expect(of("frog")[1]!.state).toBe("pad");
    // Under for at least ~8 s.
    run({ people: [] }, T0 + 1050, T0 + 6000);
    expect(of("frog")[0]!.state).toBe("submerged");
    run({ people: [] }, T0 + 6050, T0 + 16_000);
    expect(of("frog")[0]!.state).toBe("pad");
  });

  test("a squirrel climbs away from a person", () => {
    stepCritters(frame());
    const s = of("squirrel")[0]!;
    const before = { x: s.x, y: s.y };
    run({ people: [{ x: before.x, y: before.y + 10 }] }, T0, T0 + 1500);
    const after = of("squirrel")[0]!;
    expect(dist(after, before)).toBeGreaterThan(20);
  });
});

describe("feeding", () => {
  test("feedPond pulls the fish towards the pellets", () => {
    const at = { x: 690, y: 540 };
    stepCritters(frame());
    const before = of("fish").map((f) => dist(f, at));
    feedPond(at, T0);
    run({}, T0, T0 + 3000, 100);
    const after = of("fish").map((f) => dist(f, at));
    expect(after.every((d) => d < 25)).toBe(true);
    expect(after.reduce((a, b) => a + b, 0)).toBeLessThan(before.reduce((a, b) => a + b, 0));
    // After the food runs out they drift back to their loops.
    run({}, T0 + 3100, T0 + 12_000, 100);
    expect(of("fish").some((f) => dist(f, at) > 40)).toBe(true);
  });

  test("ducks paddle over to the pellets, then back to their round", () => {
    const at = { x: 760, y: 460 };
    stepCritters(frame());
    feedPond(at, T0);
    let prev = of("duck");
    let closest = Infinity;
    for (let t = 16; t < 30_000; t += 16) {
      stepCritters(frame({ now: T0 + t, dtMs: 16 }));
      const ducks = of("duck");
      ducks.forEach((d, i) => expect(dist(d, prev[i]!)).toBeLessThan(3));
      closest = Math.min(closest, ...ducks.map((d) => dist(d, at)));
      prev = ducks;
    }
    expect(closest).toBeLessThan(30);
    resetCritters();
    stepCritters(frame({ now: T0 + 16 * 1874, dtMs: 16 }));
    of("duck").forEach((d, i) => expect(dist(d, prev[i]!)).toBeLessThan(0.5));
  });

  test("feedTank feeds the cafe's aquarium (aquarium.ts draws it)", () => {
    feedTank(T0);
    expect(feedsThisHour("cafe", "fishtank", T0 + 1)).toBe(1);
  });

  test("feedBirds sends birds to the feeder", () => {
    stepCritters(frame());
    feedBirds(T0);
    run({}, T0, T0 + 12_000, 100);
    for (const b of of("bird").slice(0, 4)) {
      expect(b.state).toBe("perched");
      expect(dist(b, { x: 480, y: 185 })).toBeLessThan(60);
    }
  });
});

describe("rooms and drawing", () => {
  test("rooms without critters do nothing", () => {
    const ctx = fakeContext();
    const hall = frame({ room: roomById("hallway") });
    stepCritters(hall);
    drawCrittersBelow(ctx, hall);
    drawCrittersAbove(ctx, hall);
    expect(ctx.calls.fills).toBe(0);
    expect(critterSnapshot()).toEqual([]);
  });

  test("garden and cafe paint, and the garden stays cheap", () => {
    const ctx = fakeContext();
    const g = frame({ now: T0 + 3000 });
    stepCritters(g);
    drawCrittersBelow(ctx, g);
    drawCrittersAbove(ctx, g);
    expect(ctx.calls.fills).toBeGreaterThan(20);
    expect(ctx.calls.fills).toBeLessThan(700);
    // The cafe has no critters of its own any more: its tank is an aquarium.
    const cctx = fakeContext();
    const c = frame({ room: CAFE });
    drawCrittersBelow(cctx, c);
    drawCrittersAbove(cctx, c);
    expect(cctx.calls.fills).toBe(0);
  });

  test("on a screen the animals that keep still or go in circles are pictures, and the pictures cost less than they save", () => {
    clearStamps();
    let offscreen = 0;
    let canvases = 0;
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        constructor() {
          canvases += 1;
        }
        getContext = () => {
          const c = fakeContext();
          return new Proxy(c, {
            get: (target, key) => {
              if (key === "fill" || key === "fillRect") offscreen += 1;
              return Reflect.get(target, key);
            },
          });
        };
      },
    );
    try {
      const ctx = Object.assign(fakeContext(), { getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }) });
      const at = (now: number) => {
        const g = frame({ now });
        stepCritters(g);
        ctx.calls.fills = offscreen = 0;
        drawCrittersBelow(ctx, g);
        drawCrittersAbove(ctx, g);
        return ctx.calls.fills + offscreen;
      };
      // A pose seen a few times is painted; after that one frame is copies, with the shadows and the water drawn.
      for (let i = 0; i < 20; i++) at(T0 + 3_000);
      expect(at(T0 + 3_000)).toBeLessThan(120);
      // While they go about their day, all that is drawn counts, on the screen and off it.
      let all = 0;
      let frames = 0;
      canvases = 0;
      for (let now = T0 + 3_000; now < T0 + 23_000; now += 16) {
        all += at(now);
        frames += 1;
      }
      expect(all / frames).toBeLessThan(230);
      expect(canvases / frames).toBeLessThan(1);
      expect(stampsHeld()).toBeLessThanOrEqual(5_000_000);
    } finally {
      vi.unstubAllGlobals();
      clearStamps();
    }
  });

  test("drawing without a step primes the state", () => {
    const ctx = fakeContext();
    drawCrittersBelow(ctx, frame());
    expect(of("fish")).toHaveLength(5);
  });

  test("reduced motion keeps everything at rest, whatever the clock and the people do", () => {
    const people = [{ x: 700, y: 500 }];
    stepCritters(frame({ reducedMotion: true, people }));
    const a = critterSnapshot();
    stepCritters(frame({ reducedMotion: true, now: T0 + 40_000, dtMs: 200, people }));
    expect(critterSnapshot()).toEqual(a);
    expect(of("bird").every((b) => b.state === "perched")).toBe(true);
    expect(of("frog").every((f) => f.state === "pad")).toBe(true);
    drawCrittersAbove(fakeContext(), frame({ reducedMotion: true }));
  });
});

describe("critter motion maths", () => {
  test("flutter is deterministic, bounded and still with reduced motion", async () => {
    const { flutter } = await import("./critters");
    const a = { dx: 0, dy: 0, open: 0 };
    const b = { dx: 0, dy: 0, open: 0 };
    for (let t = 0; t < 10_000; t += 97) {
      flutter(2, t, false, a);
      flutter(2, t, false, b);
      expect(a).toEqual(b);
      expect(Math.abs(a.dx)).toBeLessThan(3.5);
      expect(Math.abs(a.dy)).toBeLessThan(3.5);
      expect(a.open).toBeGreaterThanOrEqual(0.15);
      expect(a.open).toBeLessThanOrEqual(1);
    }
    expect(flutter(1, 5_000, true, a)).toEqual({ dx: 0, dy: 0, open: 1 });
  });

  test("fins beat, and rest with reduced motion", async () => {
    const { finBeat } = await import("./critters");
    expect(finBeat(0, 1234, true, true)).toBe(0);
    expect(finBeat(0, 1234, true, false)).not.toBe(0);
  });

  test("nothing jumps from frame to frame, whoever walks through", () => {
    const quick: Record<string, number> = { bird: 13, squirrel: 9, frog: 4, duck: 2, butterfly: 3, bee: 4, fish: 5 };
    let prev: CritterProbe[] = [];
    for (let t = 0; t < 120_000; t += 16) {
      // Someone strolls round the garden, past the pond, the trees and the benches.
      const a = t / 9_000;
      const people = [{ x: 700 + Math.cos(a) * 330, y: 440 + Math.sin(a * 1.7) * 300 }];
      stepCritters(frame({ now: T0 + t, dtMs: 16, people }));
      const now = critterSnapshot();
      now.forEach((c, i) => {
        const p = prev[i];
        if (p) expect(dist(c, p), `${c.kind} ${c.id} ${p.state}>${c.state} at ${t}`).toBeLessThan(quick[c.kind]!);
      });
      prev = now;
    }
  });

  test("a browser that joins midway sees the garden the others see", () => {
    for (const t of [3_000, 22_900, 41_000, 97_777]) {
      resetCritters();
      for (let u = t - 5_000; u < t; u += 40) stepCritters(frame({ now: T0 + u, dtMs: 40 }));
      stepCritters(frame({ now: T0 + t, dtMs: 40 }));
      const there = critterSnapshot();
      resetCritters();
      stepCritters(frame({ now: T0 + t, dtMs: 16 }));
      expect(critterSnapshot()).toEqual(there);
    }
  });

  test("birds, butterflies and bees shelter from the rain", async () => {
    const { setWeather } = await import("./weather");
    const { CLEAR_WEATHER } = await import("@plaza/contracts");
    const ctx = fakeContext();
    setWeather({ ...CLEAR_WEATHER, kind: "rain", intensity: 0.8 });
    drawCrittersAbove(ctx, frame());
    setWeather(CLEAR_WEATHER);
    expect(ctx.calls.fills).toBe(0);
  });
});
