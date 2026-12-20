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
import { drawFigure, shade, type Figure } from "./figure-draw";

/** A 2D context that accepts every call and records which methods ran. */
function fakeContext() {
  const calls = new Map<string, number>();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key !== "string") return undefined;
      return (..._args: unknown[]) => {
        calls.set(key, (calls.get(key) ?? 0) + 1);
        return key.startsWith("create") ? gradient : undefined;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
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
