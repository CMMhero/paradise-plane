import { stepCompanions } from "./companion-layer";
import { DEFAULT_AVATAR, LOBBY_PETS, roomById } from "@plaza/contracts";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { flyIn, rideAt, RIDES, shoulderOf } from "./companion-ride";
import { createSpine, LINKS, restSpine, slither, spineInto } from "./companion-spine";
import { depthOf, forgetCompanions, petPose, stepCompanion, type Companion, type State } from "./figure-pets";

const riders = LOBBY_PETS.filter((p) => p !== "none" && RIDES[p]) as Exclude<Companion["pet"], "none">[];
const ground = {
  walk: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
  seats: [],
  others: new Float32Array(2),
  count: 0,
};
const at = (pet: Companion["pet"], t: number, over: Partial<Companion> = {}): Companion => ({
  pet,
  side: 1,
  t: 1e6 + t,
  now: 1e6 + t,
  seed: 9,
  stride: 0,
  seated: false,
  at: { x: 0, y: 0 },
  ground,
  reducedMotion: false,
  ...over,
});
/** Stands about from 0 to `ms`. */
function wait(pet: Companion["pet"], ms: number, over: Partial<Companion> = {}): State {
  let st!: State;
  for (let t = 0; t <= ms; t += 20) st = stepCompanion(at(pet, t, over));
  return st;
}

beforeEach(() => forgetCompanions());

describe("riding its owner", () => {
  it("goes up once they have stood a while, in front of them, and comes down when they walk off", () => {
    for (const pet of riders) {
      forgetCompanions();
      expect(wait(pet, 600).ride, pet).toBe(0);
      const st = wait(pet, 16_000);
      expect(st.ride, pet).toBe(1);
      expect(depthOf(at(pet, 0), st)).toBeGreaterThan(0);
      let x = 0;
      for (let t = 16_020; t < 17_600; t += 20) stepCompanion(at(pet, t, { at: { x: (x += 4.6), y: 0 } }));
      expect(st.ride, pet).toBe(0);
      expect(Math.abs(st.walk.x - x)).toBeLessThan(120);
    }
  });
  it("another pet picked while one is up there starts on the floor, whatever kind it is", () => {
    for (const pet of LOBBY_PETS) {
      if (pet === "none" || pet === "bat") continue;
      forgetCompanions();
      wait("bat", 9_000);
      const c = at(pet, 9_020);
      const st = stepCompanion(c);
      expect(st.ride, pet).toBe(0);
      expect(() => petPose(c, st), pet).not.toThrow();
    }
  });
  it("stays on the floor beside someone seated, on a back, or with reduced motion", () => {
    for (const over of [{ seated: true }, { place: 1.7 }, { reducedMotion: true, t: 0 }])
      for (const pet of riders) {
        forgetCompanions();
        expect(wait(pet, 12_000, over).ride, pet).toBe(0);
      }
  });
  it("the bat hangs head down from a lamp near by, even over someone seated, and not without one", () => {
    const hook = { x: 40, y: 20, h: 44 };
    const st = wait("bat", 9_000, { hook, seated: true });
    expect(st.ride).toBe(1);
    expect(petPose(at("bat", 9_000, { hook, seated: true }), st).hang).toBe(1);
    // The lamp out of reach, it lets go.
    for (let t = 9_020; t < 10_000; t += 20) stepCompanion(at("bat", t, { seated: true }));
    expect(st.ride).toBe(0);
  });
  it("every way up starts where the pet stands and ends on the shoulder, without a jump", () => {
    for (const way of ["climb", "flutter", "glide", "leap"] as const) {
      let last = { ...rideAt(way, 0, -30, 4, { x: 13, y: 0, h: 21 }) };
      expect([last.x, last.y, last.z].map((v) => Math.round(v) + 0)).toEqual([-30, 4, 0]);
      for (let k = 0.01; k < 1.0001; k += 0.01) {
        const p = { ...rideAt(way, Math.min(1, k), -30, 4, { x: 13, y: 0, h: 21 }) };
        expect(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z), way).toBeLessThan(3.4);
        last = p;
      }
      expect([last.x, last.y, last.z].map((v) => Math.round(v))).toEqual([13, 0, 21]);
    }
    expect(shoulderOf(10, 5, -1).x).toBeLessThan(10);
  });
  it("what flies in ends exactly on its spot", () => {
    const p = flyIn(0, 1);
    expect(Math.hypot(p.x, p.y, p.z)).toBe(0);
    expect(flyIn(1, 1).z).toBeGreaterThan(40);
    stepCompanion(at("parrot", 0, { arrived: true }));
    expect(stepCompanion(at("parrot", 20)).entry).toBeGreaterThan(1);
    expect(stepCompanion(at("cat", 0, { arrived: true, seed: 5 })).entry).toBe(0);
    // The room says where they really stand a second later: it flies in to there, not to the old place.
    let st!: State;
    for (let t = 20; t < 1_600; t += 20) st = stepCompanion(at("parrot", t));
    expect(st.entry).toBe(0);
    st = stepCompanion(at("parrot", 1_600, { at: { x: 700, y: 0 } }));
    expect(st.entry).toBeGreaterThan(1);
    for (let t = 1_620; t < 9_000; t += 20) stepCompanion(at("parrot", t, { at: { x: 700, y: 0 } }));
    expect(stepCompanion(at("parrot", 9_000, { at: { x: 0, y: 0 } })).entry).toBe(0);
  });
});

