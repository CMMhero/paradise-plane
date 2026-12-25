import {
  AVATAR_RADIUS,
  DEFAULT_AVATAR,
  LOBBY_AURAS,
  LOBBY_BEARDS,
  LOBBY_BROWS,
  LOBBY_CHEEKS,
  LOBBY_EARS,
  LOBBY_EXTRAS,
  LOBBY_EYE_COLORS,
  LOBBY_EYES,
  LOBBY_FACE_MASKS,
  LOBBY_GLASSES,
  LOBBY_HAIR_COLORS,
  LOBBY_HAIR_STYLES,
  LOBBY_HATS,
  LOBBY_MOUTHS,
  LOBBY_NOSES,
  LOBBY_OUTFITS,
  LOBBY_PANTS,
  LOBBY_PETS,
  LOBBY_SHOES,
  LOBBY_SKINS,
  LobbyAvatar,
  LobbyShape,
  randomLook,
  seededRandom,
  type LobbyFacing,
} from "@plaza/contracts";
import { describe, expect, test, vi } from "vite-plus/test";
import { HAIR, profileOf } from "./figure-head";
import { LookCache, MAX_LOOKS, spriteScale } from "./figure-kit";
import {
  ARM_W,
  BLINK_EVERY_MS,
  BLINK_MS,
  blinkOf,
  breathOf,
  drawContactShadow,
  drawFigure,
  emoteMood,
  FEET_Y,
  figureSeed,
  HAND_R,
  HEAD_R,
  headY,
  LEAN_MAX,
  LEG_W,
  lookKey,
  modelOf,
  PART_HEAD,
  PART_HEAD_LOOSE,
  PART_HEAD_TOP,
  PART_MASK,
  PART_TORSO,
  spriteSlot,
  TORSO_W,
  leanFor,
  shade,
  SQUASH,
  squashOf,
  walkStep,
  type Figure,
} from "./figure-draw";

