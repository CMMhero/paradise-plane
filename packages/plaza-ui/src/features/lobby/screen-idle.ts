import { drawParadiseMark, MARK_H, MARK_W } from "./paradise-mark";
import { clamp01, easeOutCubic, hash1 } from "./procedural";

/**
 * A screen with nothing on: our own mark drifts over the dark glass, turns round at every edge and takes
 * another color as it does. Now and then it lands exactly in a corner, and a little paper flies.
 *
 * Where it is depends only on the clock and the size of the glass, so everybody in the room sees the same
 * bounce and the same corner. Nothing is stepped or kept.
 */

type Ctx = CanvasRenderingContext2D;
type Glass = { x: number; y: number; w: number; h: number };

/** Bright enough on near black, none of them harsh; neighbors differ clearly. */
export const IDLE_COLORS = ["#ff4d57", "#ffb347", "#ffe066", "#6fe08c", "#5fd8f5", "#8c9bff", "#e58cff"] as const;
const DARK = "#0c0e13";
/** Room units a second along each axis. */
const SPEED = 11;
/** Ways up and down before the pattern repeats: a prime, so the corners stay a rare treat. */
const ROWS = 17;
/** How long the paper of a corner hit flies. */
export const CORNER_MS = 1_700;
const PAPERS = 14;

export type Bounce = {
  /** The mark's middle, as shares (0 to 1) of the way it can go. */
  u: number;
  v: number;
  color: string;
  /** Milliseconds since it last hit a corner exactly, and which one (as `u` and `v`). */
  corner: { ms: number; u: number; v: number };
};

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/** Out and back: 0 to 1 to 0 over two crossings. */
const there = (crossings: number) => {
  const k = crossings % 2;
  return k <= 1 ? k : 2 - k;
};

const shown: Bounce = { u: 0, v: 0, color: IDLE_COLORS[0], corner: { ms: Infinity, u: 0, v: 0 } };

/**
 * The bounce at `now` for a mark that can travel `across` by `down` units. Both ways run at one speed, so it
 * moves at an even slant. The two crossing times are whole multiples of one beat, so it meets a corner exactly
 * once every `ROWS` × columns beats and never merely almost.
 */
export function bounceAt(across: number, down: number, now: number, out: Bounce = shown): Bounce {
  const wide = Math.max(1, across);
  const high = Math.max(1, down);
  let columns = Math.max(1, Math.round((wide / high) * ROWS));
  while (gcd(columns, ROWS) !== 1) columns += 1;
  const beat = (high / SPEED / ROWS) * 1_000;
  const beats = now / beat;
  const x = beats / columns;
  const y = beats / ROWS;
  out.u = there(x);
  out.v = there(y);
  // Every wall is one more color; a corner is two walls at once.
  const hits = (Math.floor(x) + Math.floor(y)) % IDLE_COLORS.length;
  out.color = IDLE_COLORS[hits]!;
  const lap = columns * ROWS;
  const laps = Math.floor(beats / lap);
  out.corner.ms = (beats - laps * lap) * beat;
  out.corner.u = there(laps * ROWS);
  out.corner.v = there(laps * columns);
  return out;
}

/** The mark's height on a glass of this size. */
const markHeight = (w: number, h: number) => Math.min(h * 0.36, w * 0.3);

/** The whole idle picture on `glass`. `still` (reduced motion): the mark rests in the middle. */
export function drawIdleScreen(ctx: Ctx, glass: Glass, now: number, still: boolean): void {
  const { x, y, w, h } = glass;
  ctx.fillStyle = DARK;
  ctx.fillRect(x, y, w, h);
  const tall = markHeight(w, h);
  const wide = (tall * MARK_W) / MARK_H;
  if (still) return drawParadiseMark(ctx, x + w / 2, y + h / 2, tall, IDLE_COLORS[0]);
  const across = w - wide;
  const down = h - tall;
  const b = bounceAt(across, down, now);
  const cx = x + wide / 2 + b.u * across;
  const cy = y + tall / 2 + b.v * down;
  // A wash of its light on the glass around it, flat like the rest of the room.
  ctx.fillStyle = b.color;
  ctx.globalAlpha = 0.07;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  const party = b.corner.ms < CORNER_MS ? b.corner.ms / CORNER_MS : null;
  // It gives a little as it lands in the corner.
  const pop = party === null ? 1 : 1 + 0.16 * Math.sin(Math.min(1, party * 3) * Math.PI) * (1 - party);
  if (party !== null) {
    const ox = x + b.corner.u * w;
    const oy = y + b.corner.v * h;
    const sx = b.corner.u > 0.5 ? -1 : 1;
    const sy = b.corner.v > 0.5 ? -1 : 1;
    const go = easeOutCubic(party);
    for (let i = 0; i < PAPERS; i++) {
      const a = ((i + 0.5) / PAPERS) * (Math.PI / 2);
      const far = go * (0.4 + hash1(i, 3) * 0.6);
      const px = ox + sx * Math.cos(a) * far * w * 0.62;
      const py = oy + sy * Math.sin(a) * far * h * 0.8 + party * party * h * 0.16;
      // Past the glass it is gone.
      if (px < x || px > x + w - 2 || py < y || py > y + h - 2) continue;
      ctx.globalAlpha = clamp01((1 - party) * 2.4);
      ctx.fillStyle = IDLE_COLORS[i % IDLE_COLORS.length]!;
      ctx.fillRect(px, py, 1.9, 1 + Math.abs(Math.sin(party * 11 + i)) * 1.1);
    }
    ctx.globalAlpha = 1;
  }
  drawParadiseMark(ctx, cx, cy, tall * pop, b.color);
}
