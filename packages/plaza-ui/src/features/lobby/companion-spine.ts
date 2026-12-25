import { clamp01, lerp, smoothstep } from "./procedural";

/**
 * The snake's body. Its head swings from side to side as it goes, and every point of the body follows
 * the way the head went, as a real one does: the wave stays where it was laid on the floor and the body
 * slides along it lengthways, never across. At rest it winds itself up into a coil with its head on top.
 */

export const LINKS = 22;
/** Length from head to tail, room units at the usual size, and how far apart the laid points are. */
const LENGTH = 36;
const LAID = 1.5;
const RING = 48;
const TAU = Math.PI * 2;

export type Spine = {
  x: Float32Array;
  y: Float32Array;
  /** Points laid so far, and how far the head is past the last one. */
  n: number;
  /** The head: where, and where in its swing. */
  hx: number;
  hy: number;
  swing: number;
  /** 0 stretched out along its way .. 1 coiled. */
  coil: number;
};
export const createSpine = (): Spine => ({
  x: new Float32Array(RING),
  y: new Float32Array(RING),
  n: 0,
  hx: 0,
  hy: 0,
  swing: 0,
  coil: 1,
});

/** Laid out behind (x, y), pointing along `side`. */
export function restSpine(s: Spine, x: number, y: number, side: number): void {
  s.n = RING;
  s.swing = 0;
  s.coil = 1;
  s.hx = x;
  s.hy = y;
  for (let i = 0; i < RING; i++) {
    const back = (RING - 1 - i) * LAID;
    s.x[i] = x - side * back;
    s.y[i] = y + Math.sin(back / 5) * 1.6;
  }
}

function lay(s: Spine, x: number, y: number) {
  s.x[s.n % RING] = x;
  s.y[s.n % RING] = y;
  s.n++;
}

/**
 * Its body moved from (x0, y0) to (x1, y1) at `pace` (0..1 of its owner's). `rest` 0..1 is how settled it
 * is, `dt` seconds.
 */
export function slither(
  s: Spine,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  pace: number,
  rest: number,
  size: number,
  dt: number,
): void {
  const d = Math.hypot(x1 - x0, y1 - y0);
  s.coil += (rest - s.coil) * (1 - Math.exp(-dt * (rest > s.coil ? 2.6 : 9)));
  if (d < 1e-4) return;
  const ux = (x1 - x0) / d;
  const uy = (y1 - y0) / d;
  const wave = lerp(17, 36, smoothstep(pace)) * size;
  const wide = lerp(2.4, 4.6, pace) * size;
  const steps = Math.max(1, Math.ceil(d / 1.5));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    s.swing += d / steps / wave;
    const side = Math.sin(s.swing * TAU) * wide;
    // Across its way; up and down the floor that shows at a slant.
    s.hx = x0 + (x1 - x0) * k - uy * side;
    s.hy = y0 + (y1 - y0) * k + ux * side * 0.6;
    for (let guard = 0; guard < 6; guard++) {
      const j = (s.n - 1) % RING;
      const gx = s.hx - s.x[j]!;
      const gy = s.hy - s.y[j]!;
      const gap = Math.hypot(gx, gy);
      if (gap < LAID * size) break;
      const f = (LAID * size) / gap;
      lay(s, s.x[j]! + gx * f, s.y[j]! + gy * f);
    }
  }
  if (s.n > 1e6) s.n = (s.n % RING) + RING;
}

const from = { x: 0, y: 0 };
/** The point `back` links behind the head on the way it came. */
function laidAt(s: Spine, back: number): { x: number; y: number } {
  if (back <= 0) {
    from.x = s.hx;
    from.y = s.hy;
    return from;
  }
  const at = Math.min(RING - 2, back - 1);
  const i = Math.floor(at);
  const f = at - i;
  const a = (s.n - 1 - i + RING * 4) % RING;
  const b = (s.n - 2 - i + RING * 4) % RING;
  from.x = lerp(s.x[a]!, s.x[b]!, f);
  from.y = lerp(s.y[a]!, s.y[b]!, f);
  return from;
}

/**
 * Writes the body into `out` (x, y per link, head first), in the pet's own units about (x, y) and mirrored
 * by `m`. `high` lifts the head of a coil, `t` breathes in it.
 */
export function spineInto(
  s: Spine,
  x: number,
  y: number,
  m: number,
  size: number,
  high: number,
  breath: number,
  out: Float32Array,
): void {
  const c = smoothstep(s.coil);
  for (let i = 0; i < LINKS; i++) {
    const k = i / (LINKS - 1);
    const p = laidAt(s, (k * LENGTH) / LAID);
    const lx = (m * (p.x - x)) / size;
    const ly = (p.y - y) / size;
    // The coil: its tail round the outside on the floor, winding in and up to the neck.
    const turn = 0.5 + k * TAU * 2.1;
    const r = lerp(2.6, 6.2, smoothstep(k * 1.3)) * (1 + breath * 0.012);
    const up = lerp(4.4, 0, clamp01(k * 1.5));
    let cx = Math.cos(turn) * r;
    let cy = Math.sin(turn) * r * 0.46 - up - 1.6;
    if (i < 5) {
      // The neck, up out of it in an S.
      const n = i / 5;
      cx = lerp(3.6, cx, smoothstep(n));
      cy = lerp(-6.4 - high * 3.4, cy, n);
    }
    out[i * 2] = lerp(lx, cx, c);
    out[i * 2 + 1] = lerp(ly, cy, c);
  }
}
