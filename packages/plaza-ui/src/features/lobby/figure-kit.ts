/**
 * Small drawing helpers for the character model (`figure-draw.ts`): colour maths, round limbs,
 * chunky balls for hands and shoes, the cel light (one hard shade step, no gradients), and the sprite cache that keeps the per-frame
 * cost of a figure low.
 *
 * The cache: everything about a person that does not move from frame to frame (the head with its
 * hair, face, glasses and hat; the torso with its outfit and extras) is painted once into a small
 * canvas at the screen's pixel scale and composed per frame with one `drawImage`. Only the limbs,
 * which swing, are drawn live, and they are a handful of round-capped strokes.
 */

import { onCanvasReset, releaseCanvas } from "./canvas-reset";
import { sharpStep } from "./sharp-scale";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Colour

/**
 * `hex` moved `amount` (-1 to 1) toward white or black, as hex so it can be shaded again. Darker keeps the hue:
 * the strongest channel gives up `amount` and the others go with it, never below about half, so the shade of navy
 * is a deeper navy and of red a deeper red, not black and pure red.
 */
export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  if (amount < 0) {
    const top = Math.max((n >> 16) & 255, (n >> 8) & 255, n & 255, 1);
    const k = Math.max(1 + (amount * 255) / top, 0.62 + amount * 0.4, 0);
    const d = (c: number) => Math.round(c * k);
    return `#${((d((n >> 16) & 255) << 16) | (d((n >> 8) & 255) << 8) | d(n & 255)).toString(16).padStart(6, "0")}`;
  }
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
 * The one shade step of the cel look: `hex` as it looks in the shadow side, a cool, slightly
 * deeper tone (an overlay of `CEL_INK` at `CEL_ALPHA`, worked out as a solid colour so limbs drawn
 * live match the sprites' `lightPass`).
 */
export const CEL_INK = [44, 30, 82] as const;
export const CEL_ALPHA = 0.2;
export function celShade(hex: string, k = CEL_ALPHA): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number, ink: number) => Math.round(c + (ink - c) * k);
  return `#${((f((n >> 16) & 255, CEL_INK[0]) << 16) | (f((n >> 8) & 255, CEL_INK[1]) << 8) | f(n & 255, CEL_INK[2])).toString(16).padStart(6, "0")}`;
}

/**
 * A limb: a round-capped stroke `w` wide from (x0, y0) to (x1, y1). With `cel`, a hard-edged band
 * of that (shade) colour runs down the side away from the light (the lower right), the cel look's
 * single shade step; it hugs the outline so the limb still reads as one chunky volume.
 */
export function capsule(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  fill: string,
  cel: string | null = null,
) {
  ctx.lineCap = "round";
  ctx.strokeStyle = fill;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  if (!cel) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // The side away from the light: whichever normal points down and to the right.
  const flip = ux - uy > 0 ? 1 : -1;
  const nx = -uy * flip;
  const ny = ux * flip;
  const off = w * 0.32;
  ctx.strokeStyle = cel;
  ctx.lineWidth = w * 0.36;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * off, y0 + ny * off);
  ctx.lineTo(x1 + nx * off, y1 + ny * off);
  ctx.stroke();
}

/** Where a unit ball's edge meets the lit circle (centre `x`, `y`, radius `r`), as angles on each. */
const CRESCENT = (() => {
  const [x, y, r] = [-0.32, -0.36, 1.02];
  const d = Math.hypot(x, y);
  const toLight = Math.atan2(y, x);
  const half = Math.acos((1 - r * r + d * d) / (2 * d));
  const from = toLight + half;
  const to = toLight - half + TAU;
  const onLight = (a: number) => Math.atan2(Math.sin(a) - y, Math.cos(a) - x);
  return { x, y, r, from, to, backFrom: onLight(to), backTo: onLight(from) };
})();

/**
 * A chunky ball (hand, shoe, knee): a filled ellipse and, with `cel`, its shade side as a hard
 * crescent toward the lower right.
 */
export function ball(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, cel: string | null) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  if (!cel) return;
  // The crescent is one path (out along the ball's own edge, back along the light's), not a clip:
  // every hand and knee draws one each frame, and a clip is the slowest thing a phone's GPU does here.
  const c = CRESCENT;
  ctx.fillStyle = cel;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, c.from, c.to);
  ctx.ellipse(x + rx * c.x, y + ry * c.y, rx * c.r, ry * c.r, 0, c.backFrom, c.backTo, true);
  ctx.fill();
}

