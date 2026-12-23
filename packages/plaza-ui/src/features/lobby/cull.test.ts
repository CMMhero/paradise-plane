import { AVATAR_RADIUS } from "@plaza/contracts";
import { describe, expect, it } from "vite-plus/test";
import { boxInView, figureInView, labelInView, viewBox } from "./cull";

const v = viewBox({ scale: 2, x: 100, y: 50 }, { width: 400, height: 600 });

describe("culling", () => {
  it("reads the visible box off the camera", () => {
    expect(v).toEqual({ x0: 100, y0: 50, x1: 300, y1: 350 });
  });
  it("keeps anyone whose figure can still reach the screen", () => {
    expect(figureInView(v, { x: 200, y: 200 })).toBe(true);
    // Feet below the bottom edge, head and hat still showing.
    expect(figureInView(v, { x: 200, y: 350 + AVATAR_RADIUS * 4 })).toBe(true);
    expect(figureInView(v, { x: 100 - AVATAR_RADIUS * 2, y: 200 })).toBe(true);
    expect(figureInView(v, { x: 800, y: 200 })).toBe(false);
    expect(figureInView(v, { x: 200, y: -200 })).toBe(false);
  });
  it("gives labels more room the further out the zoom is", () => {
    const at = { x: 300 + AVATAR_RADIUS * 3 + 100, y: 200 };
    expect(labelInView(v, at, 2)).toBe(false);
    expect(labelInView(v, at, 0.6)).toBe(true);
  });
  it("skips boxes past the margin", () => {
    const box = { x: 320, y: 100, w: 50, h: 50 };
    expect(boxInView(v, box)).toBe(false);
    expect(boxInView(v, box, 20)).toBe(true);
  });
});
