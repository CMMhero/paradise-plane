import { hash, mix, rgba, shade, snap, type Box, type Paint, type PathPen } from "./room-art-kit";

/**
 * Floors and walls with some life in them, for any room: concrete with slab joints, painted lines
 * that wear, stains and tyre marks, drains, stencilled numbers, and industrial walls (corrugated
 * sheet, blockwork, a painted lower band, columns, the cut top of the side and bottom walls).
 *
 * Everything goes through `Paint` into the room's cached layer: painted once per room and zoom,
 * sharp at any zoom, free per frame. In the cel look: flat shapes in close tones, no gradients and
 * no noise you would notice, so people, pets and names stay easy to see on top. `seed` picks the
 * pattern; the same seed always paints the same floor.
 */

type Pt = readonly [x: number, y: number];

// ---------------------------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------------------------

/** A closed, wobbly round patch: a stain, a worn spot, a cloud of tone. */
export function blob(c: PathPen, x: number, y: number, rx: number, ry: number, seed: number, points = 9, rough = 0.34) {
  const at = (i: number): Pt => {
    const k = ((i % points) + points) % points;
    const a = (k / points) * Math.PI * 2;
    const r = 1 - rough / 2 + hash(k, seed) * rough;
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r];
  };
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(at(0), at(1));
  c.moveTo(start[0], start[1]);
  for (let i = 1; i <= points; i++) {
    const [cx, cy] = at(i);
    const [ex, ey] = mid(at(i), at(i + 1));
    c.quadraticCurveTo(cx, cy, ex, ey);
  }
  c.closePath();
}
const around = (x: number, y: number, rx: number, ry: number): Box => ({ x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 });

// ---------------------------------------------------------------------------------------------
// Floors
// ---------------------------------------------------------------------------------------------

export type SlabGrid = { xs: readonly number[]; ys: readonly number[] };
/** Slab joints every `size` or so, evenly over `area`. */
export function slabGrid(area: Box, size: number): SlabGrid {
  const cuts = (from: number, length: number) => {
    const n = Math.max(1, Math.round(length / size));
    return Array.from({ length: n - 1 }, (_, i) => from + ((i + 1) * length) / n);
  };
  return { xs: cuts(area.x, area.w), ys: cuts(area.y, area.h) };
}

/**
 * Sealed concrete over `area`: one grey, each slab a hair lighter or darker, wide clouds of tone and
 * a sparse speck of aggregate. `joints` are the saw cuts; leave them out for a seamless screed.
 */
export function concrete(p: Paint, area: Box, base: string, seed = 1, joints?: SlabGrid) {
  const { x, y, w, h } = area;
  p.rect(x, y, w, h, base);
  if (!p.rich) return;
  p.clip(
    (c) => c.rect(x, y, w, h),
    () => {
      const xs = [x, ...(joints?.xs ?? []), x + w];
      const ys = [y, ...(joints?.ys ?? []), y + h];
      for (let j = 0; j + 1 < ys.length; j++)
        for (let i = 0; i + 1 < xs.length; i++) {
          const tone = (hash(i + 3, j + seed * 7) - 0.5) * 0.05;
          p.rect(xs[i]!, ys[j]!, xs[i + 1]! - xs[i]!, ys[j + 1]! - ys[j]!, shade(base, tone));
        }
      // Clouds: each a few nested patches, so the edge is soft without a gradient.
      const n = Math.round((w * h) / 46_000);
      for (let i = 0; i < n; i++) {
        const cx = x + hash(i, seed + 11) * w;
        const cy = y + hash(i, seed + 12) * h;
        const r = 70 + hash(i, seed + 13) * 110;
        const light = hash(i, seed + 14) > 0.5;
        for (const k of [1, 0.78, 0.55])
          p.shape(around(cx, cy, r * k, r * k * 0.5), light ? "rgba(255,253,246,0.034)" : "rgba(40,42,56,0.013)", (c) =>
            blob(c, cx, cy, r * k, r * k * 0.5, seed * 31 + i, 11, 0.5),
          );
      }
      // Specks of stone, one path per tone.
      for (const [t, colour] of ["rgba(40,42,56,0.13)", "rgba(255,255,255,0.24)"].entries())
        p.shape(area, colour, (c) => {
          const specks = Math.round((w * h) / 2_600);
          for (let i = 0; i < specks; i++) {
            const s = 0.7 + hash(i, seed + 21 + t) * 0.9;
            c.rect(x + hash(i, seed + 23 + t) * w, y + hash(i, seed + 25 + t) * h, s * 1.5, s);
          }
        });
    },
  );
  if (joints) jointLines(p, area, joints, base);
}

