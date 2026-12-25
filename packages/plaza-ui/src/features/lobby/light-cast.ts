import { onCanvasReset } from "./canvas-reset";
import { FAINT, lampCast, sunAt, type Cast, type Lamp, type Pane, type Sun } from "./light";

/**
 * The shadows of whatever moves: people, pets, critters, vehicles, things in the air. Every live
 * contact shadow in the lobby comes through `softOval` and `castBelow`, so one place decides how
 * they look. Shapes are two small sprites painted once and stretched: a soft dot and a soft
 * standing figure. Per shadow that is a `drawImage` or two; no gradient, blur or path is made per
 * frame, bar the clip that keeps a sun shadow inside its patch of light.
 *
 * light-frame.ts tells this module about the room's light at the start of each frame (`setLight`).
 * Anything drawn elsewhere (previews, photo booth, sprites) has no light set and gets the plain
 * contact shadow only.
 */

type Ctx = CanvasRenderingContext2D;

export type FrameLight = {
  ctx: Ctx;
  /** Device pixels per room unit and the camera's corner, to find where on the floor a drawing is. */
  k: number;
  x: number;
  y: number;
  outdoor: boolean;
  sun: Sun;
  /** The sun after the blinds, 0 to 1. */
  sunLevel: number;
  panes: readonly Pane[];
  /** Their patches on the floor under this sun (`patchOf`). */
  patches: readonly (readonly number[])[];
  /** Where the window wall meets the floor. */
  floor: number;
  lamps: readonly Lamp[];
  /** How lit the ceiling lights are: 0 switched off to 1. */
  ceiling: number;
  /** A slow device: only the cheapest shadow. */
  lite: boolean;
};

let light: FrameLight | null = null;
export const setLight = (next: FrameLight | null): void => {
  light = next;
};

const NO_LAMPS: readonly Lamp[] = [];
/** The room's lamps this frame, and how much sun falls on (x, y), 0..1 (what is near them cares: a snowman, a bat). */
export const lampsNow = (): readonly Lamp[] => light?.lamps ?? NO_LAMPS;
export const sunnyAt = (x: number, y: number): number =>
  !light || light.sunLevel <= 0
    ? 0
    : (light.outdoor ? 1 : sunAt(light.panes, light.floor, light.sun, x, y)) * light.sunLevel;

/** The cool ink all shadows share. */
const INK = "30,20,58";
const DOT_PX = 64;
const MAN = { w: 48, h: 72 } as const;

type Sprites = { dot: HTMLCanvasElement; man: HTMLCanvasElement; glow: HTMLCanvasElement };
let sprites: Sprites | null | undefined;
onCanvasReset(() => {
  sprites = undefined;
});

function painted(w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c || typeof c.createRadialGradient !== "function") return null;
  paint(c);
  return canvas;
}

