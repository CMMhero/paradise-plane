/**
 * The pixel side of a thing's outline (thing-outline.ts): from the thing painted alone on a clear
 * canvas to which pixels are it, and to a line round it. Pure, on plain arrays, so it is tested
 * without a canvas.
 */

/** Alpha of a pixel that is half the thing: less is a shadow, a glow or the far side of a soft edge. */
export const SOLID = 160;
/** Alpha to coverage: steeper than the painter's soft edge, so shadows are 0 and the edge stays smooth. */
const RAMP = 100;
const coverOf = (alpha: number) => Math.min(1, Math.max(0, (alpha - SOLID) / RAMP + 0.5));

/** A blob smaller than this share of the biggest is a drip or a spark, not a part. */
const SPECK = 0.03;

export type Box = { x: number; y: number; w: number; h: number };
/** What is the thing on a `w` by `h` picture: `part` its own pixels, `area` those with the holes in it. */
export type Body = { w: number; h: number; part: Uint8Array; area: Uint8Array; bounds: Box; whole: boolean };

/**
 * Finds the thing in `rgba`. Solid pixels at most `join` apart are one blob (the leaflets of a frond). Every blob that reaches into `box` (the thing's own place, in
 * pixels) belongs to it; one beside it is a neighbour its painter drew too, a rising note, a
 * floating word. Null when nothing is solid there.
 */
export function bodyOf(rgba: ArrayLike<number>, w: number, h: number, box: Box, join = 1, least = 0): Body | null {
  const solid = (i: number) => rgba[i * 4 + 3]! >= SOLID;
  const label = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  const sizes = [0];
  const reaches = [false];
  for (let start = 0; start < label.length; start++) {
    if (label[start] !== 0 || !solid(start)) continue;
    const id = sizes.length;
    let top = 0;
    let size = 0;
    let inside = false;
    stack[top++] = start;
    label[start] = id;
    while (top > 0) {
      const i = stack[--top]!;
      const x = i % w;
      const y = (i - x) / w;
      size += 1;
      if (x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h) inside = true;
      // Only an edge pixel has to look across a gap.
      const edge =
        x === 0 ||
        y === 0 ||
        x === w - 1 ||
        y === h - 1 ||
        !solid(i - 1) ||
        !solid(i + 1) ||
        !solid(i - w) ||
        !solid(i + w);
      const r = edge ? join : 1;
      for (let ny = Math.max(0, y - r); ny <= Math.min(h - 1, y + r); ny++)
        for (let nx = Math.max(0, x - r); nx <= Math.min(w - 1, x + r); nx++) {
          const n = ny * w + nx;
          if (label[n] === 0 && solid(n)) {
            label[n] = id;
            stack[top++] = n;
          }
        }
    }
    sizes.push(size);
    reaches.push(inside);
  }
  const biggest = Math.max(0, ...sizes.filter((_, id) => reaches[id]));
  if (biggest === 0) return null;
  const mine = sizes.map((size, id) => reaches[id]! && (size === biggest || size >= Math.max(least, biggest * SPECK)));
  const part = new Uint8Array(w * h);
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let i = 0; i < part.length; i++) {
    if (!mine[label[i]!]) continue;
    part[i] = 1;
    const x = i % w;
    const y = (i - x) / w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const area = spanned(part, w, h);
  const bounds = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  return { w, h, part, area, bounds, whole: mine.every((yes, id) => id === 0 || yes) };
}

/** `part` and the gaps in it: a pixel with the thing on both sides and over and under it (the space in a frame). */
function spanned(part: Uint8Array, w: number, h: number): Uint8Array {
  const top = new Int32Array(w).fill(h);
  const bottom = new Int32Array(w).fill(-1);
  for (let i = 0; i < part.length; i++)
    if (part[i]) {
      const x = i % w;
      const y = (i - x) / w;
      if (y < top[x]!) top[x] = y;
      bottom[x] = y;
    }
  const area = Uint8Array.from(part);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let left = 0;
    while (left < w && !part[row + left]) left++;
    let right = w - 1;
    while (right > left && !part[row + right]) right--;
    for (let x = left; x < right; x++) if (y > top[x]! && y < bottom[x]!) area[row + x] = 1;
  }
  return area;
}

/** Pixels from `p` to the nearest of `area`, 0 on it, or null past `max`. */
export function gapTo({ w, h, area }: Pick<Body, "w" | "h" | "area">, px: number, py: number, max: number) {
  let best = max * max;
  let found = false;
  for (let y = Math.max(0, Math.floor(py - max)); y <= Math.min(h - 1, py + max); y++)
    for (let x = Math.max(0, Math.floor(px - max)); x <= Math.min(w - 1, px + max); x++) {
      if (!area[y * w + x]) continue;
      // To the pixel's own square, so anywhere on it is 0.
      const dx = Math.max(x - px, 0, px - x - 1);
      const dy = Math.max(y - py, 0, py - y - 1);
      const d = dx * dx + dy * dy;
      if (d === 0) return 0;
      if (d <= best) {
        best = d;
        found = true;
      }
    }
  return found ? Math.sqrt(best) : null;
}

