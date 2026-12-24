/**
 * The world's cel look, shared by every painter outside the figure: flat bright colour, one
 * hard-edged shade step on the side away from a single light at the upper left, chunky rounded
 * volumes, no soft gradients, gloss or grain. The figure model uses the same light and shade tone
 * (`celShade` in figure-kit.ts), so people and the room they stand in read as one world.
 *
 * Two kinds of helper:
 *
 * - colour: `celShade` (the shade side of a colour) and `celPair`, which turns a painter fill (a
 *   colour or a gradient's stops) into the lit and shade colours of one step, or into hard bands
 *   when the stops are different colours rather than one colour lit and shaded;
 * - raw canvas shapes for the live layers (critters, pets, vehicles, aquarium): `celBox`,
 *   `celOval`, `celPath` paint a flat body and its hard shade rim; `celShadow` a soft contact
 *   shadow and what the room's light casts (light-cast.ts); `celPool` a two-step pool of light. Each is two or three plain fills, cheap per frame.
 */

import { CEL_ALPHA, CEL_INK, celShade } from "./figure-kit";
import { castBelow, softOval } from "./light-cast";

export { celShade };

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const isHex = (colour: string): boolean => /^#[0-9a-f]{6}$/i.test(colour);
const rgbOf = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (r: number, g: number, b: number) =>
  `#${((Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).padStart(6, "0")}`;

/** Blends two hex colours, `t` 0 (all `a`) to 1 (all `b`). */
function mixHex(a: string, b: string, t: number): string {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

/** The shade-step tone as a translucent overlay, for shading over what is already painted. */
export const CEL_OVERLAY = `rgba(${CEL_INK[0]},${CEL_INK[1]},${CEL_INK[2]},${CEL_ALPHA})`;

/** A hard contact shadow: the same cool ink, flat. */
export const CEL_CONTACT = (a = 0.2): string => `rgba(${CEL_INK[0] - 14},${CEL_INK[1] - 10},${CEL_INK[2] - 30},${a})`;

/**
 * True when two hex colours are one colour lit and shaded (their hue balance is close), false
 * when they are different colours (a sky over a sunset, a two-tone sign).
 */
export function sameFamily(a: string, b: string): boolean {
  const [r1, g1, b1] = rgbOf(a);
  const [r2, g2, b2] = rgbOf(b);
  const dc = Math.abs(r1 - g1 - (r2 - g2)) + Math.abs(g1 - b1 - (g2 - b2));
  return dc < 70;
}

/** What a fill becomes in the cel look. */
export type CelFill =
  /** One flat colour with a hard shade step (`dark`), or none (`dark` null: keep it flat). */
  | { kind: "step"; lit: string; dark: string | null }
  /** Hard bands of colour, in order, equal shares of the box. */
  | { kind: "bands"; bands: readonly string[] };

/**
 * A colour or a gradient's stops as the cel look paints it. A hex colour or a gradient of one
 * colour lit and shaded becomes one flat lit colour and its shade step; stops of different
 * colours (or translucent ones) become hard bands, never a blend.
 */
export function celPair(stops: readonly string[]): CelFill {
  if (stops.length === 0) return { kind: "step", lit: "#000000", dark: null };
  if (stops.length === 1) {
    const only = stops[0]!;
    return isHex(only) ? { kind: "step", lit: only, dark: celShade(only) } : { kind: "step", lit: only, dark: null };
  }
  const first = stops[0]!;
  const last = stops[stops.length - 1]!;
  if (!stops.every(isHex) || !sameFamily(first, last)) {
    // At most two bands: one hard step even for a three-stop picture.
    const bands = stops.length > 2 ? [stops[0]!, stops[stops.length - 1]!] : [...stops];
    return { kind: "bands", bands };
  }
  const lit = stops.length >= 3 ? stops[Math.floor((stops.length - 1) / 2)]! : mixHex(first, last, 0.3);
  return { kind: "step", lit, dark: celShade(mixHex(lit, last, 0.45)) };
}

/** How far the shade rim reaches into a w by h volume: a bottom band and a thinner right side. */
export function rimOf(w: number, h: number, across = false): { sx: number; sy: number } {
  if (across) return { sx: Math.min(w * 0.3, 9), sy: Math.min(h * 0.1, 2.5) };
  return { sx: Math.min(w * 0.12, 4), sy: Math.min(h * 0.24, 7) };
}

/** A rounded box: flat `fill`, with its shade rim (right and bottom) in `dark` (default `celShade`). */
export function celBox(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  dark: string | null = isHex(fill) ? celShade(fill) : null,
) {
  if (w <= 0 || h <= 0) return;
  const rr = Math.min(r, w / 2, h / 2);
  ctx.fillStyle = dark ?? fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rr);
  ctx.fill();
  if (!dark) return;
  const { sx, sy } = rimOf(w, h);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w - sx, h - sy, Math.min(rr, (w - sx) / 2, (h - sy) / 2));
  ctx.fill();
}

/** An oval body: flat `fill` with a hard shade crescent on the lower right. */
export function celOval(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  rot = 0,
  dark: string | null = isHex(fill) ? celShade(fill) : null,
) {
  ctx.fillStyle = dark ?? fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
  if (!dark || rx < 1 || ry < 1) return;
  const k = 0.16;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x - rx * k * 0.6, y - ry * k, rx * (1 - k * 0.6), ry * (1 - k), rot, 0, TAU);
  ctx.fill();
}

/**
 * Any path: flat `fill`, then the shade rim where the path, nudged up and left by (`sx`, `sy`),
 * no longer covers it. `trace` adds the path (no beginPath needed).
 */
export function celPath(ctx: Ctx, trace: (c: Ctx) => void, fill: string, sx: number, sy: number, dark?: string | null) {
  const shadeColour = dark === undefined ? (isHex(fill) ? celShade(fill) : null) : dark;
  ctx.fillStyle = shadeColour ?? fill;
  ctx.beginPath();
  trace(ctx);
  ctx.fill();
  if (!shadeColour) return;
  ctx.save();
  ctx.clip();
  ctx.translate(-sx, -sy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  trace(ctx);
  ctx.fill();
  ctx.restore();
}

/**
 * The shadow under something standing at (x, y): a soft contact shade, and the shadow the room's
 * light throws from something `h` tall (default: about as tall as it is wide), `lift` off the floor.
 */
export function celShadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.2, h = rx * 1.8, lift = 0) {
  if (h > 0) castBelow(ctx, x, y, rx, h, lift);
  softOval(ctx, x, y, rx, ry, a * 1.25);
}

/** A pool of light in two hard steps (outer faint, inner brighter), added with `screen`. */
export function celPool(ctx: Ctx, x: number, y: number, r: number, colour: string, a: number, squash = 1) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.translate(x, y);
  ctx.scale(1, squash);
  const [cr, cg, cb] = isHex(colour) ? rgbOf(colour) : [255, 230, 180];
  ctx.fillStyle = `rgba(${cr},${cg},${cb},${a * 0.4})`;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = `rgba(${cr},${cg},${cb},${a * 0.5})`;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}