/** Saw cut joints: a dark hairline with a lit edge under or right of it, on whole pixels. */
export function jointLines(p: Paint, area: Box, { xs, ys }: SlabGrid, base: string) {
  const s = p.scale;
  const line = Math.max(1, Math.round(1.3 * s)) / s;
  const dark = rgba(shade(base, -0.3), 0.62);
  const lit = rgba(shade(base, 0.16), 0.7);
  for (const v of xs) {
    p.rect(snap(v, s), area.y, line, area.h, dark);
    p.rect(snap(v, s) + line, area.y, line * 0.7, area.h, lit);
  }
  for (const v of ys) {
    p.rect(area.x, snap(v, s), area.w, line, dark);
    p.rect(area.x, snap(v, s) + line, area.w, line * 0.7, lit);
  }
}

/** Chips and scuffs in paint: small patches of the bare floor showing through, `amount` per 1000 square units, at most about `most` across. */
export function wear(p: Paint, area: Box, bare: string, seed: number, amount = 3, most = 4) {
  if (!p.rich) return;
  const n = Math.round((area.w * area.h * amount) / 1_000);
  p.clip(
    (c) => c.rect(area.x, area.y, area.w, area.h),
    () =>
      p.shape(area, bare, (c) => {
        for (let i = 0; i < n; i++) {
          const r = most * (0.14 + hash(i, seed + 3) ** 3 * 0.8);
          blob(
            c,
            area.x + hash(i, seed + 1) * area.w,
            area.y + hash(i, seed + 2) * area.h,
            r * 1.7,
            r,
            seed + i,
            6,
            0.7,
          );
        }
      }),
  );
}

/** A painted floor line or patch with its edges crisp and its middle a little worn. */
export function paintedLine(
  p: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
  colour: string,
  bare: string,
  seed = 1,
) {
  p.rect(x, y, w, h, colour);
  wear(p, { x, y, w, h }, bare, Math.round(seed * 13 + x + y), 16, 1.5);
}

/** A walkway of floor paint with a line down both long sides, thinner where most feet go. */
export function walkway(p: Paint, area: Box, colour: string, edge: string, bare: string, seed = 1, line = 4) {
  const { x, y, w, h } = area;
  const across = w >= h;
  p.rect(x, y, w, h, colour);
  if (p.rich) {
    const m = 0.24;
    const mid = across ? { x, y: y + h * m, w, h: h * (1 - 2 * m) } : { x: x + w * m, y, w: w * (1 - 2 * m), h };
    p.rect(mid.x, mid.y, mid.w, mid.h, rgba(shade(colour, 0.12), 0.45));
    wear(p, mid, mix(colour, bare, 0.7), seed + 5, 1.1);
  }
  for (const side of [0, 1])
    if (across) paintedLine(p, x, side ? y + h - line : y, w, line, edge, bare, seed + side);
    else paintedLine(p, side ? x + w - line : x, y, line, h, edge, bare, seed + side);
}

/** Two tyre tracks `gap` apart along a path, fading out where `trace` ends: rubber laid down over years. */
export function tyreTracks(p: Paint, trace: (c: PathPen, off: number) => void, gap = 26, width = 8, dark = 0.07) {
  for (const off of [-gap / 2, gap / 2]) {
    p.stroke(`rgba(28,28,38,${dark * 0.6})`, width * 1.5, (c) => trace(c, off));
    p.stroke(`rgba(28,28,38,${dark})`, width, (c) => trace(c, off));
    // The tread's ribs.
    p.stroke(`rgba(28,28,38,${dark})`, width * 0.5, (c) => trace(c, off), [1.6, 4.6]);
  }
}

