import { describe, expect, test } from "vite-plus/test";
import { flashLevel, flickerAlpha, glintAt, glitchOffset, keyframes, mixHex, waveLift } from "./name-style-canvas";

describe("name style clocks", () => {
  test("the flicker settles to full and holds", () => {
    expect(flickerAlpha(100)).toBeLessThanOrEqual(1);
    for (const at of [1200, 4000, 7999]) expect(flickerAlpha(at)).toBe(1);
    expect(Math.min(...Array.from({ length: 100 }, (_, i) => flickerAlpha(i * 10)))).toBeLessThan(0.5);
  });

  test("glitch and flash are zero outside their bursts", () => {
    expect(glitchOffset(0)).toBe(0);
    expect(glitchOffset(2600 * 0.9)).not.toBe(0);
    expect(flashLevel(100)).toBe(0);
    expect(flashLevel(5000 * 0.93)).toBe(1);
  });

  test("a glint waits, then crosses once from 0 to 1", () => {
    expect(glintAt(1000, 5000)).toBeNull();
    expect(glintAt(2750, 5000)).toBe(0);
    expect(glintAt(4999, 5000)).toBeGreaterThan(0.99);
  });

  test("the wave lifts a letter and brings it home; later letters lag", () => {
    expect(waveLift(0, 0)).toBe(0);
    expect(waveLift(640, 0)).toBeCloseTo(-0.22);
    expect(waveLift(640, 1)).not.toBeCloseTo(-0.22);
    expect(waveLift(1600, 0)).toBeCloseTo(0);
  });

  test("keyframes ease between keys and mixHex blends", () => {
    expect(
      keyframes(0.5, [
        [0, 0],
        [1, 1],
      ]),
    ).toBeCloseTo(0.5);
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("rgb(128,128,128)");
  });
});