describe("the snake", () => {
  it("its body goes where its head went: no link ever leaves the track sideways", () => {
    const s = createSpine();
    restSpine(s, 0, 0, 1);
    const track: number[] = [];
    const out = new Float32Array(LINKS * 2);
    let x = 0;
    let y = 0;
    for (let i = 0; i < 240; i++) {
      const nx = x + (i < 120 ? 3.9 : 2.4);
      const ny = y + (i < 120 ? 0 : 2.4);
      for (let k = 0; k < 4; k++) {
        slither(
          s,
          lerp(x, nx, k / 4),
          lerp(y, ny, k / 4),
          lerp(x, nx, (k + 1) / 4),
          lerp(y, ny, (k + 1) / 4),
          1,
          0,
          1,
          1 / 240,
        );
        track.push(s.hx, s.hy);
      }
      x = nx;
      y = ny;
      if (i < 40) continue;
      spineInto(s, 0, 0, 1, 1, 0, 0, out);
      for (let j = 0; j < LINKS; j++) {
        let best = Infinity;
        for (let q = Math.max(0, track.length - 200); q < track.length - 2; q += 2)
          best = Math.min(
            best,
            off(out[j * 2]!, out[j * 2 + 1]!, track[q]!, track[q + 1]!, track[q + 2]!, track[q + 3]!),
          );
        expect(best, `link ${j}`).toBeLessThan(0.45);
      }
    }
  });
  it("winds itself up at rest and stretches out to go", () => {
    const st = wait("snake", 4_000);
    expect(st.spine.coil).toBeGreaterThan(0.95);
    let x = 0;
    for (let t = 4_020; t < 5_400; t += 20) stepCompanion(at("snake", t, { at: { x: (x += 4.6), y: 0 } }));
    expect(st.spine.coil).toBeLessThan(0.05);
  });
});

it("a snowman melts slowly in the warm and firms up again", () => {
  expect(wait("snowman", 2_000, { warm: 1 }).melt).toBeLessThan(0.35);
  const st = wait("snowman", 20_000, { warm: 1, seed: 11 });
  expect(st.melt).toBeGreaterThan(0.85);
  for (let t = 20_020; t < 40_000; t += 20) stepCompanion(at("snowman", t, { seed: 11 }));
  expect(st.melt).toBeLessThan(0.05);
});

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** From (px, py) to the segment (ax, ay)-(bx, by). */
function off(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / Math.max(1e-9, dx * dx + dy * dy)));
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
}

describe("your own way into a room", () => {
  it("brings a flier in after you, though the room's first frames had nobody in them; not at the first room", () => {
    const view = { x0: -9e3, y0: -9e3, x1: 9e3, y1: 9e3 };
    const you = {
      entry: { person: { sub: "door-test", avatar: { ...DEFAULT_AVATAR, pet: "parrot" }, seat: null }, emote: null },
      pos: { x: 500, y: 300 },
      isYou: true,
      walking: false,
      facing: "right",
    };
    const step = (room: "hallway" | "warehouse", now: number, here: boolean) =>
      stepCompanions(
        {
          room: roomById(room)!,
          people: here ? [you] : [],
          now,
          reducedMotion: false,
          font: "x",
          camera: { x: 0, y: 0, scale: 1 },
          dpr: 1,
        } as unknown as Parameters<typeof stepCompanions>[0],
        view as Parameters<typeof stepCompanions>[1],
      )[0]?.st?.entry;
    let t = 5_000_000;
    step("hallway", t, false);
    expect(step("hallway", (t += 20), true)).toBe(0);
    for (let i = 0; i < 200; i++) step("hallway", (t += 20), true);
    step("warehouse", (t += 20), false);
    step("warehouse", (t += 20), false);
    expect(step("warehouse", (t += 20), true)).toBeGreaterThan(1);
  });
});
