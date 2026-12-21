import { LOBBY_AURAS, LOBBY_PETS } from "@plaza/contracts";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  blinkAmount,
  companionCount,
  drawAuraBack,
  drawAuraFront,
  drawCompanion,
  forgetCompanions,
  lifeEnvelope,
  lifePhase,
  orbit,
  restX,
  stepCompanion,
  twitch,
  type Companion,
} from "./figure-companion";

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
const auras = LOBBY_AURAS.filter((a) => a !== "none");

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

beforeEach(() => forgetCompanions());

describe("curves", () => {
  it("envelope is soft at both ends and full in the middle", () => {
    expect(lifeEnvelope(0)).toBe(0);
    expect(lifeEnvelope(1)).toBe(0);
    expect(lifeEnvelope(0.5)).toBe(1);
  });
  it("a particle is visible at t = 0 (reduced motion)", () => {
    for (let i = 0; i < 4; i++) expect(lifeEnvelope(lifePhase(0, 2000, i, 4))).toBeGreaterThan(0.3);
  });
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
  it("orbit puts half the circle in front", () => {
    expect(orbit(Math.PI / 2, 10, 5).front).toBe(true);
    expect(orbit(-Math.PI / 2, 10, 5).front).toBe(false);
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
    const x0 = stepCompanion(base({ now: (now += 16), side: 1 })).pos.x;
    const x1 = stepCompanion(base({ now: (now += 16), side: -1 })).pos.x;
    expect(Math.abs(x1 - x0)).toBeLessThan(4);
    for (let i = 0; i < 100; i++) stepCompanion(base({ now: (now += 16), side: -1 }));
    expect(stepCompanion(base({ now: (now += 16), side: -1 })).pos.x).toBeCloseTo(restX(-1, 0), 0);
  });
  it("stays finite across a long stall and a bad clock", () => {
    stepCompanion(base({ now: 0 }));
    const s = stepCompanion(base({ now: 600_000, stride: 1 }));
    expect(Number.isFinite(s.pos.x) && Number.isFinite(s.phase) && Number.isFinite(s.sit)).toBe(true);
    const n = stepCompanion(base({ now: Number.NaN }));
    expect(Number.isFinite(n.pos.x)).toBe(true);
  });
  it("is idempotent within one frame and snaps in reduced motion", () => {
    const a = stepCompanion(base({ now: 100 }));
    const x = a.pos.x;
    stepCompanion(base({ now: 100 }));
    expect(a.pos.x).toBe(x);
    const r = stepCompanion(base({ now: 200, reducedMotion: true, stride: 1 }));
    expect(r.sit).toBe(1);
    expect(r.pos.x).toBe(restX(1, 1));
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
  it("draws every aura, both passes, at any time", () => {
    for (const aura of auras) {
      for (const t of [0, 1234, 9e9]) {
        const ctx = fakeContext();
        expect(() => drawAuraBack(ctx, aura, "#a78bfa", t, 5)).not.toThrow();
        expect(() => drawAuraFront(ctx, aura, "not-a-colour", t, 5)).not.toThrow();
      }
    }
  });
});
