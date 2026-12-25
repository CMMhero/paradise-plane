import { LOBBY_PETS, planPath, roomById, WALK_SPEED, type LobbyRoomId, type Point } from "@plaza/contracts";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { BODIES, isFree, TOP_SPEED, type Ground } from "./companion-walk";
import { forgetCompanions, mirrorOf, petPose, stepCompanion, type Companion, type State } from "./figure-pets";

const pets = LOBBY_PETS.filter((p) => p !== "none");
const open = (blocks: Ground["blocks"] = []): Ground => ({
  walk: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
  blocks,
  seats: [],
  others: new Float32Array(2),
  count: 0,
});

/** Right, back left past the pet, up, down and to the right again, then still. */
function owner(ms: number): { x: number; y: number; side: -1 | 1 } {
  const legs = [
    [600, 0, 0],
    [1500, 1, 0],
    [900, -1, 0],
    [600, 0, -1],
    [500, 0.7, 0.7],
  ] as const;
  let x = 0;
  let y = 0;
  let left = ms;
  let side: -1 | 1 = 1;
  for (const [length, dx, dy] of legs) {
    const t = Math.min(left, length) / 1000;
    if (left > 0 && dx !== 0) side = dx < 0 ? -1 : 1;
    x += dx * t * WALK_SPEED;
    y += dy * t * WALK_SPEED;
    left -= length;
    if (left <= 0) break;
  }
  return { x, y, side };
}
const WALKED = 4_100;

function run(
  pet: Companion["pet"],
  fps: number,
  ms: number,
  over: Partial<Companion> = {},
  each?: (c: Companion, st: State, t: number) => void,
  where = owner,
): State {
  forgetCompanions();
  let st!: State;
  for (let i = 0; (i * 1000) / fps <= ms; i++) {
    const t = (i * 1000) / fps;
    const { x, y, side } = where(t);
    const now = 1_000_000 + t;
    const c: Companion = {
      pet,
      side,
      t: now,
      now,
      seed: 42,
      stride: 0,
      seated: false,
      at: { x, y },
      ground: open(),
      reducedMotion: false,
      ...over,
    };
    st = stepCompanion(c);
    each?.(c, st, t);
  }
  return st;
}

beforeEach(() => forgetCompanions());

describe("feet", () => {
  it("a standing foot does not slide in the room, for every kind, at 30, 60 and 120 frames a second", () => {
    for (const pet of pets) {
      const { feet } = BODIES[pet];
      if (feet === 0) continue;
      for (const fps of [30, 60, 120])
        for (const size of ["small", "big"] as const) {
          const scale = size === "small" ? 0.78 : 1.24;
          const was = new Float64Array(12);
          const stood = Array<boolean>(6).fill(false);
          let worst = 0;
          let strides = 0;
          run(pet, fps, 6_000, { size }, (c, st) => {
            const p = petPose(c, st);
            const w = st.walk;
            for (let i = 0; i < feet; i++) {
              // Where the paw is drawn, back in the room.
              const x = w.x + p.feet[i * 3]! * mirrorOf(w) * scale;
              const y = w.y + p.feet[i * 3 + 1]! * scale;
              const stands = w.swing[i]! < 0;
              // Between frames it may have stepped: only a short way can be a slide.
              const moved = Math.hypot(x - was[i * 2]!, y - was[i * 2 + 1]!);
              if (stands && stood[i] && moved < 4) worst = Math.max(worst, moved);
              if (stands && !stood[i]) strides++;
              stood[i] = stands;
              was[i * 2] = x;
              was[i * 2 + 1] = y;
            }
          });
          expect(worst, `${pet} at ${fps}`).toBeLessThan(0.05);
          expect(strides, pet).toBeGreaterThan(feet * 5);
        }
    }
  }, 60_000);
  it("stands with every foot under it once it has stopped", () => {
    for (const pet of pets) {
      const b = BODIES[pet];
      const st = run(pet, 60, WALKED + 2_500);
      for (let i = 0; i < b.feet; i++) {
        expect(st.walk.swing[i], pet).toBe(-1);
        const own = b.stand ? Math.hypot(b.stand[i * 2]!, b.stand[i * 2 + 1]!) : b.half + b.apart;
        expect(Math.hypot(st.walk.rel[i * 2]!, st.walk.rel[i * 2 + 1]!), pet).toBeLessThan(own + 3);
      }
    }
  });
});

