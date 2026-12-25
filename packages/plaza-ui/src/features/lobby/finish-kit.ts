import type { LobbyRoomDef } from "@plaza/contracts";
import { celShade } from "./cel";
import { hash, mix, rgba, shade, snap, type Paint, type Palette, type PathPen } from "./room-art-kit";

/**
 * What the rooms' floors and walls are laid with (room-finish.ts): tiles, parquet, carpet squares,
 * stone chips, panelling, skirting and the cut walls round the room. All of it is baked into the room
 * layer once. Two rules keep it calm and cheap: tones inside one material stay within a few percent
 * of each other, and everything that repeats goes into one path per colour, not one call per piece.
 */

export type Area = { x: number; y: number; w: number; h: number };

/** Fills a path of many pieces in one go. */
const lay = (p: Paint, area: Area, colour: string, draw: (c: PathPen) => void) => p.shape(area, colour, draw);

/** The floor inside the side walls and the front wall (`shell`), for a pattern that should end whole at them. */
export const inside = (area: Area): Area => ({ x: area.x + 14, y: area.y, w: area.w - 28, h: area.h - 12 });
/** `size` stretched or squeezed a little, so whole tiles fill `span`. */
export const fit = (span: number, size: number): number => span / Math.max(1, Math.round(span / size));

/** One device pixel, or `units` rounded to whole pixels: the width of a joint. */
export const hairline = (p: Paint, units = 0.8): number => Math.max(1, Math.round(units * p.scale)) / p.scale;

/** Joint lines on a grid of `w` by `h` from the area's corner; `shift` moves every other row along. */
export function joints(p: Paint, area: Area, w: number, h: number, colour: string, units = 0.8, shift = 0) {
  const t = hairline(p, units);
  const X = (v: number) => snap(v, p.scale);
  const x1 = area.x + area.w;
  const y1 = area.y + area.h;
  lay(p, area, colour, (c) => {
    for (let y = area.y + h; y < y1; y += h) c.rect(area.x, X(y), area.w, t);
    if (!shift) {
      for (let x = area.x + w; x < x1; x += w) c.rect(X(x), area.y, t, area.h);
      return;
    }
    for (let y = area.y, row = 0; y < y1; y += h, row++)
      for (let x = area.x + w - (row % 2 ? shift : 0); x < x1; x += w) c.rect(X(x), X(y), t, Math.min(h, y1 - y));
  });
}

/**
 * Square or oblong tiles laid edge to edge: the base colour, then a share of the tiles a shade up and
 * a share a shade down, two paths in all. `shift` staggers every other row.
 */
export function tones(p: Paint, area: Area, w: number, h: number, base: string, step = 0.018, seed = 0, shift = 0) {
  const X = (v: number) => snap(v, p.scale);
  const x1 = area.x + area.w;
  const y1 = area.y + area.h;
  p.rect(area.x, area.y, area.w, area.h, base);
  for (const [lo, hi, by] of [
    [0, 0.3, step],
    [0.7, 1, -step],
  ] as const)
    lay(p, area, shade(base, by), (c) => {
      for (let y = area.y, j = 0; y < y1; y += h, j++)
        for (let x = area.x - (shift && j % 2 ? shift : 0), i = 0; x < x1; x += w, i++) {
          const v = hash(i + seed, j * 3 + seed);
          if (v < lo || v >= hi) continue;
          const left = X(Math.max(area.x, x));
          const top = X(y);
          c.rect(left, top, X(Math.min(x1, x + w)) - left, X(Math.min(y1, y + h)) - top);
        }
    });
}

/** Stone chips or rubber crumbs scattered over an area: `n` little four-sided pieces in one path. */
export function chips(p: Paint, area: Area, n: number, size: number, colour: string, seed: number) {
  lay(p, area, colour, (c) => {
    for (let i = 0; i < n; i++) {
      const x = area.x + hash(i, seed) * area.w;
      const y = area.y + hash(i, seed + 1) * area.h;
      const r = size * (0.45 + hash(i, seed + 2) * 0.55);
      const turn = hash(i, seed + 3) * 1.6;
      const k = Math.cos(turn) * r;
      const m = Math.sin(turn) * r;
      const flat = 0.55 + hash(i, seed + 4) * 0.4;
      c.moveTo(x + k, y + m);
      c.lineTo(x - m * flat, y + k * flat);
      c.lineTo(x - k * 0.9, y - m * 0.8);
      c.lineTo(x + m * flat, y - k * flat);
      c.closePath();
    }
  });
}

/**
 * Carpet squares with a looped pile, each turned a quarter from the last: the pile is a few short
 * lines a hair lighter than the wool, along on one square and across on the next.
 */
