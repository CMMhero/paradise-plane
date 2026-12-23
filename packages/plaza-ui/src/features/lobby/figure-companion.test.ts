import { LOBBY_AURAS } from "@plaza/contracts";
import { describe, expect, it } from "vite-plus/test";
import { drawAuraBack, drawAuraFront, lifeEnvelope, lifePhase, orbit } from "./figure-companion";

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

const auras = LOBBY_AURAS.filter((a) => a !== "none");

describe("curves", () => {
  it("envelope is soft at both ends and full in the middle", () => {
    expect(lifeEnvelope(0)).toBe(0);
    expect(lifeEnvelope(1)).toBe(0);
    expect(lifeEnvelope(0.5)).toBe(1);
  });
  it("a particle is visible at t = 0 (reduced motion)", () => {
    for (let i = 0; i < 4; i++) expect(lifeEnvelope(lifePhase(0, 2000, i, 4))).toBeGreaterThan(0.3);
  });
  it("orbit puts half the circle in front", () => {
    expect(orbit(Math.PI / 2, 10, 5).front).toBe(true);
    expect(orbit(-Math.PI / 2, 10, 5).front).toBe(false);
  });
});

describe("drawing", () => {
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
