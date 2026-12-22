import { describe, expect, test } from "vite-plus/test";
import {
  applyMatrix,
  cornerXAt,
  cornerYAt,
  createCurlFrame,
  polygonArea,
  polygonCss,
  progressOfCorner,
  solveCurl,
  type CurlSide,
  type Polygon,
} from "./page-curl";

const W = 300;
const H = 420;
const close = (a: number, b: number, eps = 0.01) => Math.abs(a - b) <= eps;
const points = (shape: Polygon) =>
  Array.from({ length: shape.count }, (_, i) => [shape.points[i * 2]!, shape.points[i * 2 + 1]!] as const);

/** A turn at progress `p`, lifted as an automatic turn is. */
function at(p: number, side: CurlSide = "right", top = false, lift = 0.15) {
  return solveCurl(createCurlFrame(), cornerXAt(p, W), cornerYAt(p, H, lift), W, H, side, top);
}

describe("page curl geometry", () => {
  test("progress 0 folds nothing: the whole page is flat", () => {
    const frame = at(0);
    expect(frame.flap.count).toBe(0);
    expect(frame.back.count).toBe(0);
    expect(polygonArea(frame.front)).toBeCloseTo(W * H, 3);
    expect(polygonCss(frame.back)).toBe("polygon(0px 0px, 0px 0px, 0px 0px)");
  });

  test("progress 1 folds the whole page over the spine, readable, onto the facing page", () => {
    for (const side of ["right", "left", "single"] as const) {
      const frame = at(1, side);
      expect(polygonArea(frame.flap), side).toBeCloseTo(W * H, 3);
      expect(polygonArea(frame.front), side).toBeCloseTo(0, 3);
      // The back face is not mirrored when it lands (a = d = 1, no shear) and sits one page over.
      const [a, b, c, d, e, f] = frame.matrix;
      expect(
        [a, b, c, d, f].map((n) => Math.round(n! * 1000) / 1000 + 0),
        side,
      ).toEqual([1, 0, 0, 1, 0]);
      expect(e, side).toBeCloseTo(side === "left" ? W : -W, 6);
    }
  });

  test("every vertex is finite and inside the page box, and the two parts tile the page", () => {
    for (const side of ["right", "left", "single"] as const)
      for (const top of [false, true])
        for (let p = 0; p <= 1.0001; p += 0.05) {
          const frame = at(p, side, top);
          for (const shape of [frame.front, frame.flap, frame.back])
            for (const [x, y] of points(shape)) {
              expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
              expect(x).toBeGreaterThanOrEqual(-1e-6);
              expect(x).toBeLessThanOrEqual(W + 1e-6);
              expect(y).toBeGreaterThanOrEqual(-1e-6);
              expect(y).toBeLessThanOrEqual(H + 1e-6);
            }
          expect(polygonArea(frame.front) + polygonArea(frame.flap)).toBeCloseTo(W * H, 1);
          expect(frame.matrix.every(Number.isFinite)).toBe(true);
        }
  });

  test("the flap grows as the page turns", () => {
    let last = -1;
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const area = polygonArea(at(p).flap);
      expect(area).toBeGreaterThanOrEqual(last - 1e-6);
      last = area;
    }
  });

  test("the crease is angled mid-turn (a lifted corner), and the folded flap is the mirror of where it was", () => {
    const frame = at(0.4);
    // Not a vertical fold: the normal has a vertical part.
    expect(Math.abs(frame.normalY)).toBeGreaterThan(0.05);
    // A point of the paper and its place on the back face land in the same spot on screen: the reflection of the
    // point across the crease. Crease points stay put.
    for (const [x, y] of points(frame.flap)) {
      const d = (x - frame.creaseX) * frame.normalX + (y - frame.creaseY) * frame.normalY;
      const reflected = [x - 2 * d * frame.normalX, y - 2 * d * frame.normalY];
      const [sx, sy] = applyMatrix(frame.matrix, W - x, y);
      expect(close(sx, reflected[0]!) && close(sy, reflected[1]!)).toBe(true);
    }
  });

  test("a bottom-corner turn folds the bottom first; a top-corner turn the top", () => {
    const bottom = at(0.25);
    const top = at(0.25, "right", true);
    const lowest = (frame: ReturnType<typeof at>) => Math.max(...points(frame.flap).map(([, y]) => y));
    const highest = (frame: ReturnType<typeof at>) => Math.min(...points(frame.flap).map(([, y]) => y));
    expect(lowest(bottom)).toBeCloseTo(H, 6);
    expect(highest(top)).toBeCloseTo(0, 6);
  });

  test("the corner is held where paper can go: within a page's width of the spine's foot", () => {
    const frame = solveCurl(createCurlFrame(), W, H - 200, W, H, "right", false);
    expect(Math.hypot(frame.cornerX, frame.cornerY - H)).toBeLessThanOrEqual(W + 1e-6);
    const wild = solveCurl(createCurlFrame(), Number.NaN, 1e9, W, H, "right", false);
    expect(wild.matrix.every(Number.isFinite)).toBe(true);
  });

  test("a finger on the corner is followed exactly: progress and corner are each other's inverse", () => {
    for (const p of [0, 0.2, 0.5, 0.9, 1]) expect(progressOfCorner(cornerXAt(p, W), W)).toBeCloseTo(p, 9);
    expect(progressOfCorner(W + 50, W)).toBe(0);
    expect(progressOfCorner(-W - 50, W)).toBe(1);
  });

  test("an unmeasured page (no layout yet) still gives finite numbers", () => {
    const frame = solveCurl(createCurlFrame(), 0, 0, 0, 0, "single", false);
    expect(frame.matrix.every(Number.isFinite)).toBe(true);
    for (const [x, y] of points(frame.front)) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  });
});
