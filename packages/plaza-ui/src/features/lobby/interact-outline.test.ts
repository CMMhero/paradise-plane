import { describe, expect, test } from "vite-plus/test";
import { drawInteractOutline } from "./interact-outline";
import type { InteractTarget } from "./interact-targets";

const fakeCtx = () => {
  const calls: string[] = [];
  const widths: number[] = [];
  const ctx = new Proxy(
    {},
    {
      get:
        (_, name: string) =>
        (...args: unknown[]) =>
          void calls.push(`${name}:${args.length}`),
      set: (_, name: string, value: unknown) => {
        if (name === "lineWidth") widths.push(value as number);
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, widths };
};

const ring: InteractTarget = {
  kind: "pet",
  petId: "p",
  id: "pet:p",
  label: "Pat P",
  verb: "Pat",
  emoji: "🐾",
  pos: { x: 10, y: 10 },
  reach: { x: 10, y: 10 },
  hit: 18,
  priority: 2,
};
const box: InteractTarget = {
  ...ring,
  kind: "object",
  object: undefined as never,
  id: "object:o",
  rect: { x: 0, y: 0, w: 40, h: 30 },
} as InteractTarget;

describe("drawInteractOutline", () => {
  test("draws nothing without a target", () => {
    const { ctx, calls } = fakeCtx();
    drawInteractOutline(ctx, { target: null, now: 0, reducedMotion: false, accent: "#f00" });
    expect(calls).toEqual([]);
  });

  test("rings a creature at the feet and boxes an object", () => {
    const a = fakeCtx();
    drawInteractOutline(a.ctx, { target: ring, now: 0, reducedMotion: false, accent: "#f00" });
    expect(a.calls.some((call) => call.startsWith("ellipse"))).toBe(true);
    const b = fakeCtx();
    drawInteractOutline(b.ctx, { target: box, now: 0, reducedMotion: false, accent: "#f00" });
    expect(b.calls.some((call) => call.startsWith("roundRect"))).toBe(true);
  });

  test("reduced motion is still and thicker: the same line at any time", () => {
    const early = fakeCtx();
    const late = fakeCtx();
    drawInteractOutline(early.ctx, { target: ring, now: 0, reducedMotion: true, accent: "#f00" });
    drawInteractOutline(late.ctx, { target: ring, now: 400, reducedMotion: true, accent: "#f00" });
    expect(early.widths).toEqual(late.widths);
    const moving = fakeCtx();
    drawInteractOutline(moving.ctx, { target: ring, now: 0, reducedMotion: false, accent: "#f00" });
    expect(Math.max(...early.widths)).toBeGreaterThan(Math.max(...moving.widths));
  });
});
