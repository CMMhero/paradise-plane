import { drawPondKoi } from "./garden-art";
import { roomById, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { aquariumRefusal, aquariumUsed, feedLocalTank, feedsThisHour, onYourFeed, setTanks } from "./aquarium-feeds";
import { drawAquarium, drawCafeTank, resetAquariums, schoolOf } from "./aquarium";
import {
  advanceSchool,
  bedAt,
  createSchool,
  foodLeft,
  maxSpeed,
  NO_INPUT,
  STEP_MS,
  stepSchool,
  type School,
  type SchoolInput,
  type TankBox,
} from "./fish";
import { resetPlay, setPlayFrame } from "./world-play";

const BOX: TankBox = { w: 108, h: 56, bedY: 45, slope: 4, obstacles: [{ x: 80, y: 32, r: 9 }], scale: 0.9 };
/** A step-aligned moment on 21 December 2026. */
const T = Math.floor(Date.UTC(2026, 11, 21, 3, 0, 0) / STEP_MS) * STEP_MS;
const N = Math.floor(T / STEP_MS);

const swimmers = (s: School) => s.fish.filter((f) => f.def.mode === "swim");
const input = (over: Partial<SchoolInput> = {}): SchoolInput => ({ ...NO_INPUT, ...over });

/** A context that takes every call (the drawing is checked for not throwing and for doing something). */
function fakeContext() {
  const calls = { fills: 0, strokes: 0 };
  const ctx = new Proxy({ calls } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === "fill" || key === "fillRect") return () => void calls.fills++;
      if (key === "stroke") return () => void calls.strokes++;
      if (key === "getTransform") return () => ({ a: 2 });
      if (key === "createLinearGradient" || key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D & { calls: typeof calls };
}

beforeEach(() => {
  resetAquariums();
  resetPlay();
});

describe("the school", () => {
  test("the feature stock is small and has every species; the desk stock fewer", () => {
    const feature = createSchool("t", "feature", BOX);
    const desk = createSchool("t", "desk", BOX);
    expect(feature.fish.length).toBeLessThanOrEqual(16);
    expect(new Set(feature.fish.map((f) => f.species))).toEqual(
      new Set(["tetra", "angelfish", "betta", "corydoras", "shrimp", "snail"]),
    );
    expect(desk.fish.length).toBeLessThan(feature.fish.length);
  });

  test("the same seed and clock give the same fish, step for step", () => {
    const a = createSchool("hallway:aquarium", "feature", BOX);
    const b = createSchool("hallway:aquarium", "feature", BOX);
    advanceSchool(a, T + 5_000, NO_INPUT);
    advanceSchool(b, T + 5_000, NO_INPUT);
    expect(b.fish.map((f) => [f.x, f.y, f.vx, f.vy])).toEqual(a.fish.map((f) => [f.x, f.y, f.vx, f.vy]));
    // A different tank swims differently.
    const c = createSchool("office:aquarium", "feature", BOX);
    advanceSchool(c, T + 5_000, NO_INPUT);
    expect(c.fish[0]!.x).not.toBe(a.fish[0]!.x);
  });

  test("a screen that opens the tank later lands near where the others show the fish", () => {
    const early = createSchool("x", "feature", BOX);
    for (let t = T; t <= T + 30_000; t += 16) advanceSchool(early, t, NO_INPUT);
    const late = createSchool("x", "feature", BOX);
    advanceSchool(late, T + 30_000, NO_INPUT);
    let total = 0;
    for (let i = 0; i < early.fish.length; i++)
      total += Math.hypot(early.fish[i]!.x - late.fish[i]!.x, early.fish[i]!.y - late.fish[i]!.y);
    // Within a couple of body lengths on average (boids jostle, the goals agree).
    expect(total / early.fish.length).toBeLessThan(12);
  });

  test("over a long swim nobody leaves the water, goes NaN or breaks the speed cap", () => {
    const s = createSchool("bounds", "feature", BOX);
    advanceSchool(s, T, NO_INPUT);
    let n = s.n;
    const feedAt = (n + 601) * STEP_MS;
    const bad: string[] = [];
    for (let k = 0; k < 30 * 120; k++) {
      stepSchool(
        s,
        ++n,
        input({ feeds: [{ at: feedAt, key: 42 }], curious: k % 400 < 200 ? 1 : 0, curiousX: k % 108 }),
      );
      for (const f of s.fish) {
        const ok =
          Number.isFinite(f.x + f.y + f.vx + f.vy + f.phase + f.pitch) &&
          f.x >= 0 &&
          f.x <= BOX.w &&
          f.y >= 0 &&
          f.y <= bedAt(BOX, f.x) + 0.01 &&
          (f.def.mode === "crawl" || Math.hypot(f.vx, f.vy) <= maxSpeed(f) + 1e-9) &&
          Math.abs(f.turn) <= 1 + 1e-9;
        if (!ok && bad.length < 5) bad.push(`${k} ${f.species} ${f.x} ${f.y} ${f.vx} ${f.vy}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test("fish swim round the decor rather than through it", () => {
    const s = createSchool("decor", "feature", BOX);
    advanceSchool(s, T, NO_INPUT);
    let inside = 0;
    let samples = 0;
    for (let k = 0; k < 30 * 60; k++) {
      stepSchool(s, s.n + 1, NO_INPUT);
      for (const f of swimmers(s)) {
        samples++;
        if (Math.hypot(f.x - 80, f.y - 32) < 9 * 0.6) inside++;
      }
    }
    expect(inside / samples).toBeLessThan(0.02);
  });

  test("someone at the glass draws the bold fish towards them", () => {
    const run = (curious: number) => {
      const s = createSchool("curious", "feature", BOX);
      advanceSchool(s, T, NO_INPUT);
      let near = 0;
      for (let k = 0; k < 30 * 8; k++) {
        stepSchool(s, s.n + 1, input({ curious, curiousX: 15 }));
        if (k > 30 * 4) for (const f of swimmers(s)) near += Math.abs(f.x - 15);
      }
      return near;
    };
    expect(run(1)).toBeLessThan(run(0) * 0.7);
  });
});

describe("feeding", () => {
  test("flakes drop at the surface, the fish rush them and nibble them away, the rest settle and get cleaned up", () => {
    const s = createSchool("feed", "feature", BOX);
    advanceSchool(s, T, NO_INPUT);
    const feeds = [{ at: T + 1_000, key: 123 }];
    const step = (seconds: number) => {
      for (let k = 0; k < seconds * 30; k++) stepSchool(s, s.n + 1, input({ feeds }));
    };
    step(1.1);
    expect(foodLeft(s)).toBe(10);
    expect(Math.max(...s.food.filter((f) => f.state !== 0).map((f) => f.y))).toBeLessThan(2);
    const calmBeat = swimmers(s)[0]!.excite;
    step(2);
    expect(swimmers(s).some((f) => f.excite > calmBeat + 0.5)).toBe(true);
    expect(s.full).toBeGreaterThan(0);
    // The school thickens round the flakes.
    const fx = s.food.filter((f) => f.state !== 0).reduce((sum, f, _i, all) => sum + f.x / all.length, 0);
    const tetras = s.fish.filter((f) => f.species === "tetra");
    expect(tetras.filter((f) => Math.abs(f.x - fx) < 30).length).toBeGreaterThan(tetras.length / 2);
    step(120);
    expect(foodLeft(s)).toBe(0);
    // Afterwards they calm down.
    step(10);
    expect(swimmers(s).every((f) => f.excite < 0.3)).toBe(true);
  });

  test("a well-fed school leaves flakes to settle for the bottom feeders", () => {
    const s = createSchool("sated", "feature", BOX);
    advanceSchool(s, T, NO_INPUT);
    s.full = 0.95;
    const feeds = [{ at: (s.n + 2) * STEP_MS, key: 9 }];
    for (let k = 0; k < 30 * 25; k++) {
      stepSchool(s, s.n + 1, input({ feeds }));
      s.full = Math.max(s.full, 0.95);
    }
    // Nothing was eaten in the water: every flake made it down to the gravel (or a bottom feeder there).
    expect(s.food.every((f) => f.state === 0 || f.state === 3)).toBe(true);
    expect(s.fish.filter((f) => f.def.mode === "swim").every((f) => f.nibble === 0)).toBe(true);
    for (let k = 0; k < 30 * 200; k++) {
      stepSchool(s, s.n + 1, input({ feeds }));
      s.full = Math.max(s.full, 0.95);
    }
    expect(foodLeft(s)).toBe(0);
  });

  test("flakes land in the same spots on every screen", () => {
    const a = createSchool("same", "feature", BOX);
    const b = createSchool("same", "feature", BOX);
    for (const s of [a, b]) {
      advanceSchool(s, T, NO_INPUT);
      stepSchool(s, N + 1, input({ feeds: [{ at: (N + 1) * STEP_MS, key: 777 }] }));
    }
    expect(b.food.map((f) => f.x)).toEqual(a.food.map((f) => f.x));
  });

  test("a screen that opens the tank mid-feed rebuilds the feed the others are watching", () => {
    const feeds = input({ feeds: [{ at: T, key: 5 }] });
    const watching = createSchool("mid", "feature", BOX);
    for (let t = T - 3_000; t <= T + 2_000; t += 16) advanceSchool(watching, t, feeds);
    const late = createSchool("mid", "feature", BOX);
    advanceSchool(late, T + 2_000, feeds);
    expect(foodLeft(late)).toBeGreaterThan(0);
    expect(foodLeft(late)).toBe(foodLeft(watching));
    expect(late.full).toBeGreaterThan(0);
    expect(Math.abs(late.full - watching.full)).toBeLessThan(0.1);
  });
});

describe("feeds in the browser", () => {
  const hallway = roomById("hallway");
  const tank = hallway.objects.find((object) => object.kind === "aquarium")!;

  test("a use event on a tank records a feed; yours says so; other objects are ignored", () => {
    const mine: string[] = [];
    onYourFeed((object) => mine.push(object.id));
    aquariumUsed(hallway, { object: tank.id, sub: "u-b", at: new Date(T).toISOString() }, T, "u-a");
    aquariumUsed(hallway, { object: tank.id, sub: "u-a", at: new Date(T + 1).toISOString() }, T + 1, "u-a");
    aquariumUsed(hallway, { object: "lift", sub: "u-a", at: new Date(T).toISOString() }, T, "u-a");
    expect(feedsThisHour("hallway", tank.id, T + 10)).toBe(2);
    expect(mine).toEqual([tank.id]);
  });

  test("the snapshot replaces a room's feeds, moved onto this clock", () => {
    feedLocalTank("hallway", tank.id, T);
    setTanks("hallway", [{ object: tank.id, fed: [new Date(T - 60_000).toISOString()] }], T, T + 5_000);
    expect(feedsThisHour("hallway", tank.id, T + 5_000)).toBe(1);
    setTanks("hallway", undefined, undefined, T);
    expect(feedsThisHour("hallway", tank.id, T)).toBe(0);
  });

  test("a full tank says when it takes food again", () => {
    for (let i = 0; i < 6; i++) feedLocalTank("hallway", tank.id, T + i * 60_000);
    expect(aquariumRefusal(hallway, tank.id, "full", T + 10 * 60_000)).toMatch(/about 50 min/);
    expect(aquariumRefusal(hallway, tank.id, "cooldown")).toMatch(/just fed/);
    expect(aquariumRefusal(hallway, "lift", "full")).toBeNull();
  });
});

describe("drawing", () => {
  const frameIn = (room: LobbyRoomDef, reducedMotion: boolean) =>
    setPlayFrame({
      room,
      you: "u-a",
      self: null,
      moving: false,
      facing: "down",
      people: [{ x: 1100, y: 480 }],
      objects: undefined,
      now: T,
      reducedMotion,
      font: "sans-serif",
      scale: 2,
    });

  test("the tank draws, and steps its fish, at full motion; frozen under reduced motion", () => {
    const hallway = roomById("hallway");
    const tank = hallway.objects.find((object) => object.kind === "aquarium")! as RoomObject;
    frameIn(hallway, false);
    const ctx = fakeContext();
    feedLocalTank("hallway", tank.id, T);
    drawAquarium(ctx, tank, T + 2_000, "hallway");
    expect(ctx.calls.fills).toBeGreaterThan(50);
    const school = schoolOf("hallway", tank);
    expect(school.n).toBe(Math.floor((T + 2_000) / STEP_MS));
    resetAquariums();
    frameIn(hallway, true);
    drawAquarium(ctx, tank, T + 2_000, "hallway");
    expect(schoolOf("hallway", tank).n).toBe(-1);
  });

  test("the cafe's tank and the pond koi use the same fish", () => {
    const cafe = roomById("cafe");
    frameIn(cafe, false);
    const old = cafe.objects.find((object) => object.bind === "fishtank")!;
    const ctx = fakeContext();
    drawCafeTank(ctx, old, T);
    drawPondKoi(ctx, 1, 10, 10, 0.5, 15, 1.2, false, 0.9);
    expect(ctx.calls.fills).toBeGreaterThan(20);
  });
});
