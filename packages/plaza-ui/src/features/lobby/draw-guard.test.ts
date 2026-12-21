import { roomById } from "@plaza/contracts";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { guarded, saveDepth, trackDepth } from "./draw-guard";
import { drawScene, type Scene } from "./lobby-draw";

/** A 2D context that accepts every call, with a real save/restore stack for alpha and transform. */
function fakeContext() {
  const calls: string[] = [];
  const stack: { globalAlpha: number }[] = [];
  const target: Record<string, unknown> = {
    calls,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    measureText: () => ({ width: 10 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    save() {
      stack.push({ globalAlpha: target.globalAlpha as number });
    },
    restore() {
      const top = stack.pop();
      if (top) target.globalAlpha = top.globalAlpha;
    },
    fillRect: () => calls.push("fillRect"),
    drawImage: () => calls.push("drawImage"),
  };
  return new Proxy(target, {
    get: (t, key: string) => (key in t ? t[key] : () => {}),
    set: (t, key: string, value) => {
      t[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D & { calls: string[] };
}

afterEach(() => vi.restoreAllMocks());

describe("guarded", () => {
  test("a step that throws inside its own save leaves no state behind", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ctx = fakeContext();
    trackDepth(ctx);
    const ok = guarded(ctx, "test step", () => {
      ctx.save();
      ctx.save();
      ctx.globalAlpha = 0.2;
      throw new Error("boom");
    });
    expect(ok).toBe(false);
    expect(saveDepth(ctx)).toBe(0);
    expect(ctx.globalAlpha).toBe(1);
  });

  test("logs a failing step once, not every frame", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const ctx = fakeContext();
    for (let i = 0; i < 5; i++)
      guarded(ctx, "noisy step", () => {
        throw new Error("again");
      });
    expect(error).toHaveBeenCalledTimes(1);
  });
});

const scene = (art: Scene["art"]): Scene => ({
  room: roomById("library"),
  art,
  camera: { scale: 1, x: 0, y: 0 },
  dpr: 1,
  view: { width: 200, height: 100 },
  people: [],
  seats: [],
  doors: [],
  target: { x: 10, y: 10 },
  accent: "#3c64b1",
  now: Date.UTC(2026, 11, 21, 5, 0),
  reducedMotion: true,
  font: "sans-serif",
  photos: { get: () => null },
  objects: new Map(),
  dtMs: 16,
});

describe("drawScene never throws", () => {
  test("a room layer that throws loses only the room picture; the frame goes on", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ctx = fakeContext();
    const art = {
      frame: () => {
        throw new Error("no layer");
      },
    };
    expect(() => drawScene(ctx, scene(art))).not.toThrow();
    expect(saveDepth(ctx)).toBe(0);
  });

  test("a layer that could not be painted yet (null) draws the frame without it", () => {
    const ctx = fakeContext();
    drawScene(ctx, scene({ frame: () => ({ image: null, scale: 1 }) }));
    expect(ctx.calls).not.toContain("drawImage");
    expect(ctx.calls[0]).toBe("fillRect");
  });

  test("saves left open by an earlier frame are unwound before drawing", () => {
    const ctx = fakeContext();
    trackDepth(ctx);
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.save();
    drawScene(ctx, scene({ frame: () => ({ image: null, scale: 1 }) }));
    expect(saveDepth(ctx)).toBe(0);
    expect(ctx.globalAlpha).toBe(1);
  });
});
