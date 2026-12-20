import { describe, expect, test } from "vite-plus/test";
import { partPoster, POSTER_SIZE, type PartPoster } from "./room-art-kit";

describe("partPoster", () => {
  for (const kind of ["pipe", "flange", "fitting", "valve"] as const satisfies readonly PartPoster[]) {
    test(`the ${kind} poster stays inside its frame and differs from the others`, () => {
      const rects: [number, number, number, number, string][] = [];
      partPoster((x, y, w, h, colour) => rects.push([x, y, w, h, colour]), kind, 100, 20);
      expect(rects.length).toBeGreaterThan(8);
      for (const [x, y, w, h] of rects) {
        expect(x).toBeGreaterThanOrEqual(100);
        expect(y).toBeGreaterThanOrEqual(20);
        expect(x + w).toBeLessThanOrEqual(100 + POSTER_SIZE.w);
        expect(y + h).toBeLessThanOrEqual(20 + POSTER_SIZE.h);
      }
    });
  }
  test("each part family draws its own picture", () => {
    const shape = (kind: PartPoster) => {
      const out: unknown[] = [];
      partPoster((...args) => out.push(args), kind, 0, 0);
      return JSON.stringify(out);
    };
    expect(new Set(["pipe", "flange", "fitting", "valve"].map((k) => shape(k as PartPoster))).size).toBe(4);
  });
});