export function carpetSquares(p: Paint, area: Area, size: number, wool: string, seed = 0, step = 0.016) {
  tones(p, area, size, size, wool, step, seed);
  const x1 = area.x + area.w;
  const y1 = area.y + area.h;
  p.stroke(rgba(shade(wool, 0.16), 0.32), 0.8, (c) => {
    for (let y = area.y, j = 0; y < y1; y += size, j++)
      for (let x = area.x, i = 0; x < x1; x += size, i++)
        for (let k = 1; k < 5; k++) {
          const at = (size * k) / 5;
          const from = 4 + hash(i * 5 + k, j) * size * 0.3;
          const to = size - 4 - hash(i, j * 5 + k) * size * 0.3;
          if ((i + j) % 2) {
            if (x + at >= x1) continue;
            c.moveTo(x + at, Math.min(y1, y + from));
            c.lineTo(x + at, Math.min(y1, y + to));
          } else {
            if (y + at >= y1) continue;
            c.moveTo(Math.min(x1, x + from), y + at);
            c.lineTo(Math.min(x1, x + to), y + at);
          }
        }
  });
  joints(p, area, size, size, rgba(celShade(wool, 0.5), 0.3), 0.6);
}

/** Herringbone parquet at 45 degrees: blocks `block` wide and four times as long, in four close tones. */
export function herringbone(p: Paint, area: Area, block: number, wood: string) {
  const n = 4;
  const q = Math.SQRT1_2;
  const reach = (area.w + area.h) * q + block * n;
  const rows = Math.ceil(reach / block);
  const cy = area.y;
  // The pattern's own axes, turned 45 degrees: `u` down to the right, `v` down to the left.
  const X = (u: number, v: number) => area.x + (u - v) * q;
  const Y = (u: number, v: number) => cy + (u + v) * q;
  const each = (draw: (u: number, v: number, w: number, h: number, i: number) => void) => {
    let i = 0;
    for (let k = -rows; k <= rows; k++)
      for (let m = -Math.ceil(rows / n); m <= Math.ceil(rows / n); m++) {
        const u = (k + m * 2 * n) * block;
        for (const [bu, bv, w, h] of [
          [u, k * block, n * block, block],
          [u + n * block, (k - n + 1) * block, block, n * block],
        ] as const) {
          i++;
          const mx = X(bu + w / 2, bv + h / 2);
          const my = Y(bu + w / 2, bv + h / 2);
          const far = n * block * 0.5;
          if (mx < area.x - far || mx > area.x + area.w + far || my < area.y - far || my > area.y + area.h + far)
            continue;
          draw(bu, bv, w, h, i);
        }
      }
  };
  const trace = (c: PathPen, u: number, v: number, w: number, h: number) => {
    c.moveTo(X(u, v), Y(u, v));
    c.lineTo(X(u + w, v), Y(u + w, v));
    c.lineTo(X(u + w, v + h), Y(u + w, v + h));
    c.lineTo(X(u, v + h), Y(u, v + h));
    c.closePath();
  };
  p.rect(area.x, area.y, area.w, area.h, wood);
  // The two directions take the light a little differently, as laid parquet does.
  for (const [along, lo, hi, by] of [
    [true, 0, 0.5, 0.018],
    [true, 0.5, 1, 0.007],
    [false, 0, 0.5, -0.008],
    [false, 0.5, 1, -0.02],
  ] as const)
    lay(p, area, shade(wood, by), (c) =>
      each((u, v, w, h, i) => {
        const pick = hash(i, 7);
        if (w > h === along && pick >= lo && pick < hi) trace(c, u, v, w, h);
      }),
    );
  p.stroke(rgba(celShade(wood, 0.5), 0.42), 0.7, (c) => each((u, v, w, h) => trace(c, u, v, w, h)));
}

/** A band of another colour set into the floor, `inset` in from the walls all round, `t` wide. */
export function borderBand(p: Paint, area: Area, inset: number, t: number, colour: string) {
  const x = area.x + 14 + inset;
  const y = area.y + inset;
  const w = area.w - 28 - inset * 2;
  const h = area.h - 12 - inset * 2;
  lay(p, area, colour, (c) => {
    c.rect(x, y, w, t);
    c.rect(x, y + h - t, w, t);
    c.rect(x, y + t, t, h - t * 2);
    c.rect(x + w - t, y + t, t, h - t * 2);
  });
}

// ---------------------------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------------------------

/** The skirting board's height; walls are designed down to it. */
export const SKIRTING = 9;

/** The back wall's plain face with the ceiling's shade along its top. */
export function wallFace(p: Paint, width: number, bottom: number, face: string) {
  p.rect(0, 0, width, bottom, face);
  p.rect(0, 7, width, 3, rgba(celShade(face, 0.5), 0.34));
  p.rect(0, 10, width, 4, rgba(celShade(face, 0.5), 0.14));
}

