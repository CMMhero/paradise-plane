import { DEFAULT_AVATAR, LOBBY_FACE_MASKS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  emoteMaskDown,
  jawOf,
  maskInSlot,
  maskMove,
  maskOf,
  maskTakesColour,
  talkOf,
  type MaskMove,
} from "./figure-masks";

const out = (): MaskMove => ({ dy: 0, sx: 1, sy: 1 });

describe("which mask", () => {
  test("the slot wins; the old extra stands in as the plain surgical one", () => {
    expect(maskOf(DEFAULT_AVATAR)).toBeNull();
    expect(maskOf({ ...DEFAULT_AVATAR, extra: "mask" })).toEqual({ id: "surgical", colour: null });
    expect(
      maskOf({ ...DEFAULT_AVATAR, extra: "mask", face_mask: "denim", face_mask_color: "#123456" as const }),
    ).toEqual({ id: "denim", colour: "#123456" });
  });

  test("editing moves the old extra to the slot, once, and leaves every other look alone", () => {
    const old = { ...DEFAULT_AVATAR, extra: "mask" as const };
    expect(maskInSlot(old)).toEqual({ ...DEFAULT_AVATAR, face_mask: "surgical" });
    expect(maskInSlot({ ...old, face_mask: "cat" })).toEqual({ ...DEFAULT_AVATAR, face_mask: "cat" });
    const scarf = { ...DEFAULT_AVATAR, extra: "scarf" as const };
    expect(maskInSlot(scarf)).toBe(scarf);
  });

  test("all but none, the foil and the company's take a colour", () => {
    expect(LOBBY_FACE_MASKS.filter((id) => !maskTakesColour(id))).toEqual(["none", "paradise", "holo"]);
  });
});

describe("how it moves", () => {
  test("the jaw stays within 0..1, still without talk or with reduced motion", () => {
    for (let t = 1; t < 5000; t += 37)
      for (const mood of [null, "laugh", "surprised", "sleep"]) {
        const jaw = jawOf(1, mood, t, 3);
        expect(jaw).toBeGreaterThanOrEqual(0);
        expect(jaw).toBeLessThanOrEqual(1);
      }
    expect(jawOf(0, null, 999, 3)).toBe(0);
    expect(jawOf(1, "laugh", 0, 3)).toBe(0);
  });

  test("talking stretches it a little; pulled down it clears the mouth and never jumps on the way", () => {
    const rest = maskMove(0, 0, 0, 3, out());
    expect(rest).toEqual({ dy: 0, sx: 1, sy: 1 });
    expect(maskMove(1, 0, 0, 3, out()).sy).toBeLessThan(1.12);
    let last = 0;
    for (let d = 0; d <= 1.0001; d += 0.02) {
      const { dy } = maskMove(1, d, 500, 3, out());
      expect(Math.abs(dy - last)).toBeLessThan(0.03);
      last = dy;
    }
    // The bridge sits below the mouth line (0.5 radii), the hem not far past the chin.
    expect(0.1 + last).toBeGreaterThan(0.62);
  });

  test("a coffee pulls it down and puts it back before the emote ends; a wave does not", () => {
    expect(emoteMaskDown("coffee", 0, 2500)).toBe(0);
    expect(emoteMaskDown("coffee", 1200, 2500)).toBe(1);
    expect(emoteMaskDown("lunch", 2500, 2500)).toBe(0);
    expect(emoteMaskDown("wave", 1200, 2500)).toBe(0);
    expect(emoteMaskDown(null, 1200, 2500)).toBe(0);
  });

  test("talk lasts about as long as the words and fades in and out", () => {
    expect(talkOf(null, 10)).toBe(0);
    expect(talkOf("Hello there", 0)).toBe(0);
    expect(talkOf("Hello there", 400)).toBe(1);
    expect(talkOf("Hello there", 2000)).toBe(0);
    expect(talkOf("x".repeat(500), 3300)).toBe(0);
  });
});