/** A number that changes when the shape in `rgba` does (its edge to an eighth of a pixel), not when its colours do. */
export function shapeHash(rgba: ArrayLike<number>): number {
  let hash = 2166136261;
  for (let i = 3; i < rgba.length; i += 4) {
    const a = rgba[i]!;
    hash = Math.imul(hash ^ (a < 96 ? 0 : 1 + (a >> 5)), 16777619);
  }
  return hash;
}

type Disc = { dx: Int16Array; dy: Int16Array; d: Float32Array; reach: number };
const discs = new Map<number, Disc>();
/** Every offset within `reach` pixels. */
function discOf(reach: number): Disc {
  let disc = discs.get(reach);
  if (!disc) {
    const dx: number[] = [];
    const dy: number[] = [];
    const d: number[] = [];
    for (let y = -reach; y <= reach; y++)
      for (let x = -reach; x <= reach; x++) {
        const far = Math.hypot(x, y);
        if (far > reach) continue;
        dx.push(x);
        dy.push(y);
        d.push(far);
      }
    discs.set(reach, (disc = { dx: Int16Array.from(dx), dy: Int16Array.from(dy), d: Float32Array.from(d), reach }));
  }
  return disc;
}

/**
 * Distance of every pixel within `reach` to where `cover` crosses a half, from the pixels of `inside`; Infinity further off. Only the crossing's own pixels spread, so the cost goes with the
 * length of the edge and not with the size of the picture.
 */
function distances(cover: Float32Array, w: number, h: number, reach: number, inside: Uint8Array) {
  const out = new Float32Array(cover.length).fill(Infinity);
  const { dx, dy, d } = discOf(reach);
  const steps = [-1, 1, -w, w];
  for (let i = 0; i < cover.length; i++) {
    if (inside[i] === 0) continue;
    // Deep inside: no edge here. (Past the picture's ends reads undefined, which is not 1.)
    if (inside[i - 1] === 1 && inside[i + 1] === 1 && inside[i - w] === 1 && inside[i + w] === 1) continue;
    const x = i % w;
    const y = (i - x) / w;
    // How far past this pixel's middle the edge runs, by the nearest crossing.
    let past = Infinity;
    for (let s = 0; s < 4; s++) {
      if ((s === 0 && x === 0) || (s === 1 && x === w - 1) || (s === 2 && y === 0) || (s === 3 && y === h - 1))
        continue;
      const n = i + steps[s]!;
      if (inside[n] === 1) continue;
      const step = Math.abs(cover[i]! - cover[n]!);
      past = Math.min(past, step < 1e-3 ? 0.5 : Math.min(1, Math.abs(cover[i]! - 0.5) / step));
    }
    if (past === Infinity) continue;
    for (let j = 0; j < d.length; j++) {
      const nx = x + dx[j]!;
      const ny = y + dy[j]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      const far = d[j]! - past;
      if (far < out[n]!) out[n] = far;
    }
  }
  return out;
}

/** Marks what is reachable from the picture's border over pixels less than half covered. */
function outsideOf(cover: Float32Array, w: number, h: number): Uint8Array {
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let top = 0;
  const visit = (i: number) => {
    if (seen[i] === 1 || cover[i]! >= 0.5) return;
    seen[i] = 1;
    stack[top++] = i;
  };
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (top > 0) {
    const i = stack[--top]!;
    const x = i % w;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
  return seen;
}

type Rgb = readonly [number, number, number];
export type Line = {
  /** The coloured line and the pale one outside it, in pixels. */
  line: number;
  halo: number;
  colour: Rgb;
};

/**
 * Turns `rgba` (the thing alone) into its outline, in place: `line` pixels of `colour` along its
 * outer edge and `halo` pale ones outside that, the same width all the way. The thing itself, holes
 * in it and slits too narrow for two lines stay clear. `mine` leaves out pixels that are not the thing.
 */
export function outlinePixels(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  { line, halo, colour }: Line,
  mine?: (x: number, y: number) => boolean,
): void {
  const width = line + halo;
  const cover = new Float32Array(w * h);
  const body = new Uint8Array(w * h);
  for (let i = 0; i < cover.length; i++) {
    const alpha = rgba[i * 4 + 3]!;
    if (alpha === 0) continue;
    const c = coverOf(alpha);
    if (c === 0 || (mine && !mine(i % w, Math.floor(i / w)))) continue;
    cover[i] = c;
    if (c >= 0.5) body[i] = 1;
  }
  const reach = Math.ceil(width) + 2;
  const off = distances(cover, w, h, reach, body);
  // The thing grown by the line's width: the outline is the rim of that, so it bridges slits.
  const grown = cover;
  for (let i = 0; i < grown.length; i++)
    if (grown[i]! < 0.5) grown[i] = Math.min(1, Math.max(0, width - off[i]! + 0.5));
    else grown[i] = 1;
  const out = outsideOf(grown, w, h);
  const deep = distances(grown, w, h, reach, out);
  for (let i = 0; i < grown.length; i++) {
    const at = i * 4;
    const t = out[i] ? 0 : deep[i]!;
    // Both edges soft: the outer one by how far the line covers it, the inner one by its depth.
    const alpha = grown[i]! * Math.min(1, Math.max(0, width - t + 0.5));
    const pale = 1 - Math.min(1, Math.max(0, t - halo + 0.5));
    for (let c = 0; c < 3; c++) rgba[at + c] = colour[c]! + (255 - colour[c]!) * pale;
    rgba[at + 3] = Math.round(alpha * 255);
  }
}