/** A skirting board along the wall's foot: a rounded lit top, the face, a dark line at the floor. */
export function skirting(p: Paint, width: number, bottom: number, colour: string, high = SKIRTING) {
  p.rect(0, bottom - high - 1, width, 1, rgba(celShade(colour, 0.5), 0.4));
  p.rect(0, bottom - high, width, high, colour);
  p.rect(0, bottom - high, width, 1.4, shade(colour, 0.14));
  p.rect(0, bottom - high * 0.42, width, high * 0.42, celShade(colour, 0.14));
  p.rect(0, bottom - 1, width, 1, celShade(colour, 0.42));
}

/** A dado rail across the wall at `y`: a lit bead over its own thin shade. */
export function dadoRail(p: Paint, width: number, y: number, colour: string) {
  p.rect(0, y + 3, width, 1.8, rgba(celShade(colour, 0.6), 0.36));
  p.rect(0, y, width, 3, colour);
  p.rect(0, y, width, 1, shade(colour, 0.14));
}

/**
 * Framed panels in a row between `y` and `y + h`: a groove with its dark upper edge, and the field
 * inside it raised to the light. `gap` is the stile between two panels.
 */
export function framedPanels(p: Paint, width: number, y: number, h: number, wide: number, colour: string, gap = 12) {
  const n = Math.max(1, Math.round((width - 28) / wide));
  const step = (width - 28) / n;
  const area = { x: 0, y, w: width, h };
  const row =
    (inset: number, dx = 0, dy = 0) =>
    (c: PathPen) => {
      for (let i = 0; i < n; i++)
        c.rect(14 + i * step + gap / 2 + inset + dx, y + inset + dy, step - gap - inset * 2, h - inset * 2);
    };
  lay(p, area, celShade(colour, 0.3), row(0));
  lay(p, area, shade(colour, 0.12), row(0.9, 0.9, 0.9));
  lay(p, area, shade(colour, 0.03), row(2.2));
}

/** Upright boards or slats `step` apart from `y` down `h`: a dark gap and a lit edge on each. */
export function uprights(
  p: Paint,
  x0: number,
  x1: number,
  y: number,
  h: number,
  step: number,
  colour: string,
  gap = 1,
) {
  const area = { x: x0, y, w: x1 - x0, h };
  p.rect(x0, y, x1 - x0, h, colour);
  lay(p, area, shade(colour, 0.08), (c) => {
    for (let x = x0; x < x1 - 1; x += step) c.rect(x + gap, y, Math.min(1.2, step * 0.2), h);
  });
  lay(p, area, celShade(colour, 0.42), (c) => {
    for (let x = x0; x < x1; x += step) c.rect(x, y, Math.min(gap, x1 - x), h);
  });
}

/**
 * The shell round the room: the walls cut through at the top, one colour all the way round so the
 * corners join, with the lit and shaded inner edges and the soft shade the walls lay on the floor.
 */
export function shell(p: Paint, room: LobbyRoomDef, bottom: number, palette: Palette) {
  const { width, height } = room.size;
  const cap = palette.wallTrim;
  const lit = shade(cap, 0.16);
  const dark = celShade(cap, 0.34);
  // Shade on the floor: under the back wall and, thinner, down the left wall, in two soft steps.
  p.rect(14, bottom, width - 28, 6, "rgba(36,22,60,0.15)");
  p.rect(14, bottom + 6, width - 28, 7, "rgba(36,22,60,0.09)");
  p.rect(14, bottom + 13, width - 28, 6, "rgba(36,22,60,0.045)");
  p.rect(14, bottom, 6, height - bottom, "rgba(36,22,60,0.12)");
  p.rect(20, bottom, 6, height - bottom, "rgba(36,22,60,0.06)");
  p.rect(width - 18, bottom, 4, height - bottom, "rgba(36,22,60,0.06)");
  // The cut top of the four walls.
  p.rect(0, 0, width, 7, cap);
  p.rect(0, 0, 14, height, cap);
  p.rect(width - 14, 0, 14, height, cap);
  p.rect(0, height - 12, width, 12, cap);
  // Edges: the ceiling line, the left wall's shaded side, the right and front walls' lit ones.
  p.rect(12, 5.8, width - 24, 1.4, dark);
  p.rect(12, 5.8, 2, height - 17.8, dark);
  p.rect(width - 14, 5.8, 1.6, height - 17.8, lit);
  p.rect(12, height - 12, width - 24, 1.4, lit);
  p.rect(0, 0, width, 1, lit);
}

/** A tone between two colours, half way unless told otherwise. */
export const between = (a: string, b: string, t = 0.5): string => mix(a, b, t);
