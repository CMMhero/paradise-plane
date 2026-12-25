import { celShade as celTone, lighten as lightTone, shade as shadeTone } from "./figure-kit";
import type { Coat } from "./figure-pets-coats";
import { clamp } from "./procedural";

/**
 * What every companion's drawer is made with: the pose it gets, the `Mount` it gives back, tones worked out
 * once, flat cel shapes, and a face that slides round a round head as it turns (`turnFace`, `on`, `out`).
 * Heads built part by part are in `figure-pets-heads.ts`.
 */

type Ctx = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;
export const SIDES = [-1, 1] as const;
export const INK = "#241f26";

export type PetPose = {
  /** The clock in ms, 0 when motion is off. */
  t: number;
  seed: number;
  /** Going 0..1 and the gait's phase in radians; `run` 0 (walking, trotting) .. 1 (flat out). */
  walk: number;
  phase: number;
  run: number;
  sit: number;
  /** Lying down with its head up, and asleep. */
  lie: number;
  nap: number;
  /** About -1..1. */
  breath: number;
  /** Eyes: 0 open .. 1 shut. */
  shut: number;
  /** An ear flick 0..1. */
  ear: number;
  /** The head turned up and about, -1..1. */
  look: number;
  sniff: number;
  scratch: number;
  stretch: number;
  /** Shaking its coat out, licking a paw (a bird preens), being petted. */
  shake: number;
  groom: number;
  yawn: number;
  pat: number;
  /** How pleased it is, 0..1. */
  wag: number;
  /** How far loose parts trail behind the body, about 0..1, with overshoot as it stops. */
  drag: number;
  /** Up and down follow-through, about -1..1. */
  bounce: number;
  /** Setting off (positive) or stopping: about -1..1. */
  tip: number;
  /** It wears something on its crown. */
  hat: boolean;
  /** How much of its side shows, 0..1, and whether it points at us (1) or away (-1). */
  f: number;
  e: number;
  /** Which way its head points: 0 the way the side view does, a quarter turn at us, minus that away. */
  head: number;
  /** Per foot (left front, right front, left hind, right hind; a bird's two; a crab's six): x, y on the floor, and height. */
  feet: Float32Array;
  /** Which of a pair is nearer to us: 1 the right one, 0 the left. */
  near: number;
  /** A hop on the spot, 0..1. */
  hop: number;
  /** A leaper's: gathered on the floor, 0..1; and (what flies too) off it, 0..1. */
  crouch: number;
  air: number;
  /** Wing beats: their phase and strength. */
  flap: number;
  beat: number;
  /** Ground covered, in its own units, for wheels. */
  roll: number;
  /** How fast it goes across and down the screen, in its owner's walking speeds. */
  slideX: number;
  slideY: number;
  /** Up on its owner's shoulder (or a lamp), 0..1; its gliding skin spread; hanging head down. */
  ride: number;
  glide: number;
  hang: number;
  /** Its head thrown back to the night, 0..1 (the wolf). */
  howl: number;
  /** Fussed over once too often, 0..1 through it: the alpaca spits. */
  spit: number;
  /** Melted by the warmth, 0..1. */
  melt: number;
  /** The snake's body, x and y per link from its head back. */
  spine: Float32Array;
  /** Small on screen: leave out what cannot be seen. */
  lite: boolean;
};

