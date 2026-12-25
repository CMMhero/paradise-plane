import { expect, test } from "vite-plus/test";
import { recordingPaint, type PaintCall, type PathPen } from "./room-art-kit";
import { blob, concrete, slabGrid, stencil, stencilWidth, wallTop } from "./room-surface";

const area = { x: 10, y: 20, w: 900, h: 600 };

test("slab joints split the floor evenly and never lie on its edge", () => {
  const { xs, ys } = slabGrid(area, 250);
  expect(xs).toEqual([235, 460, 685]);
  expect(ys).toEqual([320]);
});

test("the same seed paints the same concrete, another seed another", () => {
  const paint = (seed: number) => {
    const calls: PaintCall[] = [];
    concrete(recordingPaint(calls), area, "#b0b0aa", seed, slabGrid(area, 250));
    return JSON.stringify(calls);
  };
  expect(paint(3)).toBe(paint(3));
  expect(paint(3)).not.toBe(paint(4));
});

test("a blob stays inside its radii", () => {
  const seen: [number, number][] = [];
  const at = (...v: number[]) => void seen.push([v.at(-2)!, v.at(-1)!]);
  blob({ moveTo: at, quadraticCurveTo: at, closePath() {} } as unknown as PathPen, 100, 50, 30, 10, 7, 9, 0.6);
  for (const [x, y] of seen) {
    expect(Math.abs(x - 100)).toBeLessThanOrEqual(30 * 1.3);
    expect(Math.abs(y - 50)).toBeLessThanOrEqual(10 * 1.3);
  }
});

test("every letter the signs use has strokes, inside its width", () => {
  for (const text of ["EXIT", "KM/H", "AID", "P", "0123456789", "A1", "B2", "C2"]) {
    let points = 0;
    const p = recordingPaint([]);
    p.stroke = (_colour, _width, draw) => {
      const at = (x: number, y: number) => {
        points += 1;
        expect(x).toBeGreaterThanOrEqual(5);
        expect(x).toBeLessThanOrEqual(5 + stencilWidth(text, 12) + 0.001);
        expect(y).toBeGreaterThanOrEqual(7);
        expect(y).toBeLessThanOrEqual(19);
      };
      draw({ moveTo: at, lineTo: at } as unknown as PathPen);
    };
    stencil(p, text, 5, 7, 12, "#fff");
    expect(points, text).toBeGreaterThanOrEqual(text.length * 2);
  }
});

test("a side wall leaves its openings alone", () => {
  const calls: PaintCall[] = [];
  wallTop(recordingPaint(calls), "right", { width: 800, height: 600 }, 90, 14, "#445566", "#e9b824", [[200, 320]]);
  expect(calls.length).toBeGreaterThan(0);
  for (const c of calls) expect(c.y + c.h <= 200 || c.y >= 320).toBe(true);
});