/**
 * The cel light over what is already painted in a box (sprites only): everything outside the lit
 * ellipse centred at (`lx`, `ly`) with radii `rx`, `ry` takes one flat shade step, a hard edge and
 * no gradient, so hair, hats, faces and clothes share one light from the upper left. It paints
 * only where something is drawn (`source-atop`). A tall ellipse set a little left of the part and
 * reaching well above it leaves a crescent of shade hugging the right side and the bottom, the way
 * a rounded volume turns from the light, while tall hats above stay lit.
 */
export function lightPass(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  lx: number,
  ly: number,
  rx: number,
  ry = rx,
  strength = 1,
) {
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = `rgba(${CEL_INK[0]},${CEL_INK[1]},${CEL_INK[2]},${CEL_ALPHA * strength})`;
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.ellipse(lx, ly, rx, ry, 0, 0, TAU);
  ctx.fill("evenodd");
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

/** Up to here sprites are painted double and scaled down; sharper ones have pixels enough to hide a stepped edge. */
export const ROOM_SCALE = 6;

/** The resolution sprites are painted at for a pixel scale (sharp-scale.ts): never less than it is shown at. 0 means none. */
export const spriteScale = (px: number): number => sharpStep(px);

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
export function paintSprite(ref: Ctx, box: Box, scale: number, draw: (c: Ctx) => void, smooth = true): Sprite | null {
  // One spare pixel round the edge, so smoothing at the border never clips.
  const pw = Math.ceil(box.w * scale) + 2;
  const ph = Math.ceil(box.h * scale) + 2;
  const made = makeCanvas(ref, pw, ph);
  if (!made) return null;
  // Painted at double size and scaled down, once: parts drawn over each other in one clipped shape otherwise leave
  // a stair-stepped edge (hair on the skull). A large one needs no more.
  const fine = smooth && scale <= ROOM_SCALE ? makeCanvas(ref, pw * 2, ph * 2) : null;
  const c = fine?.ctx ?? made.ctx;
  const k = fine ? 2 : 1;
  c.setTransform(scale * k, 0, 0, scale * k, (1 - box.x * scale) * k, (1 - box.y * scale) * k);
  c.lineJoin = "round";
  draw(c);
  if (fine) {
    made.ctx.imageSmoothingEnabled = true;
    made.ctx.imageSmoothingQuality = "high";
    made.ctx.drawImage(fine.canvas, 0, 0, pw, ph);
  }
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
  /** When it was last drawn, ms. */
  at: number;
};

/** At most this many looks keep sprites; the least recently drawn goes first. */
export const MAX_LOOKS = 40;
/** Sprites up to this many times sharper than asked for are used as they are. */
const KEEP_SHARPER = 1.5;
/** Looks sharper than `ROOM_SCALE` weigh megabytes each: past this many, those not drawn for `STALE_MS` go. */
const MAX_SHARP = 6;
const STALE_MS = 600;
const freeSprites = (sprites: Map<number, Sprite | null>) => {
  for (const s of sprites.values()) if (s) releaseCanvas(s.canvas);
  sprites.clear();
};

/**
 * The cache entry for `key` at `scale`. A sharper scale (zoom), a much softer one or a new photo
 * drops its sprites so they repaint; past `MAX_LOOKS` entries the one drawn longest ago is dropped.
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
      look = { key, scale, photo, sprites: new Map(), model: null, used: 0, at: 0 };
      this.looks.set(key, look);
      if (scale > ROOM_SCALE) this.thin(key);
    }
    // A little sharper than needed is kept: a jump or a turn moves the scale back and forth over a step.
    if (scale > look.scale || look.scale > scale * KEEP_SHARPER) {
      look.scale = scale;
      freeSprites(look.sprites);
      if (scale > ROOM_SCALE) this.thin(key);
    }
    if (look.photo !== photo) {
      look.photo = photo;
      freeSprites(look.sprites);
    }
    look.used = ++this.tick;
    look.at = performance.now();
    return look;
  }

  clear() {
    this.looks.clear();
  }

  /** Drops the big sprites of whoever left the view. */
  private thin(keep: string) {
    const now = performance.now();
    let sharp = 0;
    for (const look of this.looks.values()) if (look.scale > ROOM_SCALE) sharp += 1;
    for (const look of this.looks.values()) {
      if (sharp <= MAX_SHARP) return;
      if (look.scale <= ROOM_SCALE || look.key === keep || now - look.at < STALE_MS) continue;
      freeSprites(look.sprites);
      this.looks.delete(look.key);
      sharp -= 1;
    }
  }

  private evict() {
    let oldest: Look<M> | null = null;
    for (const look of this.looks.values()) if (!oldest || look.used < oldest.used) oldest = look;
    if (oldest) this.looks.delete(oldest.key);
  }
}