/** Where things worn go, in the pet's own space. One shared object, valid until the next pet. */
export type Mount = {
  hx: number;
  hy: number;
  /** The head's radius and tilt. */
  hr: number;
  rot: number;
  /** The neck: a collar's centre, half width and tilt. */
  nx: number;
  ny: number;
  nr: number;
  nrot: number;
  /** The back's middle, its size and tilt. */
  bx: number;
  by: number;
  br: number;
  brot: number;
  /** Between the eyes, and half the gap. */
  ex: number;
  ey: number;
  eg: number;
  /** Half a lens that suits it, where the gap between its eyes does not say. */
  er?: number;
  /** The head is seen from the side: `ex`, `ey` is its one eye. */
  side: boolean;
  /** Its face shows; and how much of its side does (`PetPose.f`). */
  front: boolean;
  f: number;
};
export const mount: Mount = {
  hx: 0,
  hy: 0,
  hr: 1,
  rot: 0,
  nx: 0,
  ny: 0,
  nr: 1,
  nrot: 0,
  bx: 0,
  by: 0,
  br: 1,
  brot: 0,
  ex: 0,
  ey: 0,
  eg: 1,
  side: false,
  front: true,
  f: 1,
};
export function setMount(
  hx: number,
  hy: number,
  hr: number,
  rot: number,
  nx: number,
  ny: number,
  nr: number,
  nrot = 0,
): Mount {
  mount.hx = hx;
  mount.hy = hy;
  mount.hr = hr;
  mount.rot = rot;
  mount.nx = nx;
  mount.ny = ny;
  mount.nr = nr;
  mount.nrot = nrot;
  return mount;
}
export function setBack(bx: number, by: number, br: number, brot = 0): Mount {
  mount.bx = bx;
  mount.by = by;
  mount.br = br;
  mount.brot = brot;
  return mount;
}
export function setEyes(ex: number, ey: number, eg: number): Mount {
  mount.ex = ex;
  mount.ey = ey;
  mount.eg = eg;
  mount.er = undefined;
  mount.side = false;
  mount.front = facesUs();
  return mount;
}

export type PetArt = {
  /** Half the contact shadow. */
  width: number;
  /** How far off the floor it is, for the shadow. */
  lift?: (p: PetPose) => number;
  /** How far behind its spot it stands, so a long head stays clear of its owner. */
  back?: number;
  draw: (c: Ctx, p: PetPose, co: Coat) => Mount;
};

// ---------------------------------------------------------------------------------------------
// Tones: worked out once, not every frame

const tones = new Map<string, Map<number, string>>();
function toneOf(kind: 0 | 10 | 20, hex: string, k: number, make: (hex: string, k: number) => string): string {
  let row = tones.get(hex);
  if (!row) {
    if (tones.size > 600) tones.clear();
    tones.set(hex, (row = new Map()));
  }
  let tone = row.get(kind + k);
  if (tone === undefined) row.set(kind + k, (tone = make(hex, k)));
  return tone;
}
export const celShade = (hex: string, k: number): string => toneOf(0, hex, k, celTone);
export const lighten = (hex: string, k: number): string => toneOf(10, hex, k, lightTone);
export const shade = (hex: string, k: number): string => toneOf(20, hex, k, shadeTone);

// ---------------------------------------------------------------------------------------------
// A head turning

/** The angle of the face's middle round the head: as drawn from the side (`base`), and now (`a`); 0 is straight at us. */
let base = 0;
let a = 0;
export let ratio = 1;
/** Small on screen this time. */
export let lite = false;
/** The face's middle once it points away from us. */
const AWAY = 2.75;

/** Small on screen from here on, or not. */
export const setLite = (on: boolean): void => {
  lite = on;
};

/** Sets the head turned as `p.head` says; `centre` is where the face's middle is drawn side on, in head radii. */
export function turnFace(p: PetPose, centre: number) {
  base = Math.asin(centre);
  const h = p.head;
  a = h >= 0 ? base * Math.cos(h) : base + (Math.min(1, -h / (Math.PI / 2)) * (AWAY - base) || 0);
  ratio = h === 0 ? 1 : clamp(Math.sin(a) / Math.sin(base), -1, 1.4);
  lite = p.lite;
}
/** Side on as good as exactly: exactly, so the still parts can come from a sprite. */
export function snapFace(): void {
  if (Math.abs(a - base) >= 0.03) return;
  a = base;
  ratio = 1;
}
/** Whether we see its face at all. */
export const facesUs = (): boolean => Math.cos(a) > 0.12;
const angleAt = (x: number): number => Math.asin(clamp(x, -0.995, 0.995)) - base + a;
/** A mark drawn at `x` side on (head radii), slid round the head. */
export const on = (x: number): number => (a === base ? x : Math.sin(angleAt(x)));
/** How wide it still looks there, 0 out of sight. */
export const seen = (x: number): number => {
  if (a === base) return 1;
  const orig = Math.cos(Math.asin(clamp(x, -0.995, 0.995)));
  return clamp(Math.cos(angleAt(x)) / Math.max(0.45, orig), 0, 1.1);
};
/** The same for what sticks out of it (a beak, a snout). */
export const out = (x: number): number => x * ratio;

