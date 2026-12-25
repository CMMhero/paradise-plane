import { describe, expect, test } from "vite-plus/test";
import { bodyOf, gapTo, outlinePixels, shapeHash } from "./outline-pixels";

/** A picture from rows of characters: `#` solid, `.` clear, `s` a shadow. */
function picture(rows: string[], grow = 1) {
  const h = rows.length * grow;
  const w = rows[0]!.length * grow;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = rows[Math.floor(y / grow)]![Math.floor(x / grow)];
      rgba[(y * w + x) * 4 + 3] = c === "#" ? 255 : c === "s" ? 90 : 0;
    }
  return { rgba, w, h };
}
const everywhere = { x: 0, y: 0, w: 999, h: 999 };
const red = [255, 0, 0] as const;

describe("which pixels are the thing", () => {
  test("solid ones; not its shadow, not a blob beside its place", () => {
    const { rgba, w, h } = picture(["........", ".##...##", ".##.....", ".sss...."]);
    const body = bodyOf(rgba, w, h, { x: 0, y: 0, w: 4, h: 4 })!;
    expect(body.bounds).toEqual({ x: 1, y: 1, w: 2, h: 2 });
    expect(body.whole).toBe(false);
    expect(bodyOf(rgba, w, h, { x: 0, y: 0, w: 1, h: 1 })).toBeNull();
  });

  test("a part standing apart but in its place counts, a drip does not", () => {
    const rows = [
      "##########....",
      "##########..#.",
      "##########....",
      "..............",
      "#############.",
      "#############.",
    ];
    const { rgba, w, h } = picture(rows, 2);
    const body = bodyOf(rgba, w, h, everywhere)!;
    expect(body.bounds).toEqual({ x: 0, y: 0, w: 26, h: 12 });
    const drop = picture([".".repeat(20), "#...................", ...Array(20).fill(`..${"#".repeat(18)}`)]);
    expect(bodyOf(drop.rgba, drop.w, drop.h, everywhere)!.bounds).toEqual({ x: 2, y: 2, w: 18, h: 20 });
  });

  test("pieces close together are one part, up to `join` apart", () => {
    const { rgba, w, h } = picture([`#${".".repeat(3)}${"#".repeat(9)}`]);
    const place = { x: 4, y: 0, w: 9, h: 1 };
    expect(bodyOf(rgba, w, h, place)!.bounds.x).toBe(4);
    expect(bodyOf(rgba, w, h, place, 4)!.bounds.x).toBe(0);
  });

  test("the pointer is on a frame's opening, and beside an L in its corner", () => {
    const frame = picture(["#####", "#...#", "#...#", "#...#"]);
    const gate = bodyOf(frame.rgba, frame.w, frame.h, everywhere)!;
    // The opening is the thing's for the pointer where it has the thing on every side.
    expect(gapTo(gate, 0.5, 2.5, 3)).toBe(0);
    const ring = picture(["#####", "#...#", "#####"]);
    expect(gapTo(bodyOf(ring.rgba, ring.w, ring.h, everywhere)!, 2.5, 1.5, 3)).toBe(0);
    const bend = picture(["#....", "#....", "#####"]);
    expect(gapTo(bodyOf(bend.rgba, bend.w, bend.h, everywhere)!, 4.5, 0.5, 1)).toBeNull();
    expect(gapTo(bodyOf(bend.rgba, bend.w, bend.h, everywhere)!, 4.5, 0.5, 3)).toBeCloseTo(1.5);
  });

  test("its name changes with its shape, not with its colours", () => {
    const a = picture([".##.", ".##."]);
    const b = picture([".##.", ".##."]);
    b.rgba[4] = 200;
    expect(shapeHash(b.rgba)).toBe(shapeHash(a.rgba));
    expect(shapeHash(picture(["..##", ".##."]).rgba)).not.toBe(shapeHash(a.rgba));
  });
});

describe("the line round it", () => {
  const line = { line: 2, halo: 1, colour: red };
  const alphaAt = (p: ReturnType<typeof picture>, x: number, y: number) => p.rgba[(y * p.w + x) * 4 + 3]!;
  /** A `size` square in the middle of `side`. */
  const square = (side: number, size: number) => {
    const from = (side - size) / 2;
    return picture(
      Array.from({ length: side }, (_, y) =>
        Array.from({ length: side }, (_, x) =>
          x >= from && x < from + size && y >= from && y < from + size ? "#" : ".",
        ).join(""),
      ),
    );
  };

  test("is as wide as asked on every side, coloured inside and pale outside, and leaves the thing clear", () => {
    const p = square(40, 20);
    outlinePixels(p.rgba, p.w, p.h, line);
    const across = Array.from({ length: 12 }, (_, i) => alphaAt(p, i, 20));
    expect(across).toEqual([0, 0, 0, 0, 0, 0, 0, 255, 255, 255, 0, 0]);
    for (let i = 0; i < 12; i++) {
      expect(alphaAt(p, 39 - i, 20)).toBe(across[i]);
      expect(alphaAt(p, 20, i)).toBe(across[i]);
      expect(alphaAt(p, 20, 39 - i)).toBe(across[i]);
    }
    const at = (x: number) => [...p.rgba.slice((20 * p.w + x) * 4, (20 * p.w + x) * 4 + 3)];
    expect(at(9)).toEqual([255, 0, 0]);
    expect(at(8)).toEqual([255, 0, 0]);
    expect(at(7)[1]).toBeGreaterThan(200);
  });

  test("goes round holes and slits too narrow for it instead of filling them", () => {
    // Two blocks with a slit of 3 between them, and a hole of 8 in the left one.
    const p = picture(
      Array.from({ length: 50 }, (_, y) =>
        Array.from({ length: 60 }, (_, x) => {
          if (y < 10 || y >= 40 || x < 10 || x >= 50 || (x >= 30 && x < 33)) return ".";
          return x >= 16 && x < 24 && y >= 20 && y < 28 ? "." : "#";
        }).join(""),
      ),
    );
    outlinePixels(p.rgba, p.w, p.h, line);
    for (let y = 16; y < 34; y++) expect(alphaAt(p, 31, y)).toBe(0);
    for (let x = 14; x < 26; x++) expect(alphaAt(p, x, 24)).toBe(0);
    expect(alphaAt(p, 31, 8)).toBeGreaterThan(200);
  });

  test("a neighbour left out by `mine` gets none", () => {
    const p = picture(
      ["............", "............", "............", "............", "....##....##", "............", "............"],
      3,
    );
    outlinePixels(p.rgba, p.w, p.h, line, (x) => x < 24);
    expect(alphaAt(p, 10, 13)).toBe(255);
    expect(alphaAt(p, 28, 13)).toBe(0);
  });
});
