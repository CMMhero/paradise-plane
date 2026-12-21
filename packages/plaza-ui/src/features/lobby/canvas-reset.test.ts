import { describe, expect, test } from "vite-plus/test";
import { canvasEpoch, canvasUsable, onCanvasReset, releaseCanvas, resetCanvases, watchCanvas } from "./canvas-reset";

/** Just enough of a canvas to fire its context events. */
function eventCanvas() {
  const listeners = new Map<string, (() => void)[]>();
  return {
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    fire(type: string) {
      for (const listener of listeners.get(type) ?? []) listener();
    },
    count: (type: string) => listeners.get(type)?.length ?? 0,
  };
}

describe("canvas reset", () => {
  test("a watched canvas losing or regaining its context clears every cache and bumps the epoch", () => {
    let cleared = 0;
    const stop = onCanvasReset(() => cleared++);
    const canvas = eventCanvas();
    watchCanvas(canvas);
    watchCanvas(canvas);
    expect(canvas.count("contextlost")).toBe(1);
    const before = canvasEpoch();
    canvas.fire("contextlost");
    canvas.fire("contextrestored");
    expect(cleared).toBe(2);
    expect(canvasEpoch()).toBe(before + 2);
    stop();
    resetCanvases();
    expect(cleared).toBe(2);
  });

  test("one cache throwing while clearing does not keep the others stale", () => {
    let cleared = false;
    const a = onCanvasReset(() => {
      throw new Error("broken cache");
    });
    const b = onCanvasReset(() => {
      cleared = true;
    });
    resetCanvases();
    expect(cleared).toBe(true);
    a();
    b();
  });

  test("usable: a live context and pixels; released or lost canvases are not", () => {
    const live = { width: 4, height: 4, getContext: () => ({ isContextLost: () => false }) };
    expect(canvasUsable(live)).toBe(true);
    expect(canvasUsable({ ...live, getContext: () => null })).toBe(false);
    expect(canvasUsable({ ...live, getContext: () => ({ isContextLost: () => true }) })).toBe(false);
    releaseCanvas(live);
    expect(live.width).toBe(0);
    expect(canvasUsable(live)).toBe(false);
    expect(canvasUsable(null)).toBe(false);
  });
});
