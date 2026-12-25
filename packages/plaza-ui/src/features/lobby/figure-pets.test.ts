import { LOBBY_PET_COATS, LOBBY_PET_EXTRAS, LOBBY_PETS } from "@plaza/contracts";
import { beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  ACT_EVERY_MS,
  actEnvelope,
  blinkAmount,
  companionCount,
  drawCompanion,
  forgetCompanions,
  IDLE_ACTS,
  joyHop,
  LIE_SEATED_S,
  idleActAt,
  NAP_SEATED_S,
  NAP_STANDING_S,
  petPose,
  restX,
  stepCompanion,
  twitch,
  type Companion,
  type IdleAct,
  howlAt,
  spitAt,
} from "./figure-pets";
import { coatName, coatOf } from "./figure-pets-coats";
import { loadPets, petArt, petOnItsWay } from "./figure-pets-all";
import type { PetPose } from "./figure-pets-draw";

function fakeContext() {
  const gradient = { addColorStop() {} };
  const target: Record<string | symbol, unknown> = {};
  const ctx = new Proxy(target, {
    get(t, key) {
      if (key in t) return t[key];
      if (typeof key !== "string") return undefined;
      return (..._a: unknown[]) => (key.startsWith("create") ? gradient : undefined);
    },
    set(t, key, value) {
      t[key] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D;
}

const pets = LOBBY_PETS.filter((p) => p !== "none");

/** How far it is from its owner, along the floor. */
const offset = (c: Companion): number => {
  const { walk } = stepCompanion(c);
  return walk.x - walk.ox;
};

const base = (over: Partial<Companion> = {}): Companion => ({
  pet: "cat",
  side: 1,
  t: 1000,
  now: 1000,
  seed: 42,
  stride: 0,
  seated: false,
  reducedMotion: false,
  ...over,
});

// Before anything else asks for one: a later lot is not there until its drawings have come.
const early = { here: petArt("cat"), late: petArt("lion"), wait: petOnItsWay("tiger"), none: petOnItsWay("cat") };
beforeAll(loadPets);
beforeEach(() => forgetCompanions());

describe("the wolf's howl", () => {
  it("comes only after dark in Jakarta, a few seconds at a time, smoothly", () => {
    const day = Date.UTC(2026, 0, 5, 5); // Noon there.
    const night = Date.UTC(2026, 0, 5, 14); // Nine in the evening.
    let heard = 0;
    let last = howlAt(night, 7);
    for (let t = 0; t < 68_000; t += 100) {
      expect(howlAt(day + t, 7)).toBe(0);
      const k = howlAt(night + t, 7);
      expect(Math.abs(k - last)).toBeLessThan(0.3);
      last = k;
      if (k > 0.5) heard += 100;
    }
    expect(heard).toBeGreaterThan(3_000);
    expect(heard).toBeLessThan(9_000);
  });
});

describe("the alpaca's patience", () => {
  it("ends once in a long while, the same for clocks a moment apart, and never before it is patted", () => {
    let spat = 0;
    const pats = 700;
    for (let i = 0; i < pats; i++) {
      const start = 1_800_000_000_000 + i * 6_000;
      const k = spitAt(start + 1_500, 1_500, 7);
      if (k > 0) spat++;
      expect(spitAt(start + 1_540, 1_500, 7)).toBe(k);
      expect(spitAt(start + 500, 500, 7)).toBe(0);
      expect(spitAt(start + 4_000, 4_000, 7)).toBe(0);
    }
    expect(spat / pats).toBeGreaterThan(0.08);
    expect(spat / pats).toBeLessThan(0.21);
  });
  it("is the alpaca's alone", () => {
    for (const pet of pets) {
      let most = 0;
      for (let i = 0; i < 40; i++) {
        const now = 100_000 + i * 2_000;
        const c = base({ pet, now, t: now, mood: "pat", moodMs: 1_500 });
        most = Math.max(most, petPose(c, stepCompanion(c)).spit);
      }
      expect(most > 0, pet).toBe(pet === "alpaca");
    }
  });
});

describe("the meerkat's watch and the pangolin's ball", () => {
  const rest = () => {
    const c = base({ reducedMotion: true });
    return { ...petPose(c, stepCompanion(c)), t: 700, f: 1, e: 0, head: 0 };
  };
  const top = (pet: "meerkat" | "pangolin", over: Partial<PetPose>) =>
    -petArt(pet)!.draw(fakeContext(), { ...rest(), ...over }, coatOf(pet, "natural", null)).hy;
  it("a sitting meerkat stands up tall, and lies as low as others", () => {
    expect(top("meerkat", { sit: 1 })).toBeGreaterThan(top("meerkat", { sit: 0 }) + 4);
    expect(top("meerkat", { sit: 0, nap: 1 })).toBeLessThan(top("meerkat", { sit: 0 }));
  });
  it("curls up without a jump in where its head is", () => {
    let last = top("pangolin", { sit: 1, nap: 0 });
    for (let k = 0.01; k <= 1; k += 0.01) {
      const now = top("pangolin", { sit: 1 - k, nap: k });
      expect(Math.abs(now - last), String(k)).toBeLessThan(0.6);
      last = now;
    }
  });
});

describe("drawings that load when needed", () => {
  it("are absent, then there; the first ones never wait", () => {
    expect(early.here).not.toBeNull();
    expect(early.none).toBeNull();
    expect(early.late).toBeNull();
    expect(early.wait).toBeInstanceOf(Promise);
    expect(petArt("lion")).not.toBeNull();
    expect(petOnItsWay("tiger")).toBeNull();
  });
});

describe("the pet's clock", () => {
  it("blink and twitch stay in 0..1 and are mostly off", () => {
    let on = 0;
    for (let t = 0; t < 30_000; t += 20) {
      const b = blinkAmount(t, 7);
      const w = twitch(t, 7);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
      if (b > 0) on++;
    }
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThan(150);
  });
  it("acts: at most one per slot, eased in and out, the same for a seed, different between seeds", () => {
    const out = { act: "none" as IdleAct, k: 0 };
    const seen = new Set<IdleAct>();
    // The first look may land in the middle of an act: there is nothing before it to jump from.
    let last: number | null = null;
    let differ = 0;
    for (let t = 1; t < ACT_EVERY_MS * 60; t += 40) {
      const { act, k } = idleActAt(t, 5, out);
      seen.add(act);
      const env = act === "none" ? 0 : actEnvelope(k);
      // Never a jump: an act fades in and out within its slot.
      if (last !== null) expect(Math.abs(env - last)).toBeLessThan(0.25);
      last = env;
      if (idleActAt(t, 6, { act: "none", k: 0 }).act !== act) differ++;
    }
    expect([...seen].sort()).toEqual([...IDLE_ACTS].sort());
    expect(differ).toBeGreaterThan(0);
    expect(idleActAt(0, 5, out).act).toBe("none");
  });
});

describe("companion state", () => {
  it("sits a moment after the owner stops, and gets up when they walk", () => {
    let now = 0;
    const run = (ms: number, stride: number) => {
      for (let i = 0; i < ms / 16; i++) {
        now += 16;
        stepCompanion(base({ now, t: now, stride }));
      }
    };
    run(400, 1);
    expect(stepCompanion(base({ now: now + 16, stride: 1 })).sit).toBeLessThan(0.05);
    run(300, 0);
    expect(stepCompanion(base({ now: now + 16, stride: 0 })).sit).toBeLessThan(0.1);
    run(1500, 0);
    expect(stepCompanion(base({ now: now + 16, stride: 0 })).sit).toBeGreaterThan(0.95);
    run(300, 1);
    expect(stepCompanion(base({ now: now + 16, stride: 1 })).sit).toBeLessThan(0.2);
  });
  it("trails further behind while walking", () => {
    expect(Math.abs(restX(1, 1))).toBeGreaterThan(Math.abs(restX(1, 0)));
  });
  it("crosses over when the owner turns instead of jumping", () => {
    let now = 0;
    for (let i = 0; i < 100; i++) stepCompanion(base({ now: (now += 16), side: 1 }));
    const x0 = offset(base({ now: (now += 16), side: 1 }));
    const x1 = offset(base({ now: (now += 16), side: -1 }));
    expect(Math.abs(x1 - x0)).toBeLessThan(4);
    for (let i = 0; i < 100; i++) stepCompanion(base({ now: (now += 16), side: -1 }));
    expect(offset(base({ now: (now += 16), side: -1 }))).toBeCloseTo(restX(-1, 0), 0);
  });
  it("stays finite across a long stall and a bad clock", () => {
    stepCompanion(base({ now: 0 }));
    const s = stepCompanion(base({ now: 600_000, stride: 1 }));
    expect(Number.isFinite(s.walk.x) && Number.isFinite(s.walk.phase) && Number.isFinite(s.sit)).toBe(true);
    const n = stepCompanion(base({ now: Number.NaN }));
    expect(Number.isFinite(n.walk.x)).toBe(true);
  });
  it("is idempotent within one frame and snaps in reduced motion", () => {
    const a = stepCompanion(base({ now: 100 }));
    const { x } = a.walk;
    stepCompanion(base({ now: 100 }));
    expect(a.walk.x).toBe(x);
    const r = stepCompanion(base({ now: 200, reducedMotion: true, stride: 1 }));
    expect(r.sit).toBe(1);
    expect(r.walk.x - r.walk.ox).toBe(restX(1, 1));
  });
  it("starts in its pose for a person just seen, and forgets old state on return", () => {
    const s = stepCompanion(base({ now: 5_000, stride: 0 }));
    expect(s.sit).toBe(1);
    stepCompanion(base({ now: 5_016, stride: 1 }));
    const back = stepCompanion(base({ now: 60_000, stride: 0 }));
    expect(back.sit).toBe(1);
    expect(companionCount()).toBe(1);
  });
  it("is stateless without a seed", () => {
    const s = stepCompanion(base({ seed: 0, stride: 0 }));
    expect(s.sit).toBe(1);
    expect(companionCount()).toBe(0);
  });
});

describe("naps", () => {
  const run = (from: number, ms: number, over: Partial<Companion>) => {
    let now = from;
    for (let i = 0; i < ms / 16; i++) stepCompanion(base({ ...over, now: (now += 16), t: now }));
    return now;
  };
  it("falls asleep once its owner has sat a while, sooner than when they stand", () => {
    expect(NAP_SEATED_S).toBeLessThan(NAP_STANDING_S);
    const now = run(0, (NAP_SEATED_S + 3) * 1000, { seated: true });
    expect(stepCompanion(base({ now: now + 16, seated: true })).nap).toBeGreaterThan(0.9);
    forgetCompanions();
    const up = run(0, (NAP_SEATED_S + 3) * 1000, {});
    expect(stepCompanion(base({ now: up + 16 })).nap).toBe(0);
  });
  it("wakes and is on its feet soon after its owner walks off; its eyes shut only asleep", () => {
    const asleep = run(0, (NAP_SEATED_S + 4) * 1000, { seated: true });
    const c = base({ now: asleep + 16, t: asleep + 16, seated: true });
    expect(petPose(c, stepCompanion(c)).shut).toBeGreaterThan(0.95);
    const up = run(asleep + 16, 500, { stride: 1 });
    const st = stepCompanion(base({ now: up + 16, stride: 1 }));
    expect(st.nap).toBeLessThan(0.05);
    expect(st.sit).toBeLessThan(0.1);
  });
  it("lies down before it drops off, and sleeps sooner when its owner does", () => {
    // It is met two seconds settled already: this is 2.5 s after it lay down, still short of its nap.
    const now = run(0, (LIE_SEATED_S + 0.5) * 1000, { seated: true });
    const st = stepCompanion(base({ now: now + 16, seated: true }));
    expect(st.lie).toBeGreaterThan(0.9);
    expect(st.nap).toBe(0);
    forgetCompanions();
    const late = run(0, 6_000, { asleep: true });
    expect(stepCompanion(base({ now: late + 16, asleep: true })).nap).toBeGreaterThan(0.9);
  });
  it("gets up and hops at its owner's good news, a beat of its own later, and is done after two", () => {
    expect(joyHop(0, 5)).toBe(0);
    expect(joyHop(3_000, 5)).toBe(0);
    let top = 0;
    for (let age = 0; age < 2_000; age += 16) top = Math.max(top, joyHop(age, 5));
    expect(top).toBeGreaterThan(0.95);
    expect(joyHop(330, 5)).not.toBeCloseTo(joyHop(330, 6), 3);
  });
  it("reduced motion never naps, scratches or stretches", () => {
    for (let t = 1000; t < 80_000; t += 500) {
      const c = base({ now: t, t: 0, seated: true, reducedMotion: true });
      const p = petPose(c, stepCompanion(c));
      expect([p.nap, p.scratch, p.stretch, p.sniff, p.walk]).toEqual([0, 0, 0, 0, 0]);
    }
  });
});

describe("coats", () => {
  it("every species names its four coats, and a dye changes the coat but not the species' accent", () => {
    for (const pet of pets) {
      const names = LOBBY_PET_COATS.map((coat) => coatName(pet, coat));
      expect(new Set(names).size, pet).toBe(LOBBY_PET_COATS.length);
      const plain = coatOf(pet, "natural", null);
      const dyed = coatOf(pet, "natural", "#123456");
      expect(dyed.body).toBe("#123456");
      expect(dyed.accent).toBe(plain.accent);
      expect(coatOf(pet, "natural", null)).toBe(plain);
    }
  });
});

describe("drawing", () => {
  it("draws every companion, walking, sitting, left, right and reduced", () => {
    for (const pet of pets) {
      for (const stride of [0, 1]) {
        for (const side of [-1, 1] as const) {
          for (const reducedMotion of [false, true]) {
            const ctx = fakeContext();
            expect(() => drawCompanion(ctx, base({ pet, stride, side, reducedMotion, seed: 0 }))).not.toThrow();
            expect(() => drawCompanion(ctx, base({ pet, stride, side, reducedMotion, seed: 9 }))).not.toThrow();
          }
        }
      }
    }
  });
  it("keeps the capybara's long snout off the floor in every pose, and only it is seen from the side", () => {
    const rest: PetPose = {
      ...petPose(base({ reducedMotion: true }), stepCompanion(base({ reducedMotion: true }))),
      sit: 0,
      f: 1,
      e: 0,
      head: 0,
      t: 700,
    };
    const poses: Partial<PetPose>[] = [{}, { walk: 1, drag: 1 }, { sit: 1 }, { sit: 1, sniff: 1 }, { nap: 1 }];
    for (const over of [...poses, { stretch: 1, yawn: 1 }, { sit: 1, look: -1 }]) {
      const m = petArt("capybara")!.draw(fakeContext(), { ...rest, ...over }, coatOf("capybara", "natural", null));
      expect(m.side).toBe(true);
      // The chin at the end of the snout, turned with the head.
      expect(m.hy + m.hr * (1.52 * Math.sin(m.rot) + 0.86 * Math.cos(m.rot))).toBeLessThanOrEqual(0.01);
      expect(petArt("cat")!.draw(fakeContext(), rest, coatOf("cat", "natural", null)).side).toBe(false);
    }
  });
  it("draws every species in every coat, wearing everything, named, asleep and at every size", () => {
    for (const pet of pets)
      for (const [i, extra] of LOBBY_PET_EXTRAS.entries())
        for (const seated of [false, true]) {
          forgetCompanions();
          const over = {
            pet,
            extra,
            coat: LOBBY_PET_COATS[i % LOBBY_PET_COATS.length],
            size: (["small", "normal", "big"] as const)[i % 3],
            name: "Mochi",
            tint: i % 4 === 0 ? "#3fb68b" : null,
            seated,
          };
          for (let now = 0; now < 14_000; now += 90) stepCompanion(base({ ...over, now, t: now }));
          expect(() => drawCompanion(fakeContext(), base({ ...over, now: 14_016, t: 14_016 }))).not.toThrow();
        }
  }, 60_000);
  it("is the same picture mirrored where it turns round, so the turn is never a flip", () => {
    const still = base({ reducedMotion: true });
    const rest = petPose(still, stepCompanion(still));
    // The snake's body lies where it lies; only its head turns here.
    const straight = new Float32Array(rest.spine.length);
    for (const pet of pets) {
      const at = (over: Partial<PetPose>) => {
        const m = petArt(pet)!.draw(
          fakeContext(),
          { ...rest, t: 700, spine: straight, ...over },
          coatOf(pet, "natural", null),
        );
        return [m.hx, m.hy, m.nx, m.bx, m.by, m.ex];
      };
      // Facing us, a hair to the right and a hair to the left.
      const [hx, hy, nx, bx, by, ex] = at({ f: 0.001, e: 1, head: Math.PI / 2 }) as [
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      for (const x of [hx, nx, bx, ex]) expect(Math.abs(x), `${pet} ${x}`).toBeLessThan(0.75);
      expect(Number.isFinite(hy + by), pet).toBe(true);
    }
  });
});
