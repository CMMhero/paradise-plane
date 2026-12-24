import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { resetCanvases } from "./canvas-reset";
import { CEILING_MS, LAYER_CAPS, layerScale, retryDelay, RoomLayer, sameScale, SETTLE_MS } from "./room-layer";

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

  test("outdoors it repaints when the office sun moves on (ten minutes), not before", () => {
    const { layer, painted } = counting("garden");
    layer.frame(1, NOON);
    layer.frame(1, NOON + 9 * 60_000);
    expect(painted).toHaveLength(1);
    layer.frame(1, NOON + 10 * 60_000);
    expect(painted).toHaveLength(2);
  });

  test("a room with windows repaints only when the lamps come on at dusk", () => {
    const { layer, painted } = counting("rest");
    for (let m = 0; m < 5 * 60; m += 10) layer.frame(1, NOON + m * 60_000);
    expect(painted).toHaveLength(1);
    layer.frame(1, NOON + 7 * 3_600_000);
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

/** A canvas-like image: `lost` makes its context report a loss, `dead` gives it no context at all. */
function fakeCanvas(state: { lost?: boolean; dead?: boolean } = {}) {
  return {
    width: 10,
    height: 10,
    getContext: () => (state.dead ? null : { isContextLost: () => state.lost === true }),
  } as unknown as CanvasImageSource;
}

/** A layer whose painter follows a script: "throw", "dead" (no context) or a good canvas. */
function scripted(roomId: Parameters<typeof roomById>[0], script: ("ok" | "throw" | "dead")[]) {
  const painted: { scale: number; image: CanvasImageSource | null }[] = [];
  const layer = new RoomLayer(roomById(roomId), {
    paint: (scale) => {
      const step = script.shift() ?? "ok";
      if (step === "throw") {
        painted.push({ scale, image: null });
        throw new Error("paint failed");
      }
      const image = fakeCanvas({ dead: step === "dead" });
      painted.push({ scale, image });
      return image;
    },
  });
  return { layer, painted };
}

describe("RoomLayer heals itself", () => {
  test("a paint that throws never throws out of frame, and is tried again after a short wait", () => {
    const { layer, painted } = scripted("library", ["throw", "ok"]);
    expect(layer.frame(1, NOON).image).toBeNull();
    expect(layer.frame(1, NOON + retryDelay(1) - 1).image).toBeNull();
    expect(painted).toHaveLength(1);
    const healed = layer.frame(1, NOON + retryDelay(1));
    expect(healed.image).toBe(painted[1]!.image);
    expect(layer.builds).toBe(1);
  });

  test("a canvas that came back without a context is not cached (it used to stay blank until a refresh)", () => {
    const { layer, painted } = scripted("library", ["dead", "ok"]);
    expect(layer.frame(1, NOON).image).toBeNull();
    const healed = layer.frame(1, NOON + retryDelay(1));
    expect(healed.image).not.toBeNull();
    expect(healed.image).toBe(painted[1]!.image);
  });

  test("a failed repaint keeps showing the last good layer", () => {
    const { layer, painted } = scripted("garden", ["ok", "throw", "ok"]);
    const good = layer.frame(1, NOON).image;
    // The sun moves on: the repaint fails, the old layer stays up.
    expect(layer.frame(1, NOON + 10 * 60_000).image).toBe(good);
    expect(layer.frame(1, NOON + 10 * 60_000 + retryDelay(1)).image).toBe(painted[2]!.image);
  });

  test("repeated failures paint at a smaller scale, and stay there for a while", () => {
    const { layer, painted } = scripted("library", ["dead", "dead", "ok"]);
    let t = NOON;
    layer.frame(2, t);
    t += retryDelay(1);
    layer.frame(2, t);
    t += retryDelay(2);
    const frame = layer.frame(2, t);
    expect(frame.image).not.toBeNull();
    expect(painted[2]!.scale).toBe(1);
    expect(frame.scale).toBe(1);
    // No repaint at full size while the ceiling holds, then one once it lifts and the zoom settles.
    layer.frame(2, t + SETTLE_MS * 3);
    expect(painted).toHaveLength(3);
    layer.frame(2, t + CEILING_MS + 1);
    layer.frame(2, t + CEILING_MS + 1 + SETTLE_MS);
    expect(painted).toHaveLength(4);
    expect(painted[3]!.scale).toBe(2);
  });

  test("a GPU reset (canvas-reset.ts) repaints the layer on the next frame", () => {
    const { layer, painted } = counting("library");
    layer.frame(1, NOON);
    layer.frame(1, NOON + 16);
    expect(painted).toHaveLength(1);
    resetCanvases();
    layer.frame(1, NOON + 32);
    expect(painted).toHaveLength(2);
  });

  test("a layer whose canvas lost its context is painted again", () => {
    const state = { lost: false };
    const painted: number[] = [];
    const layer = new RoomLayer(roomById("library"), {
      paint: (scale) => {
        painted.push(scale);
        return fakeCanvas(painted.length === 1 ? state : {});
      },
    });
    layer.frame(1, NOON);
    state.lost = true;
    layer.frame(1, NOON + 16);
    expect(painted).toHaveLength(2);
  });
});