/** Old oil: a dark patch with a darker heart and a few drops beside it. */
export function oilStain(p: Paint, x: number, y: number, r: number, seed = 1) {
  if (!p.rich) return p.ellipse(x, y, r, r * 0.45, "rgba(40,40,40,0.12)");
  for (const [k, a] of [
    [1.16, 0.05],
    [1, 0.09],
    [0.6, 0.13],
  ] as const)
    p.shape(around(x, y, r * k, r * k * 0.5), `rgba(30,28,38,${a})`, (c) =>
      blob(c, x, y, r * k, r * k * 0.46, seed + Math.round(k * 10), 10, 0.55),
    );
  for (let i = 0; i < 4; i++) {
    const a = hash(i, seed + 5) * Math.PI * 2;
    const d = r * (1.15 + hash(i, seed + 6) * 0.7);
    const s = r * (0.05 + hash(i, seed + 7) * 0.08);
    p.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5, s * 1.3, s, "rgba(30,28,38,0.16)");
  }
}

/** A floor drain or channel: a steel frame let into the floor, bars over the dark. */
export function drain(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x - 2, y - 2, w + 4, h + 4, "rgba(30,30,42,0.16)", 2);
  p.box(x, y, w, h, "#7f8890", 1.4);
  p.rect(x + 1.6, y + 1.6, w - 3.2, h - 3.2, "#23272d");
  if (!p.rich) return;
  p.stroke("#949da5", 1.3, (c) => {
    if (w >= h)
      for (let v = x + 4.4; v < x + w - 2.4; v += 4) {
        c.moveTo(v, y + 2.2);
        c.lineTo(v, y + h - 2.2);
      }
    else
      for (let v = y + 4.4; v < y + h - 2.4; v += 4) {
        c.moveTo(x + 2.2, v);
        c.lineTo(x + w - 2.2, v);
      }
  });
  p.rect(x, y, w, 0.8, "#b9c1c8");
}

/** Light lying on the floor from an opening: a few nested sheets, brightest at the opening. `trace(c, k)` outlines the sheet `k` 0..1 deep. */
export function floorLight(p: Paint, box: Box, colour: string, alpha: number, trace: (c: PathPen, k: number) => void) {
  if (!p.rich) return;
  const steps = 5;
  for (let i = steps; i > 0; i--) p.shape(box, rgba(colour, alpha / steps), (c) => trace(c, i / steps));
}

// ---------------------------------------------------------------------------------------------
// Stencils
// ---------------------------------------------------------------------------------------------