describe("going after its owner", () => {
  it("keeps up, never faster than it can run, and stays clear of them once settled", () => {
    let far = 0;
    let fast = 0;
    const st = run("cat", 60, WALKED + 2_500, {}, (_c, s) => {
      far = Math.max(far, Math.hypot(s.walk.x - s.walk.ox, s.walk.y - s.walk.oy));
      fast = Math.max(fast, s.walk.speed);
    });
    expect(far).toBeLessThan(120);
    expect(fast).toBeLessThanOrEqual(TOP_SPEED + 1);
    const apart = Math.hypot(st.walk.x - st.walk.ox, st.walk.y - st.walk.oy);
    expect(apart).toBeGreaterThan(18);
    expect(apart).toBeLessThan(50);
    expect(st.walk.speed).toBe(0);
    expect(st.sit).toBe(1);
  });
  it("picks up and loses speed and turns without a jump", () => {
    let v = [0, 0];
    let yaw: number | null = null;
    run("dog", 60, WALKED + 1_000, {}, (_c, { walk: w }) => {
      expect(Math.hypot(w.vx - v[0]!, w.vy - v[1]!)).toBeLessThan(26);
      if (yaw !== null) {
        const d = Math.abs(w.yaw.x - yaw) % (Math.PI * 2);
        expect(Math.min(d, Math.PI * 2 - d)).toBeLessThan(0.5);
      }
      v = [w.vx, w.vy];
      yaw = w.yaw.x;
    });
  });
  it("takes nearly the same way at 30, 60 and 120 frames a second", () => {
    const at = [1_000, 2_300, 3_600, 6_500];
    const ways = [30, 60, 120].map((fps) => {
      const out: number[] = [];
      run("fox", fps, 6_600, {}, (_c, { walk: w }, t) => {
        if (out.length / 2 < at.length && t >= at[out.length / 2]! - 0.01) out.push(w.x, w.y);
      });
      return out;
    });
    for (const way of ways) way.forEach((v, i) => expect(Math.abs(v - ways[1]![i]!)).toBeLessThan(5));
  });
  it("goes round furniture the way its owner did, and settles off it", () => {
    const block = { x: 60, y: -60, w: 80, h: 50 };
    const ground = open([block]);
    // Under the block, up its far side, then stop close against it.
    const round = (ms: number) => {
      const d = (Math.max(0, ms - 500) / 1000) * WALK_SPEED;
      return d < 160
        ? { x: d, y: 0, side: 1 as const }
        : { x: 160 - Math.min(18, Math.max(0, d - 220)), y: -Math.min(40, d - 160), side: -1 as const };
    };
    let inside = 0;
    const st = run(
      "rabbit",
      60,
      4_000,
      { ground },
      (_c, { walk: w }) => {
        if (!isFree(ground, w.x, w.y)) inside++;
      },
      round,
    );
    expect(inside).toBe(0);
    expect(st.walk.speed).toBe(0);
    expect(st.sit).toBe(1);
  });
  it("is simply there after a teleport, and does not dash across the room", () => {
    let fast = 0;
    const st = run(
      "dog",
      60,
      3_000,
      {},
      (_c, s) => {
        fast = Math.max(fast, s.walk.speed);
      },
      (ms) => ({ x: ms > 1_500 ? 900 : 0, y: ms > 1_500 ? 500 : 0, side: 1 }),
    );
    expect(Math.hypot(st.walk.x - 900, st.walk.y - 500)).toBeLessThan(60);
    expect(fast).toBe(0);
  });
  it("steps aside when its owner walks into it", () => {
    const st = run("panda", 60, 3_000, {}, undefined, (ms) => ({
      x: -Math.min(28, Math.max(0, ms - 1_500) * 0.1),
      y: 0,
      side: 1,
    }));
    expect(Math.hypot(st.walk.x - st.walk.ox, (st.walk.y - st.walk.oy) * 1.9)).toBeGreaterThan(17);
  });
  it("follows plainly under reduced motion: no hops, no springs, no naps", () => {
    const st = run(
      "frog",
      60,
      WALKED + 60_000,
      { reducedMotion: true, mood: "joy", moodMs: 400, hopMs: 200 },
      (_c, s) => {
        expect([s.hop, s.drag.x, s.bounce.x, s.nap, s.lie, s.gaze.x]).toEqual([0, 0, 0, 0, 0, 0]);
      },
    );
    expect(Math.hypot(st.walk.x - st.walk.ox, st.walk.y - st.walk.oy)).toBeLessThan(50);
  });
});

describe("in a real room", () => {
  /** Where an owner is who walks `stops` one after the other, round the furniture. */
  const tour = (id: LobbyRoomId, stops: readonly Point[]) => {
    const room = roomById(id);
    const way = [stops[0]!];
    for (const to of stops.slice(1)) way.push(...planPath(room, way.at(-1)!, to));
    return (ms: number) => {
      let left = (ms / 1000) * WALK_SPEED;
      let side: -1 | 1 = 1;
      for (let i = 1; i < way.length; i++) {
        const a = way[i - 1]!;
        const b = way[i]!;
        const far = Math.hypot(b.x - a.x, b.y - a.y);
        if (b.x !== a.x) side = b.x < a.x ? -1 : 1;
        if (left <= far) return { x: a.x + ((b.x - a.x) * left) / far, y: a.y + ((b.y - a.y) * left) / far, side };
        left -= far;
      }
      return { ...way.at(-1)!, side };
    };
  };

  it("no kind of companion ever goes through a rack, a counter or a table", () => {
    const tours = [
      ["warehouse", [560, 370], [560, 200], [1060, 600], [330, 760], [720, 960]],
      ["cafe", [560, 400], [310, 160], [700, 250], [180, 640], [840, 560]],
      ["lounge", [500, 330], [180, 420], [840, 420], [300, 800], [960, 520]],
    ] as const;
    for (const [id, ...stops] of tours) {
      const room = roomById(id);
      const where = tour(
        id,
        stops.map(([x, y]) => ({ x, y })),
      );
      const ground: Ground = { ...open(room.blocks), walk: room.walk, seats: room.seats };
      for (const pet of pets) {
        let free = false;
        const through: string[] = [];
        run(
          pet,
          30,
          14_000,
          { ground, size: "big" },
          (_, { walk }) => {
            const now = isFree(ground, walk.x, walk.y);
            if (free && !now) through.push(`${Math.round(walk.x)},${Math.round(walk.y)}`);
            free = now;
          },
          where,
        );
        expect(free, `${pet} in the ${id}`).toBe(true);
        expect(through, `${pet} in the ${id}`).toEqual([]);
      }
    }
  }, 60_000);
});
