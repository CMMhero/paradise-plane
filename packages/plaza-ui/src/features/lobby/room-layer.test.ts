import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { LAYER_CAPS, layerScale, RoomLayer, sameScale, SETTLE_MS } from "./room-layer";

const NOON = Date.UTC(2026, 11, 21, 5, 0);

/** A layer whose painter only counts, with the scale and time it was asked for. */
function counting(roomId: Parameters<typeof roomById>[0]) {
  const painted: { scale: number; at: number }[] = [];
  const layer = new RoomLayer(roomById(roomId), {
    paint: (scale, at) => {
      painted.push({ scale, at });
      return { width: 1, height: 1 } as unknown as CanvasImageSource;
    },
  });
  return { layer, painted };
}

describe("layerScale", () => {
  test("is the display scale itself when it fits", () => {
    expect(layerScale({ width: 1000, height: 600 }, 1.37)).toBe(1.37);
  });
  test("is capped by side and by area", () => {
    expect(layerScale({ width: 1920, height: 576 }, 3)).toBeCloseTo(LAYER_CAPS.maxSide / 1920);
    const s = layerScale({ width: 1600, height: 1024 }, 3);
    expect(1600 * s * 1024 * s).toBeLessThanOrEqual(LAYER_CAPS.maxPixels + 1);
  });
});

describe("RoomLayer", () => {
  test("paints once, then copies the same image every frame at a steady zoom", () => {
    const { layer, painted } = counting("lounge");
    const first = layer.frame(1.5, NOON);
    for (let i = 1; i < 120; i++) expect(layer.frame(1.5, NOON + i * 16).image).toBe(first.image);
    expect(painted).toHaveLength(1);
    expect(first.scale).toBe(1.5);
  });

  test("a zoom repaints only after it settles, at the settled scale", () => {
    const { layer, painted } = counting("lounge");
    layer.frame(1, NOON);
    // A pinch: a new scale every frame for half a second.
    let t = NOON;
    for (let i = 0; i < 30; i++) {
      t += 16;
      expect(layer.frame(1 + i * 0.03, t).scale).toBe(1);
    }
    expect(painted).toHaveLength(1);
    const settled = 1 + 29 * 0.03;
    layer.frame(settled, t + SETTLE_MS - 1);
    expect(painted).toHaveLength(1);
    const after = layer.frame(settled, t + SETTLE_MS + 16);
    expect(painted).toHaveLength(2);
    expect(sameScale(after.scale, settled)).toBe(true);
  });

  test("going back to the painted scale cancels a pending repaint", () => {
    const { layer, painted } = counting("lounge");
    layer.frame(2, NOON);
    layer.frame(2.2, NOON + 16);
    layer.frame(2, NOON + 32);
    layer.frame(2, NOON + 32 + SETTLE_MS * 2);
    expect(painted).toHaveLength(1);
  });

  test("a room with windows repaints when the office sun moves on (ten minutes), not before", () => {
    const { layer, painted } = counting("lounge");
    layer.frame(1, NOON);
    layer.frame(1, NOON + 9 * 60_000);
    expect(painted).toHaveLength(1);
    layer.frame(1, NOON + 10 * 60_000);
    expect(painted).toHaveLength(2);
  });

  test("a windowless room keeps steady light all day", () => {
    const { layer, painted } = counting("library");
    for (let h = 0; h < 24; h++) layer.frame(1, NOON + h * 3_600_000);
    expect(painted).toHaveLength(1);
  });

  test("a zoom past the cap paints at the cap and stops repainting", () => {
    const { layer, painted } = counting("hallway");
    const a = layer.frame(6, NOON);
    layer.frame(7, NOON + 16);
    layer.frame(7, NOON + 16 + SETTLE_MS * 2);
    expect(painted).toHaveLength(1);
    expect(a.scale).toBeLessThan(6);
  });
});