// Thousands of figures are painted here: slow on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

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
  drawsEvery("face_mask", LOBBY_FACE_MASKS);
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
  drawsEvery("ears", LOBBY_EARS);
  drawsEvery("eye_color", [null, ...LOBBY_EYE_COLORS, "#123abc"]);
  drawsEvery("hair_color", [...LOBBY_HAIR_COLORS, "#ff00aa"]);

  test("an older saved look (no eye color or ears keys) still parses and draws", () => {
    const { eye_color: _e, ears: _r, ...old } = { ...drawnBase, hair: "long" as const };
    const look = LobbyAvatar.parse(old);
    expect(look.eye_color).toBeNull();
    expect(look.ears).toBe("round");
    for (const facing of FACINGS) {
      const { ctx } = fakeContext();
      expect(() => drawFigure(ctx, figure(look, facing))).not.toThrow();
    }
  });

  test("head coverings hide the hair and ears they cover", () => {
    const covered = fakeContext();
    const open = fakeContext();
    drawFigure(covered.ctx, figure({ ...drawnBase, hair: "afro", hat: "hijab" }, "down"));
    drawFigure(open.ctx, figure({ ...drawnBase, hair: "afro", hat: "kopiah" }, "down"));
    expect(covered.calls.get("arc") ?? 0).toBeLessThan(open.calls.get("arc") ?? 0);
  });

  test("hairlines: every style has whole points, and the side-on line runs round to the nape", () => {
    for (const [name, style] of Object.entries(HAIR)) {
      expect(style.line.length % 2, name).toBe(0);
      expect(style.line.length, name).toBeGreaterThanOrEqual(6);
      const side = profileOf(style);
      expect(side.length % 2, name).toBe(0);
      // Starts toward the face (positive x), ends at the back of the head at the nape.
      expect(side[0]!, name).toBeGreaterThan(0);
      expect(side[side.length - 2]!, name).toBeLessThan(-0.9);
      expect(side[side.length - 1]!, name).toBeCloseTo(style.nape + 0.05);
    }
  });

  test("hair under a covering hat leaves out what would poke through", () => {
    for (const hair of LOBBY_HAIR_STYLES)
      for (const hat of LOBBY_HATS) {
        const { ctx } = fakeContext();
        expect(() => drawFigure(ctx, figure({ ...drawnBase, hair, hat }, "down"))).not.toThrow();
      }
  });

  test("random looks draw, with reduced motion too", () => {
    for (let i = 0; i < 200; i++) {
      const avatar = randomLook(seededRandom(`t${i}`));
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
  }, 30_000);

  test("a seated figure shows its shoes, except from behind where the chair hides them", () => {
    const ellipses = (shoes: LobbyAvatar["shoes"], facing: LobbyFacing) => {
      const { ctx, calls } = fakeContext();
      drawFigure(ctx, figure({ ...drawnBase, shoes }, facing, { seated: true }));
      return calls.get("ellipse") ?? 0;
    };
    for (const facing of ["down", "left", "right"] as const)
      expect(ellipses("sneakers", facing)).toBeGreaterThan(ellipses("none", facing));
    expect(ellipses("sneakers", "up")).toBe(ellipses("none", "up"));
  });

  test("shade returns hex, so a shaded color can be shaded again", () => {
    expect(shade("#3b5b8c", -0.2)).toMatch(/^#[0-9a-f]{6}$/);
    // Dark cloth gets a deeper shade of its own colour, never black.
    for (const hex of ["#22426f", "#c81e2c", "#1f2937", "#7c2d12"]) {
      const of = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
      const [from, to] = [of(hex), of(shade(hex, -0.35))];
      for (const i of [0, 1, 2]) expect(to[i]! / from[i]!, hex).toBeCloseTo(to[0]! / from[0]!, 1);
      expect(Math.max(...to)).toBeGreaterThan(Math.max(...from) * 0.45);
      expect(Math.max(...to)).toBeLessThan(Math.max(...from) * 0.75);
    }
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
    // Shut eyes draw a lid arc instead of the round eye's almond shape (bezier curves).
    const open = fakeContext();
    drawFigure(open.ctx, figure(avatar, "right", { reducedMotion: true, seed, now: 1 }));
    expect(blinkOf(1, seed)).toBe(0);
    expect(still.calls.get("bezierCurveTo") ?? 0).toBeLessThan(open.calls.get("bezierCurveTo") ?? 0);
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

describe("character model", () => {
  test("prototype proportions: a big round head over a compact torso, short limbs, feet on the ground", () => {
    expect(HEAD_R * 2).toBeGreaterThan(TORSO_W);
    expect(TORSO_W).toBeGreaterThan(HEAD_R * 1.4);
    expect(LEG_W).toBeLessThan(TORSO_W / 3);
    expect(ARM_W).toBeLessThan(LEG_W);
    expect(HAND_R * 2).toBeGreaterThan(ARM_W);
    // The head's bottom hides the top of the torso (no neck), standing and seated.
    expect(headY(false, 0) + HEAD_R).toBeGreaterThan(-TORSO_W);
    expect(FEET_Y).toBeGreaterThan(0);
    expect(FEET_Y - (headY(false, 0) - HEAD_R)).toBeLessThan(AVATAR_RADIUS * 2.7);
  });

  test("the model maps the wardrobe: sleeves per outfit, pants and shoe colors, a dress shows legs", () => {
    const tank = modelOf({ ...drawnBase, outfit: "tank" });
    expect(tank.sleeve).toBeNull();
    expect(modelOf({ ...drawnBase, outfit: "hoodie" }).cover).toBeGreaterThan(modelOf(drawnBase).cover);
    expect(modelOf({ ...drawnBase, pants: "jeans", pants_color: "#c81e2c" }).leg[0].base).toBe("#c81e2c");
    expect(modelOf({ ...drawnBase, shoes: "boots" }).shoe[0].base).toBe("#5b3a24");
    const dress = modelOf({ ...drawnBase, outfit: "dress", pants: "jeans" });
    expect(dress.pants).toBe("none");
    expect(dress.leg[0].base).toBe(drawnBase.skin);
    // Side on, the far limb is a shade darker.
    expect(tank.leg[1].base).not.toBe(tank.leg[0].base);
  });

  test("every facing draws its own view", () => {
    const counts = FACINGS.map((facing) => {
      const { ctx, calls } = fakeContext();
      drawFigure(ctx, figure({ ...drawnBase, eyes: "round" }, facing, { walking: true, now: 140 }));
      return [...calls.values()].reduce((a, b) => a + b, 0);
    });
    // From behind there is no face; side on there is one eye's worth less spread.
    expect(counts[1]).toBeLessThan(counts[0]!);
    expect(new Set(counts).size).toBeGreaterThan(1);
  });

  test("sprite slots: one per part, facing, pose, eyes and mood; body parts ignore eyes and mood", () => {
    const slots = new Set<number>();
    for (const part of [PART_TORSO, PART_HEAD])
      for (const facing of FACINGS)
        for (const seated of [false, true])
          for (const shut of [false, true])
            for (const mood of [null, "happy", "sleep"] as const)
              slots.add(spriteSlot(part, facing, seated, shut, mood));
    // Head: 4 facings x 2 eyes x 3 moods; each body part: 4 facings x 2 poses.
    expect(slots.size).toBe(4 * 2 * 3 + 4 * 2);
    expect(spriteSlot(PART_TORSO, "down", false, true, "happy")).toBe(
      spriteSlot(PART_TORSO, "down", false, false, null),
    );
    expect(spriteSlot(PART_HEAD, "down", true, false, null)).toBe(spriteSlot(PART_HEAD, "down", false, false, null));
  });

  test("a masked head's layers have slots of their own; only the ones with a face care about eyes and mood", () => {
    const parts = [PART_TORSO, PART_HEAD, PART_HEAD_LOOSE, PART_MASK, PART_HEAD_TOP];
    const slots = parts.flatMap((part) => FACINGS.map((facing) => spriteSlot(part, facing, false, false, null)));
    expect(new Set(slots).size).toBe(parts.length * FACINGS.length);
    const shut = (part: number) => spriteSlot(part, "down", false, true, "happy");
    for (const part of [PART_MASK, PART_HEAD_TOP])
      expect(shut(part)).toBe(spriteSlot(part, "down", false, false, null));
    expect(shut(PART_HEAD_LOOSE)).not.toBe(spriteSlot(PART_HEAD_LOOSE, "down", false, false, null));
  });

  test("a mask draws while talking and at every step down to the chin, with everything worn over it", () => {
    for (const face_mask of ["surgical", "duckbill", "leather", "holo"] as const)
      for (const facing of FACINGS)
        for (const maskDown of [0, 0.5, 1]) {
          const look = { ...drawnBase, face_mask, glasses: "round", hat: "hijab", beard: "long-beard" } as LobbyAvatar;
          const { ctx } = fakeContext();
          expect(() => drawFigure(ctx, figure(look, facing, { maskDown, talk: 1 }))).not.toThrow();
        }
  });

  test("look keys: the same look shares a key, any part changes it; memoised per object", () => {
    const base = { avatar: drawnBase, photo: null, font: "x" };
    expect(lookKey(base)).toBe(lookKey({ ...base, avatar: { ...drawnBase } }));
    expect(lookKey(base)).toBe(lookKey(base));
    expect(lookKey(base)).not.toBe(lookKey({ ...base, avatar: { ...drawnBase, hat: "cap" } }));
    expect(lookKey(base)).not.toBe(lookKey({ ...base, photo: "/p.png" }));
  });

  test("the look cache repaints on a new scale or photo and drops the least recently drawn look", () => {
    const cache = new LookCache<number>();
    const a = cache.get("a", 2, null);
    a.sprites.set(1, null);
    expect(cache.get("a", 2, null).sprites.size).toBe(1);
    expect(cache.get("a", 3, null).sprites.size).toBe(0);
    a.sprites.set(1, null);
    // A turn or a jump that takes the scale just over a step and back repaints nothing.
    expect(cache.get("a", 2.5, null).sprites.size).toBe(1);
    expect(cache.get("a", 3, null).sprites.size).toBe(1);
    expect(cache.get("a", 3, {}).sprites.size).toBe(0);
    for (let i = 0; i < MAX_LOOKS + 5; i++) {
      cache.get(`l${i}`, 3, null);
      cache.get("a", 3, a.photo);
    }
    expect(cache.size).toBe(MAX_LOOKS);
    expect(cache.get("a", 3, a.photo)).toBe(a);
  });

  test("sprite scale: steps rounded up, clamped, none without a readable transform", () => {
    expect(spriteScale(0)).toBe(0);
    expect(spriteScale(2.8)).toBe(3);
    expect(spriteScale(1.56)).toBe(2);
    expect(spriteScale(0.4)).toBe(1);
    // Past 6 in wider steps, never under what is shown, up to 600% on a dense screen.
    expect(spriteScale(6.2)).toBe(8);
    expect(spriteScale(13)).toBe(16);
    expect(spriteScale(24)).toBe(24);
    expect(spriteScale(40)).toBe(24);
  });

  test("with a canvas the still parts paint once into sprites and later frames only compose them", () => {
    const painted: number[] = [];
    class FakeOffscreen {
      constructor(width: number, height: number) {
        painted.push(width * height);
      }
      getContext() {
        return fakeContext().ctx;
      }
    }
    const had = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreen;
    try {
      const avatar = {
        ...drawnBase,
        hat: "wizard" as const,
        extra: "backpack" as const,
        hair_color: "#7a4fa3" as const,
      };
      const frame = (now: number) => {
        const { ctx, calls } = fakeContext();
        (ctx as unknown as { getTransform: () => { a: number; b: number } }).getTransform = () => ({ a: 3, b: 0 });
        drawFigure(ctx, figure(avatar, "down", { walking: true, now, seed: 5 }));
        return calls;
      };
      const first = frame(1000);
      // Two canvases a sprite: it is painted at double size once and scaled down into the one that is kept.
      const canvases = painted.length;
      const made = canvases / 2;
      expect(made).toBeGreaterThanOrEqual(3);
      // Seen from the front a pair of shoes is one sprite, drawn twice.
      expect(first.get("drawImage")).toBe(made + 1);
      const second = frame(1040);
      expect(painted.length).toBe(canvases);
      expect(second.get("drawImage")).toBe(made + 1);
      // The live limbs are still drawn every frame; the head's arcs and gradients are not.
      expect(second.get("stroke") ?? 0).toBeGreaterThan(0);
      expect(second.get("createRadialGradient") ?? 0).toBe(0);
    } finally {
      (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = had;
    }
  });

  test("breathing and turning at a scale on a step paint no sprite again", () => {
    let painted = 0;
    class FakeOffscreen {
      constructor() {
        painted += 1;
      }
      getContext() {
        return fakeContext().ctx;
      }
    }
    const had = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreen;
    try {
      const avatar = { ...drawnBase, hat: "beanie" as const, hair_color: "#5a3f63" as const };
      const frame = (now: number) => {
        const { ctx } = fakeContext();
        // A context that keeps its scale, as a real one does: exactly 2 before the body moves.
        let a = 2;
        const kept: number[] = [];
        Object.assign(ctx, {
          save: () => void kept.push(a),
          restore: () => void (a = kept.pop() ?? a),
          scale: (x: number) => void (a *= x),
          getTransform: () => ({ a, b: 0 }),
        });
        drawFigure(ctx, figure(avatar, "down", { now, seed: 5 }));
      };
      frame(1000);
      const first = painted;
      expect(first).toBeGreaterThan(0);
      for (let now = 1100; now < 1000 + 4000; now += 100) frame(now);
      // Two more: the eyes shut once in a while (one sprite, painted double).
      expect(painted - first).toBeLessThanOrEqual(2);
    } finally {
      (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = had;
    }
  });

  test("emotes put a mood on a drawn face; a mood draws without throwing in every facing", () => {
    expect(emoteMood("laugh")).toBe("laugh");
    expect(emoteMood("cry")).toBe("sad");
    expect(emoteMood("coffee")).toBeNull();
    expect(emoteMood(null)).toBeNull();
    for (const mood of ["happy", "laugh", "surprised", "sad", "angry", "sleep"] as const)
      for (const facing of FACINGS) {
        const { ctx } = fakeContext();
        expect(() => drawFigure(ctx, figure(drawnBase, facing, { mood }))).not.toThrow();
      }
  });
});
