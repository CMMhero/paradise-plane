import { INVENTORY_ITEMS, inventoryItem } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { paintDart } from "./item-art";
import { paintChicken, paintCoin, paintStressBall } from "./item-art-packs";
import { coinTails } from "./item-moves";
import { paintItem } from "./world-items";
import { chance } from "./world-play";

/** A context that keeps every number a path is drawn with, and each fill's colour. */
function recorder() {
  const points: number[] = [];
  const fills: string[] = [];
  let depth = 0;
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key) => {
      if (key in target) return target[key as string];
      return (...args: unknown[]) => {
        if (key === "save") depth++;
        if (key === "restore") depth--;
        if (key === "fill") fills.push(String(target.fillStyle));
        for (const a of args) if (typeof a === "number") points.push(a);
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, points, fills, depth: () => depth };
}

describe("item models", () => {
  test("every item paints finite shapes and leaves the canvas as it found it", () => {
    for (const item of INVENTORY_ITEMS) {
      const r = recorder();
      paintItem(r.ctx, item);
      expect(r.fills.length, item.id).toBeGreaterThan(0);
      expect(r.points.every(Number.isFinite), item.id).toBe(true);
      expect(r.depth(), item.id).toBe(0);
    }
  });

  test("the paper plane's wings are lit apart, and banking changes which is brighter", () => {
    const lit = (roll: number) => {
      const r = recorder();
      paintDart(r.ctx, 0, 0, roll);
      expect(r.points.every(Number.isFinite)).toBe(true);
      return r.fills;
    };
    expect(lit(0)).toHaveLength(4);
    expect(new Set(lit(0.5)).size).toBeGreaterThan(1);
    expect(lit(0.5)).not.toEqual(lit(-0.5));
  });

  test("rubber and foam stay finite however hard they spring", () => {
    for (const q of [-0.6, 0, 0.5, 1.4]) {
      const r = recorder();
      paintStressBall(r.ctx, q);
      paintChicken(r.ctx, q, 1 - q, q);
      expect(r.points.every(Number.isFinite)).toBe(true);
    }
  });

  test("the coin shows heads, its edge, then tails as it turns", () => {
    const sides: boolean[] = [];
    const face = (_: CanvasRenderingContext2D, tails: boolean) => void sides.push(tails);
    for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 2]) {
      const r = recorder();
      paintCoin(r.ctx, angle, face);
      expect(r.points.every(Number.isFinite)).toBe(true);
    }
    expect([sides[0], sides[2], sides[3]]).toEqual([false, true, false]);
  });

  test("the side that lands is the side the words name", () => {
    const { lines } = inventoryItem("lucky-coin")!;
    for (let i = 0; i < 40; i++) {
      const key = `ana:${i}`;
      const said = lines![Math.floor(chance(key) * lines!.length)]!;
      expect(said.includes("Tails")).toBe(coinTails(key));
    }
  });
});
