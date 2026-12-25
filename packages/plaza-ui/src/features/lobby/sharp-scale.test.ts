import { afterEach, expect, test, vi } from "vite-plus/test";
import { ZOOM_MAX } from "./camera";
import { FULL_DPR } from "./frame-pace";
import { MAX_SCALE } from "./lobby-state";
import {
  IDLE_FRAMES,
  SHARPEST,
  sharpClear,
  sharpFrame,
  sharpHeld,
  sharpPart,
  sharpScale,
  sharpStep,
} from "./sharp-scale";

test("the sharpest step covers the closest zoom on the densest screen the room is drawn for", () => {
  expect(SHARPEST).toBeGreaterThanOrEqual(MAX_SCALE * ZOOM_MAX * FULL_DPR);
});
test("a step is never under what is shown, nor far over it", () => {
  for (let px = 1; px <= SHARPEST; px += 0.13) {
    expect(sharpStep(px)).toBeGreaterThanOrEqual(px - 1e-6);
    expect(sharpStep(px)).toBeLessThanOrEqual(px * 1.5);
  }
  expect(sharpStep(0)).toBe(0);
});
test("a big picture is held to its pixels", () => {
  const s = sharpScale(24, 400, 160, 1_400_000);
  expect(400 * s * 160 * s).toBeLessThanOrEqual(1_400_000);
  expect(sharpScale(24, 20, 20, 1_400_000)).toBe(24);
});

/** Draws a picture in view at 10 pixels a unit, on canvases that only keep their size. */
function drawPart() {
  const g = { setTransform: vi.fn() };
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
  const ctx = {
    canvas: { width: 800, height: 600 },
    getTransform: () => ({ a: 10, b: 0, c: 0, d: 10, e: 0, f: 0 }),
    drawImage: vi.fn(),
    imageSmoothingEnabled: false,
  };
  const paint = vi.fn();
  sharpPart(ctx as unknown as CanvasRenderingContext2D, "tank", { x: 0, y: 0, w: 30, h: 20 }, paint);
  return { paint, ctx };
}
afterEach(() => {
  sharpClear();
  vi.unstubAllGlobals();
});
test("tiles in use are kept, and freed once nobody looks at them", () => {
  sharpFrame();
  expect(drawPart().paint).toHaveBeenCalledOnce();
  expect(sharpHeld()).toBeGreaterThan(0);
  for (let n = 0; n < IDLE_FRAMES; n++) sharpFrame();
  const again = drawPart();
  expect(again.paint).not.toHaveBeenCalled();
  expect(again.ctx.drawImage).toHaveBeenCalledOnce();
  for (let n = 0; n <= IDLE_FRAMES; n++) sharpFrame();
  expect(sharpHeld()).toBe(0);
});
test("leaving the room frees them at once", () => {
  sharpFrame();
  drawPart();
  sharpClear();
  expect(sharpHeld()).toBe(0);
});