/** Letters and digits as strokes on a 4 by 6 grid, for floor numbers and plain signs. */
const GLYPHS: Readonly<Record<string, readonly (readonly Pt[])[]>> = (() => {
  const g = (s: string) =>
    s
      .split(" ")
      .map((line) => Array.from({ length: line.length / 2 }, (_, i): Pt => [+line[i * 2]!, +line[i * 2 + 1]!]));
  return {
    "0": g("103041453616050110"),
    "1": g("112026"),
    "2": g("01103041420646"),
    "3": g("0110304142334445361605 1333"),
    "4": g("300444 3036"),
    "5": g("400002324345361605"),
    "6": g("3010010516364544331304"),
    "7": g("004016"),
    "8": g("103041423313020110 133344453616050413"),
    "9": g("051636454130100102133342"),
    A: g("060110304146 0343"),
    B: g("00063645443303 3342413000"),
    C: g("4130100105163645"),
    D: g("00062645412000"),
    E: g("40000646 0333"),
    G: g("41301001051636454323"),
    H: g("0006 4046 0343"),
    I: g("2026"),
    K: g("0006 400346"),
    L: g("000646"),
    M: g("0600234046"),
    N: g("06004640"),
    O: g("103041453616050110"),
    P: g("06003041423303"),
    R: g("06003041423303 2346"),
    S: g("413010010213334445361605"),
    T: g("0040 2026"),
    U: g("000516364540"),
    W: g("0016233640"),
    X: g("0046 4006"),
    Y: g("002340 2326"),
    "/": g("4006"),
  };
})();
/** Width of `text` in `stencil` letters `h` high. */
export const stencilWidth = (text: string, h: number): number => (text.length * 5.6 - 1.6) * (h / 6);
/** `text` painted in round-ended strokes, its top left at (`x`, `y`), `h` high. Rich build only. */
export function stencil(p: Paint, text: string, x: number, y: number, h: number, colour: string, weight = 0.17) {
  const u = h / 6;
  p.stroke(colour, h * weight, (c) => {
    text.split("").forEach((letter, i) => {
      for (const line of GLYPHS[letter] ?? [])
        line.forEach(([gx, gy], k) => {
          const px = x + (i * 5.6 + gx) * u;
          const py = y + gy * u;
          if (k) c.lineTo(px, py);
          else c.moveTo(px, py);
        });
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------------------------

/** Corrugated sheet: a lit and a shaded flank per rib, a lap joint with screws now and then. */
export function corrugated(p: Paint, area: Box, colour: string, pitch = 12, lap = 168) {
  const { x, y, w, h } = area;
  p.rect(x, y, w, h, colour);
  if (!p.rich) return;
  const ribs = (off: number, wide: number, fill: string) =>
    p.shape(area, fill, (c) => {
      for (let v = x + off; v + wide <= x + w; v += pitch) c.rect(v, y, wide, h);
    });
  ribs(0, pitch * 0.34, rgba(shade(colour, 0.16), 0.6));
  ribs(pitch * 0.34, pitch * 0.14, rgba(shade(colour, 0.3), 0.55));
  ribs(pitch * 0.76, pitch * 0.24, rgba(shade(colour, -0.2), 0.5));
  p.shape(area, "rgba(24,26,38,0.4)", (c) => {
    for (let v = x + lap; v < x + w; v += lap) {
      c.rect(v, y, 0.9, h);
      for (const sy of [y + h * 0.24, y + h * 0.76]) c.rect(v + 2.6, sy, 1.6, 1.6);
    }
  });
}

/** Painted blockwork: courses of large blocks, each a hair off the next, thin joints. */
export function blockwork(p: Paint, area: Box, colour: string, seed = 1, bw = 40, bh = 16) {
  const { x, y, w, h } = area;
  p.rect(x, y, w, h, shade(colour, -0.1));
  if (!p.rich) return p.rect(x, y, w, h, colour);
  for (let row = 0, by = y; by < y + h - 0.5; row++, by += bh)
    for (let i = 0, bx = x - (row % 2 ? bw / 2 : 0); bx < x + w; i++, bx += bw) {
      const x0 = Math.max(x, bx);
      const x1 = Math.min(x + w, bx + bw - 1.1);
      const top = Math.min(bh - 1.1, y + h - by);
      if (x1 <= x0) continue;
      p.rect(x0, by, x1 - x0, top, shade(colour, (hash(i, row + seed) - 0.5) * 0.045));
      p.rect(x0, by, x1 - x0, 0.9, rgba(shade(colour, 0.2), 0.6));
    }
}

/** The painted lower band of a wall: its colour, a bright line along the top, a kick plate at the floor, scuffs. */
export function kickBand(p: Paint, area: Box, colour: string, line: string, seed = 1) {
  const { x, y, w, h } = area;
  p.rect(x, y, w, h, colour);
  p.rect(x, y, w, 3, line);
  p.rect(x, y + 3, w, 1, "rgba(16,18,28,0.28)");
  p.rect(x, y + h - 5, w, 5, shade(colour, -0.22));
  if (!p.rich) return;
  p.rect(x, y + h - 5, w, 0.9, shade(colour, 0.16));
  p.stroke("rgba(255,255,255,0.13)", 1, (c) => {
    for (let i = 0; i < w / 70; i++) {
      const sx = x + hash(i, seed + 41) * w;
      const sy = y + h * (0.4 + hash(i, seed + 42) * 0.34);
      c.moveTo(sx, sy);
      c.lineTo(Math.min(x + w, sx + 5 + hash(i, seed + 43) * 13), sy + hash(i, seed + 44) - 0.5);
    }
  });
}

/** An I-beam column on the wall with a painted guard round its foot (`guard` paints it over the given box). */
export function wallColumn(
  p: Paint,
  x: number,
  w: number,
  top: number,
  bottom: number,
  colour: string,
  guard?: (box: Box) => void,
) {
  p.rect(x + w, top, 4, bottom - top, "rgba(20,20,34,0.2)");
  p.rect(x, top, w, bottom - top, colour);
  p.rect(x, top, w * 0.22, bottom - top, shade(colour, 0.18));
  p.rect(x + w * 0.36, top, w * 0.3, bottom - top, shade(colour, -0.16));
  p.rect(x + w * 0.86, top, w * 0.14, bottom - top, shade(colour, -0.3));
  p.box(x - 3, bottom - 5, w + 6, 5, shade(colour, -0.34), 1);
  guard?.({ x: x - 1, y: bottom - 38, w: w + 2, h: 33 });
}

/** A run of pipe with couplings and clips along a wall. */
export function wallPipe(p: Paint, x: number, y: number, w: number, d: number, colour: string, every = 150) {
  p.rect(x, y + d, w, 2.4, "rgba(16,18,28,0.2)");
  p.rect(x, y, w, d, colour);
  p.rect(x, y + d * 0.18, w, d * 0.2, shade(colour, 0.26));
  p.rect(x, y + d * 0.7, w, d * 0.3, shade(colour, -0.2));
  for (let v = x + every * 0.6; v < x + w - 6; v += every) {
    p.box(v, y - 0.8, 6, d + 1.6, shade(colour, -0.1), 1);
    p.box(v + every * 0.4, y - 3, 2.4, d + 3.6, "#59626c", 0.8);
  }
}

/** A cable tray: a perforated steel channel with a few cables lying in it. */
export function cableTray(p: Paint, x: number, y: number, w: number) {
  p.rect(x, y + 7, w, 2.6, "rgba(16,18,28,0.2)");
  for (const [i, colour] of ["#2b3038", "#c8772f", "#39434e"].entries()) p.rect(x, y + i * 1.5, w, 1.3, colour);
  p.rect(x, y + 3.6, w, 3.8, "#a3acb4");
  p.rect(x, y + 3.6, w, 1, "#ccd3d8");
  if (!p.rich) return;
  p.shape({ x, y, w, h: 8 }, "rgba(50,58,68,0.75)", (c) => {
    for (let v = x + 5; v < x + w - 6; v += 9) c.rect(v, y + 5.2, 5, 1.1);
  });
}

/**
 * The side and bottom walls seen from above: the cut top of the wall `t` thick, its lit inner edge,
 * the face's painted band as a thin line, and the shade it lays on the floor. `gaps` are openings
 * (doors, gates) as [from, to] along the wall, left alone.
 */
export function wallTop(
  p: Paint,
  side: "left" | "right" | "bottom",
  size: { width: number; height: number },
  from: number,
  t: number,
  colour: string,
  line: string,
  gaps: readonly (readonly [number, number])[] = [],
) {
  const end = side === "bottom" ? size.width : size.height;
  const runs: [number, number][] = [];
  let at = from;
  for (const [a, b] of [...gaps].sort((g, k) => g[0] - k[0])) {
    if (a > at) runs.push([at, a]);
    at = Math.max(at, b);
  }
  if (at < end) runs.push([at, end]);
  /** A strip `d` in from the outside, `w` wide, along every run. */
  const strip = (d: number, w: number, fill: string) => {
    for (const [a, b] of runs)
      if (side === "left") p.rect(d, a, w, b - a, fill);
      else if (side === "right") p.rect(size.width - d - w, a, w, b - a, fill);
      else p.rect(a, size.height - d - w, b - a, w, fill);
  };
  if (side !== "bottom") strip(t, 7, "rgba(30,24,50,0.13)");
  strip(0, t, colour);
  strip(0, t * 0.24, shade(colour, -0.2));
  strip(t * 0.62, t * 0.12, shade(colour, 0.2));
  strip(t - 3.4, 3.4, line);
  strip(t - 3.4, 0.9, "rgba(16,18,28,0.35)");
}