const dotOf = (colour: string, mid: number) =>
  painted(DOT_PX, DOT_PX, (c) => {
    const half = DOT_PX / 2;
    const g = c.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, `rgba(${colour},1)`);
    g.addColorStop(mid, `rgba(${colour},0.86)`);
    g.addColorStop(0.8, `rgba(${colour},0.26)`);
    g.addColorStop(1, `rgba(${colour},0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, DOT_PX, DOT_PX);
  });

/** Someone standing, feet at the bottom edge: a big head on a compact body, soft all round. */
const manOf = (colour: string) => {
  // Painted small, then scaled up smoothly: soft edges without a blur.
  const small = painted(16, 24, (c) => {
    c.fillStyle = `rgb(${colour})`;
    c.beginPath();
    c.arc(8, 8, 5.6, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.roundRect(4, 11.5, 8, 11.5, 3);
    c.fill();
  });
  return small && painted(MAN.w, MAN.h, (c) => c.drawImage(small, 0, 0, MAN.w, MAN.h));
};

function getSprites(): Sprites | null {
  if (sprites !== undefined) return sprites;
  const dot = dotOf(INK, 0.45);
  const glow = manOf("255,236,196");
  const man = manOf(INK);
  return (sprites = dot && man && glow ? { dot, man, glow } : null);
}

/** The soft shadow sprite, for the still layers (light-bake.ts). Null without a canvas. */
export const softDot = (): HTMLCanvasElement | null => getSprites()?.dot ?? null;

/** A soft oval of shade where something meets the floor, `a` at its middle. A flat oval without a canvas. */
export function softOval(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number): void {
  const s = getSprites();
  if (!s) {
    ctx.fillStyle = `rgba(${INK},${a * 0.8})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const alpha = ctx.globalAlpha;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.globalAlpha = alpha * Math.min(1, a);
  ctx.imageSmoothingEnabled = true;
  // The sprite fades out over its rim, so it is drawn a little wider than the hard oval was.
  ctx.drawImage(s.dot, x - rx * 1.2, y - ry * 1.25, rx * 2.4, ry * 2.5);
  ctx.imageSmoothingEnabled = smooth;
  ctx.globalAlpha = alpha;
}

const cast: Cast = { x: 0, y: 0, strength: 0 };
/** How dark a full shadow is: under a lamp, and in the sun. */
const LAMP_SHADE = 0.32;
const SUN_SHADE = 0.34;
/** In a window's patch it only takes the light away again: no darker than the floor beside it. */
const PATCH_SHADE = 0.2;
/** The floor is seen at a slant: a round thing's shadow is an oval this flat. */
const SQUASH = 0.5;

/** A soft shadow from the feet at (`x`, `y`) out along `vx`, `vy`; a round blob when they are 0, so it never flips. */
function streak(ctx: Ctx, dot: HTMLCanvasElement, x: number, y: number, r: number, vx: number, vy: number) {
  const dy = vy / SQUASH;
  const long = Math.hypot(vx, dy);
  if (r > 40) {
    // A vehicle: wide as it is, its oval only shifts and grows.
    ctx.drawImage(
      dot,
      x + vx / 2 - r - Math.abs(vx) / 2,
      y + vy / 2 - r * 0.2 - Math.abs(vy) / 2,
      r * 2 + Math.abs(vx),
      r * 0.4 + Math.abs(vy),
    );
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, SQUASH);
  if (long > 0.01) ctx.rotate(Math.atan2(dy, vx));
  ctx.drawImage(dot, -r, -r, r * 2 + long, r * 2);
  ctx.restore();
}

/** The panes' patches as the clip: a sun shadow shows only where there is sun to take away. */
function clipToSun(ctx: Ctx, l: FrameLight) {
  ctx.beginPath();
  for (const p of l.patches) {
    ctx.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
    ctx.closePath();
  }
  ctx.clip();
}

/** How much window sun reaches someone `h` tall standing at (`x`, `y`): their feet, middle or head. */
function sunOn(l: FrameLight, x: number, y: number, h: number): number {
  const { sun } = l;
  let most = 0;
  for (let i = 0; i <= 2; i++) {
    const up = (h * i) / 2;
    most = Math.max(most, sunAt(l.panes, l.floor, sun, x + sun.x * up, y + sun.y * up));
  }
  return most;
}

/**
 * The cast shadow of something `h` tall and `r` round standing on the floor at (`x`, `y`), room
 * units, `lift` units off it: away from the lamps near it, and along the sun outdoors or in a
 * window's patch. `man` for a person, whose sun shadow has their shape.
 */
export function castAt(ctx: Ctx, x: number, y: number, r: number, h: number, lift = 0, man = false): void {
  const l = light;
  const s = getSprites();
  if (!l || !s || l.ctx !== ctx) return;
  const alpha = ctx.globalAlpha;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  const { sun } = l;
  // Off the floor the shadow slides away from under it and thins out.
  const air = 1 / (1 + Math.max(0, lift) * 0.03);
  if (!l.outdoor) {
    lampCast(l.lamps, x, y, l.ceiling, cast);
    // Right under a lamp the contact shadow says it all: this one fades out with its length, and costs nothing.
    const shown = cast.strength * Math.min(1, (Math.hypot(cast.x, cast.y) * h) / 9 - 0.2);
    if (shown > 0.03 && (man || !l.lite)) {
      ctx.globalAlpha = alpha * LAMP_SHADE * shown * air;
      streak(ctx, s.dot, x + cast.x * lift, y + cast.y * lift, r, cast.x * h, cast.y * h);
    }
  }
  const lit = l.sunLevel <= FAINT ? 0 : l.outdoor ? 1 : sunOn(l, x, y, h);
  if (lit > 0.01 && !(l.lite && !l.outdoor)) {
    ctx.save();
    if (!l.outdoor) clipToSun(ctx, l);
    ctx.globalAlpha = alpha * (l.outdoor ? SUN_SHADE : PATCH_SHADE) * Math.sqrt(l.sunLevel) * lit * air;
    const fx = x + sun.x * lift;
    const fy = y + sun.y * lift;
    if (man) {
      ctx.transform(1, 0, -sun.x, -sun.y, fx, fy);
      ctx.drawImage(s.man, -r * 1.5, -h, r * 3, h);
    } else streak(ctx, s.dot, fx, fy, r, sun.x * h, sun.y * h);
    ctx.restore();
  }
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = smooth;
}

/**
 * The same for a painter working in a moved (or scaled) space: (`x`, `y`) are in the space `ctx` is
 * in now. Nothing on any canvas but the room's.
 */
export function castBelow(ctx: Ctx, x: number, y: number, r: number, h: number, lift = 0): void {
  const l = light;
  if (!l || l.ctx !== ctx) return;
  const m = ctx.getTransform();
  const s = Math.hypot(m.a, m.b) / l.k;
  const wx = (m.a * x + m.c * y + m.e) / l.k + l.x;
  const wy = (m.b * x + m.d * y + m.f) / l.k + l.y;
  ctx.setTransform(l.k, 0, 0, l.k, -l.x * l.k, -l.y * l.k);
  castAt(ctx, wx, wy, r * s, h * s, lift * s);
  ctx.setTransform(m);
}

/** The warm light on someone standing in a window's sun, over them: the patch does not stop at their feet. */
export function sunlit(ctx: Ctx, x: number, y: number, h: number): void {
  const l = light;
  const s = getSprites();
  if (!l || !s || l.ctx !== ctx || l.outdoor || l.lite || l.sunLevel <= FAINT) return;
  const lit = sunOn(l, x, y, h);
  if (lit <= 0.02) return;
  const alpha = ctx.globalAlpha;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.1 * lit * l.sunLevel;
  ctx.globalCompositeOperation = "lighter";
  // Their own shape, a little inside their outline, so no halo shows round them.
  ctx.drawImage(s.glow, x - h * 0.33, y - h, h * 0.66, h);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = smooth;
}
