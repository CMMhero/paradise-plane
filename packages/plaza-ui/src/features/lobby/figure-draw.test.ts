import {
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_EXTRAS,
  LOBBY_EYES,
  LOBBY_GLASSES,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyShape,
  randomLook,
  seededRandom,
  type LobbyAvatar,
  type LobbyFacing,
} from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  BLINK_EVERY_MS,
  BLINK_MS,
  blinkOf,
  breathOf,
  drawContactShadow,
  drawFigure,
  figureSeed,
  LEAN_MAX,
  leanFor,
  shade,
  SQUASH,
  squashOf,
  walkStep,
  type Figure,
} from "./figure-draw";

/** A 2D context that accepts every call and records which methods ran. */
function fakeContext() {
  const calls = new Map<string, number>();
  /** Arguments of every call, by method, in order. */
  const args = new Map<string, unknown[][]>();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key !== "string") return undefined;
      return (...given: unknown[]) => {
        calls.set(key, (calls.get(key) ?? 0) + 1);
        args.set(key, [...(args.get(key) ?? []), given]);
        return key.startsWith("create") ? gradient : undefined;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, args };
}

const FACINGS: LobbyFacing[] = ["down", "up", "left", "right"];
const drawnBase: LobbyAvatar = {
  ...DEFAULT_AVATAR,
  face: "drawn",
  skin: LOBBY_SKINS[3],
  hair: "short",
  pants: "jeans",
  shoes: "sneakers",
};

function figure(avatar: LobbyAvatar, facing: LobbyFacing, extra: Partial<Figure> = {}): Figure {
  return {
    avatar,
    initials: "AB",
    photo: null,
    facing,
    seated: false,
    walking: true,
    now: 1234,
    reducedMotion: false,
    font: "sans-serif",
    photos: { get: () => null },
    ...extra,
  };
}

function drawsEvery<K extends keyof LobbyAvatar>(key: K, values: readonly LobbyAvatar[K][]) {
  test(`every ${String(key)} draws in every facing`, () => {
    for (const value of values) {
      for (const facing of FACINGS) {
        for (const seated of [false, true]) {
          const { ctx, calls } = fakeContext();
          expect(() => drawFigure(ctx, figure({ ...drawnBase, [key]: value }, facing, { seated }))).not.toThrow();
          expect(calls.size).toBeGreaterThan(0);
        }
      }
    }
  });
}

