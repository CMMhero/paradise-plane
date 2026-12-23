import { LOBBY_ROOMS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { drawInteractOutline, livingTarget, outlined } from "./interact-outline";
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

const door = { ...box, kind: "door", id: "door:d" } as unknown as InteractTarget;
const args = { room: LOBBY_ROOMS[0]!, accent: "#f00", k: 2, dpr: 1 };

describe("drawInteractOutline", () => {
  test("draws nothing without a target, and no ring at a creature's feet", () => {
    for (const target of [null, ring]) {
      const { ctx, calls } = fakeCtx();
      drawInteractOutline(ctx, { ...args, target });
      expect(calls).toEqual([]);
    }
  });

  test("a doorway gets a hairline on its own frame, the same width on screen at any zoom", () => {
    const near = fakeCtx();
    drawInteractOutline(near.ctx, { ...args, target: door });
    expect(near.calls.some((call) => call.startsWith("roundRect"))).toBe(true);
    const far = fakeCtx();
    drawInteractOutline(far.ctx, { ...args, k: 4, target: door });
    expect(far.widths.map((w) => w * 4)).toEqual(near.widths.map((w) => w * 2));
  });

  test("whose edge the frame loop lights: people (and their showcase) and pets", () => {
    expect(livingTarget(ring)).toEqual({ pet: "p" });
    expect(livingTarget({ ...ring, kind: "person", sub: "ana", name: "Ana" } as InteractTarget)).toEqual({
      sub: "ana",
    });
    expect(livingTarget(door)).toEqual({});
  });

  test("without a canvas to spare the figure is still drawn", () => {
    const { ctx } = fakeCtx();
    let drawn = 0;
    outlined({ ...ctx, getTransform: undefined } as never, "#f00", 1, 20, () => (drawn += 1));
    expect(drawn).toBe(1);
  });
});
