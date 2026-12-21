/**
 * Small drawing helpers for the character model (`figure-draw.ts`): colour maths, round limbs,
 * soft balls for hands and shoes, a lighting pass, and the sprite cache that keeps the per-frame
 * cost of a smooth, gradient-shaded figure low.
 *
 * The cache: everything about a person that does not move from frame to frame (the head with its
 * hair, face, glasses and hat; the torso with its outfit and extras) is painted once into a small
 * canvas at the screen's pixel scale and composed per frame with one `drawImage`. Only the limbs,
 * which swing, are drawn live, and they are a handful of round-capped strokes.
 */

import { onCanvasReset } from "./canvas-reset";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Colour

/** `hex` moved `amount` (-1 to 1) toward white or black, as hex so it can be shaded again. */
export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amount * 255)));
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}

/** `hex` moved `amount` of the way to white, as hex so it can be shaded again. */
export function lighten(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(c + (255 - c) * amount);
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, "0")}`;
}

/** Perceived lightness of a hex colour, 0 to 1. */
export function lum(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/** `hex` as an `rgba()` string with alpha `a`. */
export function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------------------------------------------------------------------------------------------
// Shapes

/**
 * A limb: a round-capped stroke `w` wide from (x0, y0) to (x1, y1). With `light`, a thin streak
 * runs down its lit (upper left) side, kept inside the ends so it never pokes out.
 */
export function capsule(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  fill: string,
  light: string | null = null,
) {
  ctx.lineCap = "round";
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  if (!light) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // The side facing the light: whichever normal points up and to the left.
  const flip = ux - uy > 0 ? -1 : 1;
  const nx = -uy * flip;
  const ny = ux * flip;
  const off = w * 0.22;
  const trim = Math.min(len * 0.3, w * 0.35);
  ctx.strokeStyle = light;
  ctx.lineWidth = w * 0.28;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * off + ux * trim, y0 + ny * off + uy * trim);
  ctx.lineTo(x1 + nx * off - ux * trim, y1 + ny * off - uy * trim);
  ctx.stroke();
}

/** A soft ball (hand, shoe, knee): a filled ellipse with a small highlight high on its left. */
export function ball(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, light: string | null) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  if (!light) return;
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.32, y - ry * 0.38, rx * 0.42, ry * 0.3, 0, 0, TAU);
  ctx.fill();
}

/**
 * Light over what is already painted in a box (sprites only: it uses gradients): a soft highlight
 * toward the upper left at (`lx`, `ly`) and a little shade falling toward the bottom right. It
 * paints only where something is drawn (`source-atop`), so hair, hats and clothes share one light.
 */
export function lightPass(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  lx: number,
  ly: number,
  radius: number,
  strength = 1,
) {
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  const hi = ctx.createRadialGradient(lx, ly, 0, lx, ly, radius);
  hi.addColorStop(0, `rgba(255,250,240,${0.26 * strength})`);
  hi.addColorStop(0.55, "rgba(255,250,240,0)");
  ctx.fillStyle = hi;
  ctx.fillRect(x, y, w, h);
  const lo = ctx.createRadialGradient(lx, ly, radius * 0.5, lx, ly, radius * 1.9);
  lo.addColorStop(0, "rgba(24,12,36,0)");
  lo.addColorStop(1, `rgba(24,12,36,${0.3 * strength})`);
  ctx.fillStyle = lo;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Sprites

/** A painted part in figure units: drawn at (x, y), w by h. */
export type Sprite = { canvas: CanvasImageSource; x: number; y: number; w: number; h: number };
export type Box = { x: number; y: number; w: number; h: number };

/** Device pixels per figure unit under the current transform; 0 when it cannot be read (test fakes). */
export function pixelScale(ctx: Ctx): number {
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  if (!m || typeof m.a !== "number") return 0;
  return Math.sqrt(m.a * m.a + m.b * m.b);
}

/** The resolution sprites are painted at for a pixel scale: half steps (rounded up), 1 to 6. 0 means none. */
export function spriteScale(px: number): number {
  if (!(px > 0)) return 0;
  return Math.min(6, Math.max(1, Math.ceil(px * 2) / 2));
}

/** False once a canvas could not be made, so the figure stops asking and draws everything live. */
let canMake = true;
// After a GPU reset (canvas-reset.ts), canvases may be made again.
onCanvasReset(() => {
  canMake = true;
});

function makeCanvas(ref: Ctx, w: number, h: number): { canvas: CanvasImageSource; ctx: Ctx } | null {
  if (!canMake) return null;
  if (typeof OffscreenCanvas === "function") {
    const canvas = new OffscreenCanvas(w, h);
    const c = canvas.getContext("2d") as unknown as Ctx | null;
    if (c) return { canvas, ctx: c };
  }
  const doc = (ref.canvas as HTMLCanvasElement | undefined)?.ownerDocument;
  const canvas = typeof doc?.createElement === "function" ? doc.createElement("canvas") : null;
  const c = canvas?.getContext("2d") ?? null;
  if (!canvas || !c) {
    canMake = false;
    return null;
  }
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: c };
}

/** Paints `draw` (in figure units) into a new sprite covering `box` at `scale` px per unit; null if no canvas. */
export function paintSprite(ref: Ctx, box: Box, scale: number, draw: (c: Ctx) => void): Sprite | null {
  // One spare pixel round the edge, so smoothing at the border never clips.
  const pw = Math.ceil(box.w * scale) + 2;
  const ph = Math.ceil(box.h * scale) + 2;
  const made = makeCanvas(ref, pw, ph);
  if (!made) return null;
  const c = made.ctx;
  c.setTransform(scale, 0, 0, scale, 1 - box.x * scale, 1 - box.y * scale);
  c.lineJoin = "round";
  draw(c);
  return { canvas: made.canvas, x: box.x - 1 / scale, y: box.y - 1 / scale, w: pw / scale, h: ph / scale };
}

/** Draws a sprite at its place, smoothed (the room art turns smoothing off; cheaper than save/restore). */
export function drawSprite(ctx: Ctx, s: Sprite, dy = 0) {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(s.canvas, s.x, s.y + dy, s.w, s.h);
  ctx.imageSmoothingEnabled = smooth;
}

/** One cached look: its sprites by slot at one scale, and whatever else the figure keeps per look. */
export type Look<M> = {
  key: string;
  scale: number;
  /** The photo the head sprites were painted with, so a photo that loads later repaints them. */
  photo: unknown;
  sprites: Map<number, Sprite | null>;
  model: M | null;
  used: number;
};

/** At most this many looks keep sprites; the least recently drawn goes first. */
export const MAX_LOOKS = 40;

/**
 * The cache entry for `key` at `scale`. A new scale (zoom) or a new photo drops its sprites so
 * they repaint sharp; past `MAX_LOOKS` entries the one drawn longest ago is dropped.
 */
export class LookCache<M> {
  private looks = new Map<string, Look<M>>();
  private tick = 0;

  get size() {
    return this.looks.size;
  }

  get(key: string, scale: number, photo: unknown): Look<M> {
    let look = this.looks.get(key);
    if (!look) {
      if (this.looks.size >= MAX_LOOKS) this.evict();
      look = { key, scale, photo, sprites: new Map(), model: null, used: 0 };
      this.looks.set(key, look);
    }
    if (look.scale !== scale) {
      look.scale = scale;
      look.sprites.clear();
    }
    if (look.photo !== photo) {
      look.photo = photo;
      look.sprites.clear();
    }
    look.used = ++this.tick;
    return look;
  }

  clear() {
    this.looks.clear();
  }

  private evict() {
    let oldest: Look<M> | null = null;
    for (const look of this.looks.values()) if (!oldest || look.used < oldest.used) oldest = look;
    if (oldest) this.looks.delete(oldest.key);
  }
}