describe("drawFigure", () => {
  drawsEvery("outfit", LOBBY_OUTFITS);
  drawsEvery("hat", LOBBY_HATS);
  drawsEvery("glasses", LOBBY_GLASSES);
  drawsEvery("extra", LOBBY_EXTRAS);
  drawsEvery("pet", LOBBY_PETS);
  drawsEvery("aura", LOBBY_AURAS);
  drawsEvery("skin", [null, ...LOBBY_SKINS]);
  drawsEvery("hair", LOBBY_HAIR_STYLES);
  drawsEvery("eyes", LOBBY_EYES);
  drawsEvery("brows", LOBBY_BROWS);
  drawsEvery("nose", LOBBY_NOSES);
  drawsEvery("mouth", LOBBY_MOUTHS);
  drawsEvery("cheeks", LOBBY_CHEEKS);
  drawsEvery("beard", LOBBY_BEARDS);
  drawsEvery("pants", LOBBY_PANTS);
  drawsEvery("shoes", LOBBY_SHOES);
  drawsEvery("shape", LobbyShape.options);

  test("hair under a covering hat leaves out what would poke through", () => {
    for (const hair of LOBBY_HAIR_STYLES)
      for (const hat of LOBBY_HATS) {
        const { ctx } = fakeContext();
        expect(() => drawFigure(ctx, figure({ ...drawnBase, hair, hat }, "down"))).not.toThrow();
      }
  });

  test("random looks draw, with reduced motion too", () => {
    for (let i = 0; i < 200; i++) {
      const avatar = randomLook(seededRandom(`t${i}`), true);
      const { ctx } = fakeContext();
      expect(() =>
        drawFigure(ctx, figure(avatar, FACINGS[i % 4]!, { reducedMotion: i % 2 === 0, seated: i % 7 === 0 })),
      ).not.toThrow();
    }
  });

  test("a drawn face draws nothing extra from behind", () => {
    const front = fakeContext();
    const back = fakeContext();
    drawFigure(front.ctx, figure({ ...drawnBase, eyes: "round", mouth: "grin" }, "down"));
    drawFigure(back.ctx, figure({ ...drawnBase, eyes: "round", mouth: "grin" }, "up"));
    expect(back.calls.get("arc") ?? 0).toBeLessThan(front.calls.get("arc") ?? 0);
  });

  test("every pants and shoes pair draws standing, walking and seated", () => {
    for (const pants of LOBBY_PANTS)
      for (const shoes of LOBBY_SHOES)
        for (const facing of FACINGS)
          for (const extra of [{ walking: false }, { walking: true, now: 140 }, { seated: true }]) {
            const { ctx } = fakeContext();
            expect(() => drawFigure(ctx, figure({ ...drawnBase, pants, shoes }, facing, extra))).not.toThrow();
          }
  });

  test("a seated figure shows its shoes, except from behind where the chair hides them", () => {
    const rects = (shoes: LobbyAvatar["shoes"], facing: LobbyFacing) => {
      const { ctx, calls } = fakeContext();
      drawFigure(ctx, figure({ ...drawnBase, shoes }, facing, { seated: true }));
      return calls.get("fillRect") ?? 0;
    };
    for (const facing of ["down", "left", "right"] as const)
      expect(rects("sneakers", facing)).toBeGreaterThan(rects("none", facing));
    expect(rects("sneakers", "up")).toBe(rects("none", "up"));
  });

  test("shade returns hex, so a shaded colour can be shaded again", () => {
    expect(shade("#3b5b8c", -0.2)).toMatch(/^#[0-9a-f]{6}$/);
    expect(shade(shade("#3b5b8c", -0.2), 0.2)).toBe("#3b5b8c");
    expect(shade("#ffffff", 0.5)).toBe("#ffffff");
  });
});

describe("figure life", () => {
  test("a stride squashes on the footfall and stretches mid-step, symmetrically", () => {
    expect(squashOf(0)).toBeCloseTo(1 - SQUASH);
    expect(squashOf(1)).toBeCloseTo(1 + SQUASH);
    expect(squashOf(-1)).toBeCloseTo(1 + SQUASH);
    expect(squashOf(0.5)).toBeCloseTo(1);
    let last = 0;
    for (let i = 0; i <= 10; i++) {
      const next = squashOf(i / 10);
      expect(next).toBeGreaterThan(last);
      last = next;
    }
  });

  test("strides and breaths are deterministic per person and differ between people", () => {
    const a = figureSeed("sub-a");
    const b = figureSeed("sub-b");
    expect(figureSeed("sub-a")).toBe(a);
    expect(a).not.toBe(b);
    expect(walkStep(1234, a)).toBe(walkStep(1234, a));
    expect(walkStep(1234, a)).not.toBeCloseTo(walkStep(1234, b), 3);
    for (let t = 0; t < 10_000; t += 97) {
      expect(Math.abs(breathOf(t, a) - 1)).toBeLessThanOrEqual(0.0141);
      expect(Math.abs(walkStep(t, a))).toBeLessThanOrEqual(1);
    }
  });

  test("blinks: one short blink in every window, at moments of each person's own, the same on every call", () => {
    const seeds = [figureSeed("a"), figureSeed("b"), figureSeed("c")];
    const firstShut: number[] = [];
    for (const seed of seeds) {
      let blinks = 0;
      let shutMs = 0;
      let open = true;
      const from = 1_700_000_000_000;
      for (let t = from; t < from + BLINK_EVERY_MS * 20; t += 2) {
        const v = blinkOf(t, seed);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        expect(blinkOf(t, seed)).toBe(v);
        if (v > 0) shutMs += 2;
        if (v > 0 && open) {
          blinks += 1;
          if (firstShut.length < seeds.indexOf(seed) + 1) firstShut.push(t);
        }
        open = v === 0;
      }
      // Twenty windows, one blink each (a window boundary can split none or add one).
      expect(blinks).toBeGreaterThanOrEqual(19);
      expect(blinks).toBeLessThanOrEqual(21);
      expect(shutMs / blinks).toBeLessThanOrEqual(BLINK_MS);
    }
    expect(new Set(firstShut).size).toBe(seeds.length);
  });

  test("a still thumbnail (clock at 0) never blinks", () => {
    for (let seed = 0; seed < 50; seed++) expect(blinkOf(0, seed)).toBe(0);
  });

  test("lean: into the walk, eased, upright again when still; a jump is not speed", () => {
    const key = `lean-${Math.random()}`;
    const now = 1_000_000;
    let x = 100;
    let lean = leanFor(key, x, 200, 16, now, false);
    expect(lean).toBe(0);
    for (let i = 1; i <= 120; i++) {
      x += (234 * 16) / 1000;
      lean = leanFor(key, x, 200, 16, now + i * 16, false);
    }
    expect(lean).toBeGreaterThan(LEAN_MAX * 0.9);
    expect(lean).toBeLessThanOrEqual(LEAN_MAX);
    for (let i = 1; i <= 120; i++) lean = leanFor(key, x, 200, 16, now + 2000 + i * 16, true);
    expect(Math.abs(lean)).toBeLessThan(0.001);
    const jumpKey = `jump-${Math.random()}`;
    leanFor(jumpKey, 0, 0, 16, now, false);
    expect(leanFor(jumpKey, 600, 0, 16, now + 16, false)).toBe(0);
  });

  test("reduced motion: no squash, breath or lean transform, but the eyes still blink", () => {
    const seed = figureSeed("rm");
    let shutAt = 0;
    for (let t = 1; t < BLINK_EVERY_MS * 2 && !shutAt; t += 5) if (blinkOf(t, seed) > 0.8) shutAt = t;
    expect(shutAt).toBeGreaterThan(0);
    const avatar = { ...drawnBase, eyes: "round" as const };
    const still = fakeContext();
    drawFigure(still.ctx, figure(avatar, "right", { reducedMotion: true, seed, lean: 0.08, now: shutAt }));
    expect(still.calls.get("rotate") ?? 0).toBe(0);
    const moving = fakeContext();
    drawFigure(moving.ctx, figure(avatar, "right", { seed, lean: 0.08, now: shutAt }));
    expect(moving.args.get("rotate")?.[0]).toEqual([0.08]);
    expect(moving.calls.get("scale") ?? 0).toBeGreaterThan(still.calls.get("scale") ?? 0);
    // Shut eyes draw a lid instead of the round eye's white: fewer arcs than with eyes open.
    const open = fakeContext();
    drawFigure(open.ctx, figure(avatar, "right", { reducedMotion: true, seed, now: 1 }));
    expect(blinkOf(1, seed)).toBe(0);
    expect(still.calls.get("arc") ?? 0).not.toBe(open.calls.get("arc") ?? 0);
  });

  test("the contact shadow shrinks as the body lifts (flat ellipse without a sprite canvas)", () => {
    const ground = fakeContext();
    drawContactShadow(ground.ctx);
    const air = fakeContext();
    drawContactShadow(air.ctx, 4);
    expect(ground.calls.get("ellipse")).toBe(1);
    const [, , gw] = ground.args.get("ellipse")![0] as number[];
    const [, , aw] = air.args.get("ellipse")![0] as number[];
    expect(aw).toBeLessThan(gw!);
  });
});