// ---------------------------------------------------------------------------------------------
// Shapes

export function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
  c.fill();
}

/** An oval with its hard shade crescent on the lower right. */
export function vol(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  if (lite) return oval(c, x, y, rx, ry, fill, rot);
  oval(c, x, y, rx, ry, celShade(fill, 0.24), rot);
  oval(c, x - rx * 0.08, y - ry * 0.13, rx * 0.91, ry * 0.87, fill, rot);
}

/** A line through up to four points. */
export function stroke(
  c: Ctx,
  colour: string,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2?: number,
  y2?: number,
  x3?: number,
  y3?: number,
) {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  if (x2 !== undefined) c.lineTo(x2, y2!);
  if (x3 !== undefined) c.lineTo(x3, y3!);
  c.stroke();
}

export function arc3(
  c: Ctx,
  colour: string,
  w: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
) {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  c.stroke();
}

/** A filled triangle, or a quad. */
export function poly(
  c: Ctx,
  fill: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3?: number,
  y3?: number,
) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.lineTo(x2, y2);
  if (x3 !== undefined) c.lineTo(x3, y3!);
  c.closePath();
  c.fill();
}

/** The hull of two circles: a body between a hip and a shoulder. */
export function hull(c: Ctx, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const a = Math.atan2(dy, dx);
  const b = Math.acos(Math.max(-1, Math.min(1, (r0 - r1) / d)));
  c.beginPath();
  c.arc(x0, y0, r0, a + b, a - b + TAU);
  c.arc(x1, y1, r1, a - b, a + b);
  c.closePath();
}

/** An eye: a tall dark bead with a glint, squashing to a soft lid line as it shuts. */
export function eye(c: Ctx, x: number, y: number, r: number, shut: number, ink = INK, wide = 1) {
  if (shut > 0.72) {
    // Shut, a small smile of a lid.
    c.strokeStyle = ink;
    c.lineWidth = r * 0.62;
    c.beginPath();
    c.arc(x, y - r * 0.35, r * 0.95 * Math.min(1, wide), 0.35, Math.PI - 0.35);
    c.stroke();
    return;
  }
  const ry = r * 1.18 * (1 - shut);
  oval(c, x, y, r * Math.min(1, wide), ry, ink);
  if (shut < 0.4 && !lite && wide > 0.5) oval(c, x + r * 0.3, y - ry * 0.4, r * 0.36, ry * 0.32, "#ffffff");
}

/** A small mouth under the nose: a w, opening for a yawn. */
export function mouth(c: Ctx, x: number, y: number, w: number, open: number, colour = INK) {
  if (open > 0.08) {
    oval(c, x, y + w * 0.5 * open, w * 0.62, w * (0.2 + open), "#7a2436");
    oval(c, x, y + w * (0.4 + open), w * 0.42, w * 0.5 * open, "#f27c92");
    return;
  }
  c.strokeStyle = colour;
  c.lineWidth = 0.5;
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 0.5, y + w * 0.62, x, y);
  c.quadraticCurveTo(x + w * 0.5, y + w * 0.62, x + w, y);
  c.stroke();
}

/** An eye, a cheek, a mouth drawn at `x` side on, on a head of radius `r` about 0, wherever it has turned to. */
export function eyeOn(c: Ctx, x: number, y: number, size: number, r: number, shut: number, ink = INK) {
  const k = seen(x / r);
  if (k > 0.2) eye(c, on(x / r) * r, y, size, shut, ink, k);
}
export function cheekOn(c: Ctx, x: number, y: number, rx: number, ry: number, r: number, fill: string) {
  if (lite) return;
  const k = seen(x / r);
  if (k > 0.25) oval(c, on(x / r) * r, y, rx * Math.min(1, k), ry, fill);
}
export function mouthOn(c: Ctx, x: number, y: number, w: number, r: number, open: number, colour = INK) {
  const k = seen(x / r);
  if (k > 0.3) mouth(c, on(x / r) * r, y, w * Math.min(1, k), open, colour);
}
