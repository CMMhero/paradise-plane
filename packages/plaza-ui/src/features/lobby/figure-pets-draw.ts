import type { LobbyPet } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import {
  celShade as celTone,
  drawSprite,
  lighten as lightTone,
  paintSprite,
  shade as shadeTone,
  spriteScale,
  type Sprite,
} from "./figure-kit";
import type { Coat } from "./figure-pets-coats";
import { FLOOR } from "./pets-motion";
import { clamp, clamp01, lerp } from "./procedural";

/**
 * How each companion is drawn, pointing right with its feet on y = 0, in the figure's cel look: flat bright
 * colour, chunky rounded volumes, one hard shade step to the lower right. All motion comes in as a
 * `PetPose` (`figure-pets.ts`): numbers that blend, so nothing here pops from one state to another.
 *
 * Four-legged pets share one rig (`quad`): a hip and a shoulder that move with sitting, stretching and
 * napping, a body hung between them, legs that bend to where the feet are planted, and a head carried
 * on the shoulder. A species is a row of proportions plus its own marks. Everything else (birds,
 * blobs, machines) has a drawer of its own. Each returns its `Mount`: where the head, neck, eyes and
 * back ended up, for what the pet wears.
 *
 * Turning is real, not a flip: `f` is how much of its side we see and `e` whether it points at us or
 * away. Lengths along the body shorten with `f`, and the features of a face slide round the head
 * (`turnFace`, `on`, `out`), so at `f` 0 everything is the same left and right and the caller can
 * mirror it there unseen. Side on (`f` 1, `e` 0, `head` 0) all of that changes nothing.
 */

type Ctx = CanvasRenderingContext2D;
type Species = Exclude<LobbyPet, "none">;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const INK = "#241f26";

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
  /** Per foot (left front, right front, left hind, right hind; a bird's two): x, y on the floor, and height. */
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
  /** The head is seen from the side: `ex`, `ey` is its one eye. */
  side: boolean;
  /** Its face shows; and how much of its side does (`PetPose.f`). */
  front: boolean;
  f: number;
};
const mount: Mount = {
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
function setMount(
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
function setBack(bx: number, by: number, br: number, brot = 0): Mount {
  mount.bx = bx;
  mount.by = by;
  mount.br = br;
  mount.brot = brot;
  return mount;
}
function setEyes(ex: number, ey: number, eg: number): Mount {
  mount.ex = ex;
  mount.ey = ey;
  mount.eg = eg;
  mount.side = false;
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
const celShade = (hex: string, k: number): string => toneOf(0, hex, k, celTone);
const lighten = (hex: string, k: number): string => toneOf(10, hex, k, lightTone);
const shade = (hex: string, k: number): string => toneOf(20, hex, k, shadeTone);

// ---------------------------------------------------------------------------------------------
// A head turning

/** The angle of the face's middle round the head: as drawn from the side (`base`), and now (`a`); 0 is straight at us. */
let base = 0;
let a = 0;
let ratio = 1;
/** Small on screen this time. */
let lite = false;
/** The face's middle once it points away from us. */
const AWAY = 2.75;

/** Sets the head turned as `p.head` says; `centre` is where the face's middle is drawn side on, in head radii. */
function turnFace(p: PetPose, centre: number) {
  base = Math.asin(centre);
  const h = p.head;
  a = h >= 0 ? base * Math.cos(h) : base + (Math.min(1, -h / (Math.PI / 2)) * (AWAY - base) || 0);
  ratio = h === 0 ? 1 : clamp(Math.sin(a) / Math.sin(base), -1, 1.4);
  lite = p.lite;
}
/** Whether we see its face at all. */
const facesUs = (): boolean => Math.cos(a) > 0.12;
const angleAt = (x: number): number => Math.asin(clamp(x, -0.995, 0.995)) - base + a;
/** A mark drawn at `x` side on (head radii), slid round the head. */
const on = (x: number): number => (a === base ? x : Math.sin(angleAt(x)));
/** How wide it still looks there, 0 out of sight. */
const seen = (x: number): number => {
  if (a === base) return 1;
  const orig = Math.cos(Math.asin(clamp(x, -0.995, 0.995)));
  return clamp(Math.cos(angleAt(x)) / Math.max(0.45, orig), 0, 1.1);
};
/** The same for what sticks out of it (a beak, a snout). */
const out = (x: number): number => x * ratio;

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

function arc3(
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
function poly(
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
function hull(c: Ctx, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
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
function mouth(c: Ctx, x: number, y: number, w: number, open: number, colour = INK) {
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
function eyeOn(c: Ctx, x: number, y: number, size: number, r: number, shut: number, ink = INK) {
  const k = seen(x / r);
  if (k > 0.2) eye(c, on(x / r) * r, y, size, shut, ink, k);
}
function cheekOn(c: Ctx, x: number, y: number, rx: number, ry: number, r: number, fill: string) {
  if (lite) return;
  const k = seen(x / r);
  if (k > 0.25) oval(c, on(x / r) * r, y, rx * Math.min(1, k), ry, fill);
}
function mouthOn(c: Ctx, x: number, y: number, w: number, r: number, open: number, colour = INK) {
  const k = seen(x / r);
  if (k > 0.3) mouth(c, on(x / r) * r, y, w * Math.min(1, k), open, colour);
}

// ---------------------------------------------------------------------------------------------
// The four-legged rig

type Ear = "point" | "tall" | "bat" | "round" | "tiny" | "flop" | "long" | "side" | "none";
type Tail = "curl" | "whip" | "wag" | "bush" | "ring" | "puff" | "stub" | "rudder" | "lizard" | "fin" | "none";
type Quad = {
  /** Hip to shoulder, the two body radii, leg length and width. */
  len: number;
  rh: number;
  rs: number;
  leg: number;
  lw: number;
  /** The head: radius, how much flatter it is, and where it sits from the shoulder. */
  hr: number;
  flat?: number;
  hx: number;
  hy: number;
  ear: Ear;
  tail: Tail;
  /** Bounds along instead of trotting. */
  hops?: boolean;
  /** Swims off the floor when it goes, its legs trailing. */
  swims?: boolean;
  /** How high the shoulder rides sitting, in the usual height: under 1 it settles low instead of sitting up. */
  chest?: number;
  /** A head of its own instead of the round skull and face, both in head radii: see `OwnHead`. */
  head?: OwnHead;
  /** Which colour the paws and the lower legs take. */
  paw?: keyof Coat;
  legs?: keyof Coat;
  /** The muzzle's size in head radii (0 for none), how far a long snout runs out, its colour, and the nose's. */
  muzzle?: number;
  long?: number;
  snout?: keyof Coat;
  nose?: string;
  /** Marks on the body, clipped to it: hip and shoulder are given. */
  hide?: (c: Ctx, co: Coat, hx: number, hy: number, sx: number, sy: number, f: number) => void;
  /** Marks on the face, in head radii with the face's middle at (0.3, 0), clipped to the skull. */
  mask?: (c: Ctx, co: Coat) => void;
  /** Over everything: horns, spines, wings, a fringe. */
  over?: (c: Ctx, p: PetPose, co: Coat, m: Mount) => void;
  under?: (c: Ctx, p: PetPose, co: Coat, hx: number, hy: number, sx: number, sy: number) => void;
};

/**
 * A head the round skull cannot make. `skull` is the part that never changes, kept as a sprite; `face`
 * is what moves, drawn over it. `front` and `jaw` are how far it reaches ahead and below, so it stays
 * off the floor.
 */
type OwnHead = {
  skull: (c: Ctx, co: Coat) => void;
  face: (c: Ctx, p: PetPose, co: Coat) => void;
  /** The whole head seen from the front, or (`away`) from behind. */
  round: (c: Ctx, p: PetPose, co: Coat, away: boolean) => void;
  front: number;
  jaw: number;
};

/** One leg from the body to the foot, bending `bend` (+x forward), and its paw. */
function leg(
  c: Ctx,
  x: number,
  y: number,
  fx: number,
  fy: number,
  w: number,
  bend: number,
  f: number,
  fill: string,
  paw: string,
) {
  const mx = (x + fx) / 2 + bend * f;
  const my = (y + fy) / 2 - Math.abs(bend) * 0.2;
  c.strokeStyle = fill;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(mx, my, fx, fy - w * 0.4);
  c.stroke();
  oval(c, fx + w * 0.22 * f, fy - w * 0.34, w * (0.6 + 0.16 * f), w * 0.46, paw);
}

/** The tail's rest line: how it lifts off the rump (from straight back, up positive) and curls on, and its beat, ms. */
type TailShape = { len: number; up: number; on: number; w0: number; w1: number; beat: number };
const TAILS: Partial<Record<Tail, TailShape>> = {
  curl: { len: 10, up: 0.7, on: 1.15, w0: 1.9, w1: 1.5, beat: 640 },
  whip: { len: 8, up: 0.2, on: 0.7, w0: 1.7, w1: 0.9, beat: 760 },
  wag: { len: 6.4, up: 0.95, on: 0.5, w0: 2.3, w1: 1.5, beat: 82 },
  bush: { len: 9.4, up: 0.15, on: 0.75, w0: 2, w1: 5, beat: 760 },
  ring: { len: 9.8, up: 0.3, on: 0.8, w0: 2.8, w1: 4.2, beat: 760 },
  rudder: { len: 9, up: -0.25, on: 0.25, w0: 3.4, w1: 1.4, beat: 760 },
  lizard: { len: 13, up: -0.2, on: 0.25, w0: 4.2, w1: 1.1, beat: 760 },
  fin: { len: 6.6, up: 0.15, on: 0.3, w0: 3.4, w1: 4, beat: 760 },
};
const BEADS = 13;
const beadX = new Float32Array(BEADS + 1);
const beadY = new Float32Array(BEADS + 1);

/** A run of beads along the tail, from `from` to `to` of its length. */
function beads(c: Ctx, sh: TailShape, plump: boolean, fill: string, grow: number, d: number, from: number, to: number) {
  c.fillStyle = fill;
  c.beginPath();
  const every = lite ? 2 : 1;
  for (let i = 0; i <= BEADS; i += every) {
    const k = i / BEADS;
    if (k < from - 0.001 || k > to + 0.001) continue;
    const fat = plump ? Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.8) : k;
    const w = lerp(sh.w0, sh.w1, fat) * 0.5 * grow;
    c.moveTo(beadX[i]! + d + w, beadY[i]! + d * 1.15);
    c.arc(beadX[i]! + d, beadY[i]! + d * 1.15, w, 0, TAU);
  }
  c.fill();
}

/** The tail from the rump, live: each point swings a beat after the one before it. */
function tail(c: Ctx, kind: Tail, p: PetPose, co: Coat, x: number, y: number, rh: number) {
  if (kind === "none") return;
  if (kind === "puff" || kind === "stub") {
    const s = kind === "puff" ? 2 : 1.5;
    const fast = kind === "stub" ? 0.2 + p.wag * 0.6 : 0.12;
    const w = p.t ? Math.sin(p.t / 95) * fast * (1 - p.nap) : 0;
    vol(
      c,
      x - rh * 0.8 * p.f + w * (1 - p.f) * 1.6,
      y - rh * 0.2 + w * p.f - p.bounce * 0.4 - Math.max(0, p.e) * 1.4 + Math.max(0, -p.e) * 0.8,
      s,
      s * 0.92,
      kind === "puff" ? co.belly : co.body,
    );
    return;
  }
  const sh = TAILS[kind]!;
  const awake = 1 - p.nap;
  const pull = clamp01(p.drag);
  // Wagging from side to side is a swing toward us and away: side on it shows as a lift, from behind in full.
  const strong = (kind === "wag" ? 0.1 + p.wag * 0.55 : 0.14 + p.wag * 0.12) * (0.15 + awake * 0.85);
  // Trailing out on the move, dropped round the body asleep.
  const up =
    lerp(sh.up, kind === "wag" ? 0.8 : 0.05, pull * 0.7) * awake -
    p.nap * 0.35 +
    p.pat * 0.5 +
    p.tip * 0.25 +
    (p.walk > 0 ? Math.sin(p.phase - 1.2) * 0.12 * p.walk * (1 + p.run) : 0);
  const curl = lerp(sh.on, sh.on * 0.35, pull) * (1 - p.nap * 1.4);
  const seg = sh.len / BEADS;
  const plump = kind === "bush" || kind === "ring";
  const a0 = Math.PI + up + p.stretch * 0.7 + p.sit * (kind === "curl" || kind === "whip" ? -0.35 : -0.1);
  // Swimming, the whole of it drives.
  const swim = p.air * (kind === "fin" ? 1 : 0);
  let qx = x - rh * 0.62 * p.f;
  let qy = y - rh * 0.1;
  const beat = kind === "wag" ? lerp(130, 74, p.wag) : sh.beat;
  for (let i = 0; i <= BEADS; i++) {
    beadX[i] = qx;
    beadY[i] = qy;
    const k = i / BEADS;
    const wave = p.t === 0 ? 0 : Math.sin(p.t / beat - k * 3.4) * strong * (0.4 + k * 1.4);
    const drive = swim > 0 ? Math.sin(p.flap * 1.6 - k * 3) * swim * 0.7 * (0.3 + k) : 0;
    const b = a0 + curl * k * 1.6 - p.bounce * 0.1 * k + (wave + drive) * (0.35 + 0.65 * p.f);
    const along = Math.cos(b) * seg;
    qx += along * p.f + (wave + drive) * seg * 1.5 * (1 - p.f);
    // Pointing at us the tail is behind it, up the floor; pointing away it hangs our way.
    qy = Math.min(-0.8, qy + Math.sin(b) * seg + along * p.e * FLOOR);
  }
  const tone = kind === "fin" ? shade(co.body, -0.03) : co.body;
  if (!lite) beads(c, sh, plump, celShade(tone, 0.26), 1.08, 0.35, 0, 1);
  beads(c, sh, plump, tone, 1, 0, 0, 1);
  // Rings, root to tip: each run covers the end of the one before, so what shows of it is a clean band.
  if (kind === "ring")
    for (let i = 0; i < 6; i++)
      beads(c, sh, plump, i % 2 ? co.dark : tone, 1, 0, 0.16 + i * 0.16, 0.16 + (i + 1) * 0.16);
  if (kind === "bush") beads(c, sh, plump, co.belly, 0.98, 0, 0.8, 1);
}

/** The ears on the crown, in head space; `e` -1 the rear one, 1 the front one. */
function ear(c: Ctx, kind: Ear, e: -1 | 1, r: number, p: PetPose, co: Coat, dark: boolean) {
  const flick = e < 0 ? p.ear : 0;
  const back = Math.max(-0.3, Math.min(1, p.drag)) * 0.36 + p.nap * 0.25;
  const x = r * (0.16 * Math.cos(p.head) + e * 0.6);
  c.save();
  c.translate(x, -r * 0.62);
  c.rotate(e * 0.22 - back + flick * 0.4 - p.bounce * 0.06 - p.shake * e * Math.sin(p.t / 26) * 0.5);
  // From behind we see the backs of them.
  const pink = facesUs() && !lite;
  const fill = dark ? co.dark : co.body;
  switch (kind) {
    case "point":
    case "bat":
    case "tall": {
      const h = r * (kind === "point" ? 0.86 : kind === "bat" ? 1.02 : 1.16);
      const w = r * (kind === "bat" ? 0.5 : 0.42);
      for (let n = 0; n < (pink ? 2 : 1); n++) {
        const k = n === 0 ? 1 : 0.56;
        c.fillStyle = n === 0 ? fill : "#f4a8b8";
        c.beginPath();
        c.moveTo(-w * k, r * 0.16);
        c.quadraticCurveTo(-w * 0.7 * k, -h * 0.55 * k, 0, -h * k);
        c.quadraticCurveTo(w * 0.7 * k, -h * 0.55 * k, w * k, r * 0.16);
        c.fill();
      }
      break;
    }
    case "round":
    case "tiny": {
      const s = r * (kind === "round" ? 0.42 : 0.3);
      oval(c, 0, -s * 0.5, s, s, fill);
      if (pink) oval(c, 0, -s * 0.4, s * 0.55, s * 0.55, dark ? shade(co.dark, 0.14) : "#f4a8b8");
      break;
    }
    case "flop":
      c.rotate(e * 0.5 + p.bounce * 0.22);
      oval(c, e * r * 0.12, r * 0.38, r * 0.3, r * 0.62, celShade(co.dark, 0.14));
      oval(c, e * r * 0.08, r * 0.33, r * 0.26, r * 0.55, co.dark);
      break;
    case "side":
      c.translate(e * r * 0.3, r * 0.5);
      c.rotate(e * (1.1 + p.bounce * 0.2));
      oval(c, 0, -r * 0.3, r * 0.2, r * 0.42, fill);
      if (pink) oval(c, 0, -r * 0.28, r * 0.1, r * 0.26, "#f4a8b8");
      break;
    case "long": {
      // Two joints: the tip folds back a beat after the root.
      const tip = back * 1.6 + flick * 0.5 + p.bounce * 0.18;
      stroke(c, fill, r * 0.44, 0, 0, -r * 0.06 * e, -r * 0.62);
      if (pink) stroke(c, "#f4a8b8", r * 0.18, 0, -r * 0.1, -r * 0.06 * e, -r * 0.6);
      c.translate(-r * 0.06 * e, -r * 0.62);
      c.rotate(-tip);
      stroke(c, fill, r * 0.42, 0, 0, 0, -r * 0.62);
      if (pink) stroke(c, "#f4a8b8", r * 0.16, 0, 0, 0, -r * 0.5);
      break;
    }
    case "none":
      break;
  }
  c.restore();
}

/** The skull with its marks and muzzle: the one part of a quad that never changes shape. */
function paintSkull(c: Ctx, sp: Quad, co: Coat) {
  const { hr } = sp;
  if (sp.head) {
    c.save();
    c.scale(hr, hr);
    sp.head.skull(c, co);
    c.restore();
    return;
  }
  const flat = sp.flat ?? 0.92;
  c.fillStyle = celShade(co.body, 0.24);
  c.beginPath();
  c.ellipse(0, 0, hr, hr * flat, 0, 0, TAU);
  c.fill();
  c.save();
  c.clip();
  oval(c, -hr * 0.1, -hr * 0.12, hr * 0.94, hr * flat * 0.92, co.body);
  const wide = seen(0.42);
  if (sp.mask && wide > 0.08) {
    // The marks go round with the face.
    c.save();
    c.scale(hr, hr);
    c.translate(on(0.42), 0);
    c.scale(wide, 1);
    c.translate(-0.42, 0);
    sp.mask(c, co);
    c.restore();
  }
  c.restore();
  const m = sp.muzzle ?? 0.46;
  if (wide < 0.25) return;
  const snout = co[sp.snout ?? "belly"] as string;
  const long = (sp.long ?? 0) * hr * Math.max(0, ratio);
  if (sp.long) {
    // A long snout: the coat runs out over a pale jaw.
    oval(c, hr * out(0.5) + long * 0.6, hr * 0.36, hr * 0.5 + long * 0.7, hr * m * 0.62, snout);
    oval(c, hr * out(0.46) + long * 0.6, hr * 0.12, hr * 0.5 + long * 0.7, hr * m * 0.62, co.body);
  } else if (m > 0) oval(c, hr * on(0.46), hr * 0.4, hr * m * Math.min(1, wide), hr * m * 0.72, snout);
}

const skulls = new WeakMap<Coat, Map<number, Sprite | null>>();
let resets = 0;
onCanvasReset(() => {
  resets++;
});

/** The skull as a sprite, painted once per coat (a coat belongs to one species) and scale. */
function skullSprite(c: Ctx, sp: Quad, co: Coat): Sprite | null {
  const m = typeof c.getTransform === "function" ? c.getTransform() : null;
  // The vertical scale: the horizontal one shrinks while the pet turns round.
  const scale = m && typeof m.d === "number" ? spriteScale(Math.hypot(m.c, m.d)) : 0;
  if (scale === 0) return null;
  let cache = skulls.get(co);
  if (!cache) skulls.set(co, (cache = new Map()));
  const key = resets * 100 + scale;
  let sprite = cache.get(key);
  if (sprite === undefined) {
    if (cache.size > 6) cache.clear();
    const r = sp.hr;
    const w = r * (sp.head ? sp.head.front + 1.2 : 2.4 + (sp.long ?? 0) * 1.6);
    sprite = paintSprite(c, { x: -r * 1.1, y: -r * 1.1, w, h: r * 2.2 }, scale, (to) => {
      to.lineCap = "round";
      paintSkull(to, sp, co);
    });
    cache.set(key, sprite);
  }
  return sprite;
}

/** The round skull's eyes, in head radii: half the gap between them and how low they are. */
const EYE_GAP = 0.36;
const EYE_Y = 0.02;

/** What moves on the round skull: hanging ears, eyes, nose and mouth. */
function paintFace(c: Ctx, sp: Quad, p: PetPose, co: Coat) {
  const { hr } = sp;
  if (sp.ear === "flop" || sp.ear === "side") {
    ear(c, sp.ear, 1, hr, p, co, false);
    ear(c, sp.ear, -1, hr, p, co, false);
  }
  if (!facesUs()) return;
  const gap = hr * EYE_GAP;
  const eyeY = hr * EYE_Y;
  // Rosy cheeks, the eyes, the nose and the mouth.
  for (const e of SIDES)
    cheekOn(c, hr * (0.42 + e * 0.58), hr * 0.36, hr * 0.15, hr * 0.1, hr, "rgba(255,110,130,0.38)");
  for (const e of SIDES) eyeOn(c, hr * 0.42 + e * gap, eyeY, Math.max(0.62, hr * 0.17), hr, p.shut);
  if (sp.long) {
    const long = sp.long * hr * Math.max(0, ratio);
    oval(c, hr * out(0.8) + long * 1.1, hr * 0.02, hr * 0.07, hr * 0.06, sp.nose ?? INK);
    if (p.yawn > 0.08) mouth(c, hr * out(0.7) + long * 0.7, hr * 0.42, hr * 0.24, p.yawn);
    else
      arc3(
        c,
        celShade(co.dark, 0.2),
        0.5,
        hr * (0.42 * ratio + 0.54) + long * 1.1,
        hr * 0.32,
        hr * out(0.7) + long * 0.4,
        hr * 0.56,
        hr * (0.42 * ratio - (1 - Math.max(0, ratio)) * 0.4),
        hr * 0.42,
      );
  } else {
    const k = seen(0.47);
    if (k > 0.2) oval(c, hr * on(0.47), hr * 0.24, hr * 0.13 * Math.min(1, k), hr * 0.09, sp.nose ?? INK);
    mouthOn(
      c,
      hr * 0.47,
      hr * 0.4,
      hr * 0.17,
      hr,
      Math.max(p.yawn, p.groom * 0.12 * (p.t ? Math.sin(p.t / 85) + 1 : 0)),
    );
  }
}

/** The skeleton of the quad being drawn: hip and shoulder (forward of its middle, then on screen), radii, head. */
const J = { hf: 0, sf: 0, hx: 0, hy: 0, sx: 0, sy: 0, rh: 0, rs: 0, x: 0, y: 0, rot: 0 };
/** When in the stride the hind feet bear it, as a share of the stride. */
const BEARS = 0.16 * TAU;
/** How much of a body's length shows as height when it points up or down the room: less than the floor, it is round. */
const DEEP = 0.42;

/** One leg: `i` as in `PetPose.feet`. */
function quadLeg(c: Ctx, sp: Quad, p: PetPose, i: number, near: boolean, fill: string, paw: string) {
  const fore = i < 2;
  const { f, e, sit, nap, lie, stretch } = p;
  const { sf, hf, sx, hx, sy, hy, rs, rh } = J;
  // The two of a pair stand apart: behind each other side on, beside each other from the front.
  const apart = near ? -e * 1.7 : e * 1.7 + 0.6 * f;
  const deep = near ? 0 : -1.1 * f;
  const low = Math.max(nap, lie);
  let fx = p.feet[i * 3]!;
  let fy = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
  if (p.hop > 0) {
    // Off the floor: front paws tucked up, hind legs hanging back.
    fx += (fore ? 0.7 : -1.6) * p.hop * f;
    fy -= (fore ? 1.7 : 0.2) * p.hop;
  }
  if (sp.swims) {
    // Paddling gently, trailing back as it goes.
    const at = (fore ? sp.len / 2 - 0.2 : 0.2 - sp.len / 2) - p.air * (2.2 + Math.sin(p.flap * 0.8 + i * 1.7) * 0.8);
    fx = at * f + apart;
    fy = at * e * FLOOR + deep - p.air * (3.6 + Math.cos(p.flap * 0.8 + i * 1.7) * 0.5);
  }
  if (fore) {
    fx = lerp(fx, (sf - 0.1) * f + apart, sit);
    fy = lerp(fy, sf * e * FLOOR + deep, sit);
    fx = lerp(fx, (sf + 3.4) * f + apart, stretch);
    fx = lerp(fx, (sf + lerp(2.4, sp.hr * 0.5, nap)) * f + apart, low);
    if (near && p.groom > 0) {
      // A paw to the mouth.
      const lick = p.t ? Math.sin(p.t / 85) * 0.5 : 0;
      fx = lerp(fx, J.x + sp.hr * 0.52 * f, p.groom);
      fy = lerp(fy, J.y + sp.hr * 0.95 + lick, p.groom);
    }
  } else {
    fx = lerp(fx, (hf + rh * 0.95) * f + apart, sit);
    fy = lerp(fy, hf * e * FLOOR + deep, sit);
    fx = lerp(fx, (hf + rh * 0.8) * f + apart, low);
    if (near && p.scratch > 0) {
      // Up behind the ear, drumming.
      const drum = Math.sin(p.t / 34);
      fx = lerp(fx, sx - (0.2 - drum * 0.5) * f, p.scratch);
      fy = lerp(fy, sy - 0.6 + drum * 1.3, p.scratch);
    }
  }
  const up = 1 - Math.max(sit, low);
  const x = (fore ? sx : hx) + apart * 0.6;
  const y = (fore ? sy : hy) + (fore ? rs : rh) * 0.3 + deep * 0.4;
  leg(c, x, y, fx, fy, sp.lw, fore ? -0.3 * up : -0.9 * up - 0.4, f, fill, paw);
}

/** The head on its neck: `J.x`, `J.y`, turned by `J.rot`. */
function quadHead(c: Ctx, sp: Quad, p: PetPose, co: Coat) {
  const { hr } = sp;
  c.save();
  c.translate(J.x, J.y);
  c.rotate(J.rot);
  if (sp.head) {
    c.scale(hr, hr);
    // A long head shortens as it comes round, then we see it end on.
    const side = Math.abs(Math.cos(p.head));
    if (side < 0.5) sp.head.round(c, p, co, p.head < 0);
    else {
      c.scale(lerp(0.62, 1, (side - 0.5) * 2) * (Math.cos(p.head) < 0 ? -1 : 1), 1);
      sp.head.skull(c, co);
      sp.head.face(c, p, co);
    }
    c.restore();
    return;
  }
  const darkEar = sp.ear === "round" && (sp.legs === "dark" || sp.paw === "dark") && sp.tail !== "ring";
  if (sp.ear !== "flop" && sp.ear !== "side") {
    ear(c, sp.ear, 1, hr, p, co, darkEar);
    ear(c, sp.ear, -1, hr, p, co, darkEar);
  }
  // The sprite holds the side view; a head on its way round is painted as it goes.
  const skull = a === base ? skullSprite(c, sp, co) : null;
  if (skull) drawSprite(c, skull);
  else paintSkull(c, sp, co);
  paintFace(c, sp, p, co);
  c.restore();
}

function quad(c: Ctx, sp: Quad, p: PetPose, co: Coat): Mount {
  const { walk, sit, nap, lie, stretch, f, e } = p;
  turnFace(p, 0.42);
  if (!sp.head && Math.abs(a - base) < 0.03) {
    a = base;
    ratio = 1;
  }
  const ph = p.phase;
  // Trotting it bobs twice a stride, level; flat out it rocks from its hind legs to its front ones and
  // its spine folds and opens, with a moment off the floor after each.
  const run = (sp.hops ? 1 : p.run) * walk;
  const amp = Math.min(1.25, 0.45 + sp.leg * 0.22);
  const bob = Math.cos(ph * 2 - 0.5) * 0.34 * amp * (walk - run);
  const rock = Math.cos(ph - BEARS) * 1.1 * amp * run;
  const leap = sp.hops
    ? Math.max(0, Math.sin(((ph / TAU - 0.17) / 0.38) * Math.PI)) * (ph / TAU < 0.6 ? 3.6 : 0) * walk
    : Math.max(0, -Math.cos((ph - BEARS) * 2)) * 1.4 * amp * run;
  const swim = sp.swims ? p.air * (4 + Math.sin(p.flap * 0.8) * 0.8) : 0;
  const rise = leap + swim;
  const len = sp.len * (1 - Math.cos(ph - 0.92 * TAU) * 0.13 * run + p.tip * 0.04);
  const low = Math.max(nap, lie);

  // Where the hip and the shoulder are: standing, sitting, stretched, lying.
  let hf = -len / 2;
  let hy = -sp.leg - sp.rh * 0.5 + bob + rock - rise + p.tip * 0.8 + p.hop * 0.8;
  let sf = len / 2;
  let sy = -sp.leg - sp.rs * 0.55 + bob - rock - rise - p.tip * 0.9 - p.hop * 0.7;
  hf += (hf * -0.14 - 0.1) * sit;
  hy = lerp(hy, -sp.rh * 0.94, sit);
  sf = lerp(sf, sp.len * 0.36, sit);
  sy = lerp(sy, (-sp.leg - sp.rs * 1.02) * (sp.chest ?? 1), sit);
  hy = lerp(hy, -sp.leg - sp.rh * 0.95, stretch);
  sf = lerp(sf, sp.len / 2 + 0.9, stretch);
  sy = lerp(sy, -sp.rs * 1.02, stretch);
  hy = lerp(hy, -sp.rh * 0.86, low);
  sy = lerp(sy, -sp.rs * 0.84, low);
  const rh = sp.rh * (1 + p.breath * 0.022);
  const rs = sp.rs * (1 + p.breath * 0.03);
  hy += hf * e * DEEP;
  sy += sf * e * DEEP;
  const hx = hf * f;
  const sx = sf * f;
  J.hf = hf;
  J.sf = sf;
  J.hx = hx;
  J.hy = hy;
  J.sx = sx;
  J.sy = sy;
  J.rh = rh;
  J.rs = rs;

  // The head, carried on the shoulder: it stays level by giving against the body, a beat late.
  const hr = sp.hr;
  const nod = p.t ? Math.sin(p.t / 170) : 0;
  const rub = p.pat > 0 ? Math.sin(p.t / 210) * p.pat : 0;
  const lick = p.t ? Math.sin(p.t / 85) : 0;
  let ahead = sp.hx + p.look * 0.5 + p.drag * 0.5 + Math.sin(ph * 2) * 0.2 * walk;
  let y = sy + sp.hy - p.bounce * 0.4 - Math.abs(p.look) * 0.3 + rock * 0.5 - bob * 0.5 + p.drag * 0.5;
  let rot = -p.look * 0.2 + p.bounce * 0.04 + p.drag * 0.05 - rock * 0.05;
  ahead = lerp(ahead, sp.hx + 1.5, p.sniff);
  y = lerp(y, -hr * 0.86 + nod * 0.35, p.sniff);
  rot = lerp(rot, 0.3 + nod * 0.05, p.sniff);
  ahead = lerp(ahead, sp.hx + 0.6, stretch);
  y = lerp(y, sy + sp.hy * 0.62, stretch);
  rot = lerp(rot, -0.24 * p.yawn, stretch);
  ahead = lerp(ahead, sp.hx - 0.6, p.scratch);
  rot = lerp(rot, -0.34 + Math.sin(p.t / 34) * 0.05, p.scratch);
  y = lerp(y, y + 1.1 + lick * 0.2, p.groom);
  rot = lerp(rot, 0.24 + lick * 0.05, p.groom);
  y -= p.pat * 0.5;
  rot = lerp(rot, -0.12 + rub * 0.16, p.pat);
  y = lerp(y, sy + sp.hy * 0.8, lie);
  ahead = lerp(ahead, sp.hx * 0.9 + 0.4, nap);
  y = lerp(y, -hr * 0.8 + p.breath * 0.12, nap);
  rot = lerp(rot, 0.1, nap);
  y += ahead * e * DEEP * 0.7 + Math.max(0, -e) * hr * 0.55;
  rot *= 0.35 + 0.65 * f;
  const x = sx + ahead * f;
  if (sp.head) y = Math.min(y, -hr * (sp.head.jaw + sp.head.front * Math.max(0, Math.sin(rot))));
  J.x = x;
  J.y = y;
  J.rot = rot;

  // Pointing away from us its head is beyond its body and its tail on our side.
  const beyond = e < -0.34;
  if (!sp.swims || !beyond) sp.under?.(c, p, co, hx, hy, sx, sy);
  if (e >= -0.2) tail(c, sp.tail, p, co, hx, hy, rh);
  const legs = co[sp.legs ?? "body"] as string;
  const paw = co[sp.paw ?? sp.legs ?? "body"] as string;
  const farLeg = celShade(legs, 0.3);
  const farPaw = celShade(paw, 0.22);
  const far = 1 - p.near;
  if (beyond) quadHead(c, sp, p, co);
  quadLeg(c, sp, p, far, false, farLeg, farPaw);
  quadLeg(c, sp, p, 2 + far, false, farLeg, farPaw);
  if (e < -0.5) quadLeg(c, sp, p, p.near, true, legs, paw);

  // The body: a shade step under, then the coat, its belly and marks clipped to it.
  c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
  hull(c, hx, hy, rh, sx, sy, rs);
  c.fill();
  if (!lite) {
    c.save();
    c.clip();
    c.fillStyle = co.body;
    hull(c, hx - rh * 0.1, hy - rh * 0.2, rh * 0.98, sx - rs * 0.1, sy - rs * 0.2, rs * 0.98);
    c.fill();
    if (co.belly !== co.body && e > -0.5) {
      c.fillStyle = co.belly;
      hull(
        c,
        hx + rh * 0.5 * f,
        hy + rh * 0.78,
        rh * 0.42,
        sx + rs * 0.42 * f,
        sy + rs * lerp(0.7, 0.3, Math.max(sit, e)),
        rs * 0.6,
      );
      c.fill();
    }
    sp.hide?.(c, co, hx, hy, sx, sy, f);
    c.restore();
  }

  // Near legs over the body; sitting, the hind one folds into a haunch.
  const fold = Math.max(sit, low);
  if (fold > 0.02 && p.scratch < 0.6)
    vol(
      c,
      hx + rh * 0.34 * f,
      hy + rh * 0.3,
      rh * (0.5 + fold * 0.32),
      rh * (0.5 + fold * 0.28),
      legs === co.body ? co.body : legs,
    );
  quadLeg(c, sp, p, 2 + p.near, true, legs, paw);
  if (e >= -0.5) quadLeg(c, sp, p, p.near, true, legs, paw);
  if (e < -0.2) tail(c, sp.tail, p, co, hx, hy, rh);
  if (!beyond) quadHead(c, sp, p, co);

  const eyeY = hr * EYE_Y;
  const ex = hr * on(0.42);
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const down = Math.atan2(y - sy, ahead);
  setMount(
    x,
    y,
    hr,
    rot,
    lerp(sx, x, 0.42) - 0.1 * f,
    lerp(sy, y, 0.42) + hr * 0.42,
    rs * 0.8,
    (down + Math.PI / 2) * f,
  );
  setBack(
    (hx + sx) / 2 - 0.3 * f,
    (hy + sy) / 2 - Math.max(rh, rs) * 0.6,
    (rh + rs) / 2,
    Math.atan2(sf - hf > 0 ? sy - hy - (sf - hf) * e * DEEP : 0, sf - hf) * f,
  );
  setEyes(x + ex * cs - eyeY * sn, y + ex * sn + eyeY * cs, hr * EYE_GAP * seen(0.42));
  mount.front = seen(0.42) > 0.5;
  mount.f = f;
  sp.over?.(c, p, co, mount);
  return mount;
}

/** A quad's row as `PetArt`. */
const four = (sp: Quad): PetArt => ({
  width: sp.len / 2 + sp.rh + 0.8,
  lift: (p) => (sp.swims ? p.air * 4.4 : 0),
  draw: (c, p, co) => quad(c, sp, p, co),
});

/** Spots scattered on a body. */
const spots = (c: Ctx, fill: string, hx: number, hy: number, sx: number, sy: number, list: readonly number[]) => {
  for (let i = 0; i < list.length; i += 3) {
    const k = list[i]!;
    oval(c, lerp(hx, sx, k), lerp(hy, sy, k) + list[i + 1]!, list[i + 2]!, list[i + 2]! * 0.85, fill);
  }
};

// ---------------------------------------------------------------------------------------------
// Four-legged species

const cat = four({
  len: 6.4,
  rh: 2.9,
  rs: 2.7,
  leg: 3.4,
  lw: 1.7,
  hr: 4.3,
  hx: 1.8,
  hy: -4.6,
  ear: "point",
  tail: "curl",
  muzzle: 0.36,
  nose: "#e8708a",
  hide(c, co, hx, hy, sx, sy) {
    for (const k of [-0.05, 0.3, 0.64]) {
      const x = lerp(hx, sx, k);
      const y = lerp(hy, sy, k) - 3.4;
      arc3(c, co.dark, 1, x - 0.3, y, x + 0.8, y + 1.4, x + 0.1, y + 2.9);
    }
  },
  mask(c, co) {
    for (const x of [0.12, 0.4, 0.68]) poly(c, co.dark, x - 0.07, -1, x + 0.09, -1, x + 0.02, -0.5);
  },
  over(c, p, _co, m) {
    // Whiskers.
    if (lite || seen(0.42) < 0.8) return;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot + p.ear * 0.05);
    c.strokeStyle = "rgba(255,255,255,0.8)";
    c.lineWidth = 0.35;
    c.beginPath();
    const mid = m.hr * (on(0.42) - 0.42);
    for (let y = 0.3; y < 0.5; y += 0.16) {
      c.moveTo(mid + m.hr * 0.82, m.hr * y);
      c.lineTo(mid + m.hr * 1.36, m.hr * (y - 0.08));
      c.moveTo(mid + m.hr * 0.06, m.hr * y);
      c.lineTo(mid - m.hr * 0.46, m.hr * (y - 0.06));
    }
    c.stroke();
    c.restore();
  },
});

const dog = four({
  len: 7,
  rh: 3,
  rs: 3.1,
  leg: 3.8,
  lw: 1.9,
  hr: 4.3,
  hx: 1.9,
  hy: -4.6,
  ear: "flop",
  tail: "wag",
  paw: "belly",
  muzzle: 0.52,
  hide(c, co, hx, hy, sx, sy) {
    if (co.dark === "#33313d")
      spots(c, co.dark, hx, hy, sx, sy, [0.05, -1.4, 0.9, 0.42, 0.2, 0.7, 0.62, -1.6, 0.8, 0.9, 0.2, 0.6]);
    else oval(c, lerp(hx, sx, 0.3), hy - 2.2, 2.6, 1.6, co.dark);
  },
  over(c, p, _co, m) {
    // A happy tongue while it trots or sits waiting.
    const out = Math.max(p.walk, p.sit * (p.t ? (Math.sin(p.t / 900 + p.seed) > 0.2 ? 1 : 0) : 0)) * (1 - p.nap);
    if (out < 0.5 || p.yawn > 0.1 || p.groom > 0.1 || seen(0.5) < 0.4) return;
    const pant = p.t ? Math.sin(p.t / 90) * 0.25 : 0;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    oval(c, m.hr * on(0.5), m.hr * 0.62 + pant, 0.85, 1.25 + pant, "#f27c92");
    c.restore();
  },
});

const corgi = four({
  len: 8.4,
  rh: 3.2,
  rs: 3.2,
  leg: 1.7,
  lw: 1.9,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "tall",
  tail: "stub",
  paw: "belly",
  muzzle: 0.48,
  hide(c, co, hx, hy, sx, sy, f) {
    // The white chest and collar.
    if (sy > hy - 2 || f > 0.8) oval(c, sx + 1.6 * f, sy + 0.6, 2.4, 3.6, co.belly);
    if (co.accent === "#d98a45") oval(c, hx + 0.6 * f, hy + 1.6, 2, 1.4, co.accent);
  },
  mask(c, co) {
    // A white blaze up the middle of the face.
    c.fillStyle = co.belly;
    c.beginPath();
    c.moveTo(0.36, -1.1);
    c.quadraticCurveTo(0.3, -0.2, -0.06, 0.4);
    c.lineTo(0.9, 0.44);
    c.quadraticCurveTo(0.6, -0.2, 0.56, -1.1);
    c.fill();
  },
});

const fox = four({
  len: 6.8,
  rh: 2.7,
  rs: 2.8,
  leg: 3.7,
  lw: 1.6,
  hr: 4.2,
  hx: 1.8,
  hy: -4.4,
  ear: "tall",
  tail: "bush",
  legs: "dark",
  muzzle: 0.4,
  mask(c, co) {
    // White cheeks sweeping up either side of the snout.
    c.fillStyle = co.belly;
    c.beginPath();
    c.moveTo(-0.5, 0.2);
    c.quadraticCurveTo(0.1, 0.1, 0.44, -0.16);
    c.quadraticCurveTo(0.76, 0.1, 1.1, 0.16);
    c.lineTo(1.1, 1.1);
    c.lineTo(-0.5, 1.1);
    c.fill();
  },
});

const rabbit = four({
  len: 4.8,
  rh: 3.3,
  rs: 2.6,
  leg: 1.8,
  lw: 1.7,
  hr: 4,
  hx: 1.7,
  hy: -4.2,
  ear: "long",
  tail: "puff",
  hops: true,
  muzzle: 0.34,
  nose: "#ef7f98",
});

const NO_CURLS: readonly (readonly [number, number, number])[] = [];

const lamb = four({
  len: 5.8,
  rh: 3.3,
  rs: 3.2,
  leg: 3.2,
  lw: 1.6,
  hr: 3.7,
  hx: 2.4,
  hy: -3.6,
  ear: "side",
  tail: "stub",
  legs: "dark",
  muzzle: 0,
  nose: "#2b2932",
  mask(c, co) {
    // A dark smooth face under the wool.
    oval(c, 0.42, 0.24, 0.66, 0.82, co.dark === "#e8d5bd" ? co.dark : lighten(co.dark, 0.72));
  },
  under(c, p, co, hx, hy, sx, sy) {
    // The fleece: curls round the outline, jiggling a beat late.
    const j = p.bounce * 0.35;
    const wool = celShade(co.body, 0.16);
    c.fillStyle = wool;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (0.92 + (i / 9) * 1.2);
      const k = i / 9;
      const x = lerp(hx, sx, k) + Math.cos(a) * 3.1;
      const y = lerp(hy, sy, k) + Math.sin(a) * 3.1 - j;
      c.moveTo(x + 1.5, y);
      c.arc(x, y, 1.5, 0, TAU);
    }
    c.fill();
  },
  over(c, p, co, m) {
    // Curls over the back (behind its head when it points at us) and a woolly fringe.
    c.fillStyle = co.body;
    c.beginPath();
    for (const [x, y, r] of p.e > 0.4
      ? NO_CURLS
      : ([
          [-2.6, 0.6, 1.8],
          [-0.6, -0.4, 1.9],
          [1.5, 0.2, 1.7],
          [-1.6, 2.4, 1.6],
          [0.8, 2.2, 1.6],
        ] as const)) {
      const cx = m.bx + x;
      const cy = m.by + 0.9 + y - p.bounce * 0.3;
      c.moveTo(cx + r, cy);
      c.arc(cx, cy, r, 0, TAU);
    }
    c.fill();
    c.save();
    c.translate(m.hx + (on(0.42) - 0.42) * 0.5 * m.hr, m.hy);
    c.rotate(m.rot);
    c.beginPath();
    for (const [x, y, r] of [
      [-0.5, -0.62, 0.42],
      [-0.02, -0.92, 0.46],
      [0.5, -0.86, 0.42],
      [0.24, -0.56, 0.36],
      [-0.82, -0.12, 0.36],
    ] as const) {
      c.moveTo((x + r) * m.hr, y * m.hr);
      c.arc(x * m.hr, y * m.hr - p.bounce * 0.2, r * m.hr, 0, TAU);
    }
    c.fill();
    c.restore();
  },
});

const raccoon = four({
  len: 6.4,
  rh: 3.2,
  rs: 2.9,
  leg: 2.8,
  lw: 1.7,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "round",
  tail: "ring",
  paw: "dark",
  muzzle: 0.4,
  mask(c, co) {
    // The burglar's mask between two pale brows.
    oval(c, 0.42, -0.36, 1.1, 0.3, co.belly);
    c.fillStyle = co.dark;
    c.beginPath();
    c.moveTo(-0.7, 0.3);
    c.quadraticCurveTo(-0.1, -0.4, 0.44, -0.08);
    c.quadraticCurveTo(0.96, -0.4, 1.3, 0.3);
    c.quadraticCurveTo(0.9, 0.42, 0.46, 0.16);
    c.quadraticCurveTo(0, 0.44, -0.7, 0.3);
    c.fill();
  },
});

const redPanda = four({
  len: 6.6,
  rh: 3.1,
  rs: 2.9,
  leg: 2.8,
  lw: 1.9,
  hr: 4.4,
  hx: 1.7,
  hy: -4.4,
  ear: "point",
  tail: "ring",
  legs: "dark",
  muzzle: 0.42,
  mask(c, co) {
    // White brows, cheeks and a tear mark.
    for (const [x, y, rx, ry] of [
      [0.02, -0.36, 0.2, 0.14],
      [0.82, -0.36, 0.2, 0.14],
      [-0.3, 0.34, 0.34, 0.26],
      [1.14, 0.34, 0.3, 0.26],
    ] as const)
      oval(c, x, y, rx, ry, co.belly);
    for (const x of [0.02, 0.84]) stroke(c, celShade(co.dark, 0), 0.12, x, 0.22, x - 0.06, 0.56);
  },
});

const panda = four({
  len: 6,
  rh: 3.6,
  rs: 3.2,
  leg: 2.6,
  lw: 2.3,
  hr: 4.7,
  hx: 1.6,
  hy: -4.7,
  ear: "round",
  tail: "puff",
  legs: "dark",
  muzzle: 0.36,
  hide(c, co, _hx, _hy, sx, sy, f) {
    c.save();
    c.translate(sx, sy);
    c.rotate(0.2 * f);
    c.fillStyle = co.dark;
    c.fillRect(-1.4 - (1 - f) * 2.4, -6, 3.4 + (1 - f) * 4.4, 12);
    c.restore();
  },
  mask(c, co) {
    oval(c, 0.04, 0.06, 0.25, 0.32, co.dark, 0.5);
    oval(c, 0.8, 0.06, 0.25, 0.32, co.dark, -0.5);
  },
  over(c, p, _co, m) {
    // The eyes sit in dark patches, so they get a white ring.
    if (!facesUs()) return;
    if (p.shut > 0.6) {
      c.save();
      c.translate(m.hx, m.hy);
      c.rotate(m.rot);
      for (const x of [0.06, 0.78])
        if (seen(x) > 0.4)
          arc3(c, "#ffffff", 0.5, m.hr * (on(x) - 0.13), 0, m.hr * on(x), m.hr * 0.12, m.hr * (on(x) + 0.13), 0);
      c.restore();
      return;
    }
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    for (const at of [0.06, 0.78]) {
      const k = Math.min(1, seen(at));
      if (k < 0.3) continue;
      const x = m.hr * on(at);
      oval(c, x, m.hr * 0.02, 0.86 * k, 1 * (1 - p.shut), "#ffffff");
      oval(c, x + 0.1 * p.f, m.hr * 0.03, 0.58 * k, 0.74 * (1 - p.shut), INK);
      oval(c, x + 0.3 * k, -0.16, 0.24 * k, 0.24, "#ffffff");
    }
    c.restore();
  },
});

const otter = four({
  len: 8,
  rh: 2.6,
  rs: 2.7,
  leg: 1.7,
  lw: 1.8,
  hr: 4,
  hx: 1.7,
  hy: -4,
  ear: "tiny",
  tail: "rudder",
  muzzle: 0.56,
  over(c, p, co, m) {
    if (!lite && seen(0.42) > 0.8) {
      const mid = m.hr * (on(0.42) - 0.42);
      c.save();
      c.translate(m.hx, m.hy);
      c.rotate(m.rot);
      c.strokeStyle = "rgba(60,40,30,0.6)";
      c.lineWidth = 0.35;
      c.beginPath();
      for (let y = 0.36; y < 0.6; y += 0.16) {
        c.moveTo(mid + m.hr * 0.9, m.hr * y);
        c.lineTo(mid + m.hr * 1.3, m.hr * (y - 0.04));
        c.moveTo(mid + m.hr * 0.04, m.hr * y);
        c.lineTo(mid - m.hr * 0.34, m.hr * (y - 0.02));
      }
      c.stroke();
      c.restore();
    }
    if (p.sit < 0.5 || p.groom > 0.3 || p.e < -0.3) return;
    // Sitting up, it turns its favourite pebble over in its paws.
    const roll = p.t ? Math.sin(p.t / 520 + p.seed) : 0;
    vol(c, m.nx + 2.2 * p.f + roll * 0.3, m.ny + 2.6 + Math.abs(roll) * 0.3, 1.5, 1.2, co.accent, roll * 0.5);
  },
});

/** The capybara's head from the side, in head radii: a flat crown running out to a tall, blunt snout. */
function capyHead(c: Ctx) {
  c.beginPath();
  c.moveTo(-1, 0.1);
  c.quadraticCurveTo(-1.02, -0.74, -0.36, -0.8);
  c.lineTo(1.46, -0.7);
  c.quadraticCurveTo(1.92, -0.68, 1.96, -0.24);
  c.lineTo(2, 0.34);
  c.quadraticCurveTo(2, 0.84, 1.52, 0.86);
  c.lineTo(-0.1, 0.94);
  c.quadraticCurveTo(-0.98, 0.94, -1, 0.1);
  c.closePath();
}

/** A capybara's small round ear, its root at 0, 0. */
function capyEar(c: Ctx, rim: string, inside: string) {
  oval(c, 0, -0.14, 0.25, 0.29, rim, -0.2);
  oval(c, 0.04, -0.1, 0.13, 0.17, inside, -0.2);
}

const capybaraRow: Quad = {
  len: 8.4,
  rh: 4.9,
  rs: 4.2,
  leg: 3.4,
  lw: 2.6,
  hr: 4.3,
  hx: 3,
  hy: -3,
  chest: 0.8,
  ear: "none",
  tail: "none",
  paw: "dark",
  hide(c, co, hx, hy, sx, sy, f) {
    // A heavy shoulder, over the pale belly.
    oval(c, sx - 0.8 * f, sy + 0.2, 2.8, 3.2, co.body);
    // Coarse fur: a darker back and short bristles lying along it.
    const back = celShade(co.body, 0.12);
    c.strokeStyle = back;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(hx, hy, 4.6, Math.PI * 0.95, Math.PI * 1.5);
    c.lineTo(sx, sy - 4.1);
    c.stroke();
    c.strokeStyle = celShade(co.body, 0.24);
    c.lineWidth = 0.45;
    c.beginPath();
    for (const [k, y] of [
      [-0.32, -1.4],
      [-0.1, -2.5],
      [0.12, -0.9],
      [0.34, -2.2],
      [0.56, -1],
    ] as const) {
      const x = lerp(hx, sx, k);
      const at = lerp(hy, sy, k) + y;
      c.moveTo(x, at);
      c.lineTo(x - 1.1, at + 0.35);
    }
    c.stroke();
  },
  head: {
    front: 2,
    jaw: 0.9,
    skull(c, co) {
      c.save();
      c.translate(-0.3, -0.66);
      capyEar(c, celShade(co.dark, 0.2), celShade(co.dark, 0.4));
      c.restore();
      c.fillStyle = celShade(co.body, 0.24);
      capyHead(c);
      c.fill();
      c.save();
      c.clip();
      c.translate(-0.06, -0.13);
      c.fillStyle = co.body;
      capyHead(c);
      c.fill();
      // A pale cheek and jaw, a darker brow, and the dark blunt end of the snout.
      oval(c, 0.74, 0.8, 1.06, 0.42, co.belly);
      c.fillStyle = co.dark;
      c.beginPath();
      c.moveTo(1.38, -1);
      c.quadraticCurveTo(1.42, -0.1, 1.7, 0.34);
      c.lineTo(2.3, 0.4);
      c.lineTo(2.3, -1);
      c.fill();
      c.restore();
    },
    face(c, p, co) {
      // The near ear, set far back.
      c.save();
      c.translate(-0.66, -0.62);
      c.rotate(-0.2 - p.ear * 0.5 - p.nap * 0.2);
      capyEar(c, co.dark, celShade(co.dark, 0.3));
      c.restore();
      // A slow chew, all in the jaw.
      const chew = p.t ? Math.max(0, Math.sin(p.t / 2600 + p.seed)) * Math.sin(p.t / 190) * 0.05 * (1 - p.nap) : 0;
      if (p.yawn > 0.08) {
        oval(c, 1.54, 0.52 + p.yawn * 0.1, 0.3, 0.08 + p.yawn * 0.24, "#7a2436");
        oval(c, 1.5, 0.6 + p.yawn * 0.18, 0.18, p.yawn * 0.12, "#f27c92");
      } else arc3(c, celShade(co.dark, 0.35), 0.11, 1.86, 0.42 + chew, 1.56, 0.58 + chew, 1.22, 0.38 - chew);
      oval(c, 1.72, -0.34, 0.11, 0.16, INK, 0.5);
      oval(c, 0.42, 0.3, 0.2, 0.12, "rgba(255,110,130,0.3)");
      // A small sleepy eye, high and far back, under a heavy lid.
      const slow = p.t ? Math.max(0, Math.sin(p.t / 1200 + p.seed * 2) * 14 - 13) : 0;
      const shut = Math.max(p.shut, slow);
      c.save();
      c.translate(0.3, -0.3);
      if (shut > 0.72) arc3(c, INK, 0.12, -0.22, 0.04, 0, 0.2, 0.22, 0.02);
      else {
        oval(c, 0, 0.02, 0.23, 0.25, INK);
        oval(c, 0.08, 0.02, 0.07, 0.07, "#ffffff");
        // The lid hangs lower at the back, which is sleepy; lower at the nose would be cross.
        const lid = lerp(-0.03, 0.1, shut);
        c.fillStyle = co.body;
        c.beginPath();
        c.moveTo(-0.27, lid + 0.12);
        c.quadraticCurveTo(-0.02, lid - 0.12, 0.27, lid);
        c.lineTo(0.27, -0.32);
        c.lineTo(-0.27, -0.32);
        c.fill();
        arc3(c, celShade(co.dark, 0.3), 0.08, -0.25, lid + 0.13, -0.02, lid - 0.12, 0.23, lid);
      }
      c.restore();
    },
    round(c, p, co, away) {
      // End on: a tall blunt block of a head, a small ear at each corner.
      for (const e of SIDES) {
        c.save();
        c.translate(e * 0.56, -0.66);
        c.scale(e, 1);
        c.rotate(0.3 - (e < 0 ? p.ear * 0.5 : 0));
        capyEar(c, celShade(co.dark, away ? 0 : 0.12), away ? co.dark : celShade(co.dark, 0.4));
        c.restore();
      }
      for (let n = 0; n < 2; n++) {
        c.fillStyle = n === 0 ? celShade(co.body, 0.24) : co.body;
        c.beginPath();
        c.roundRect(-0.76 - n * 0.02, -0.8 - n * 0.03, 1.52 - n * 0.1, 1.72 - n * 0.14, 0.52);
        c.fill();
      }
      if (away) return;
      oval(c, 0, 0.62, 0.54, 0.24, co.belly);
      oval(c, 0, 0.12, 0.46, 0.42, co.dark);
      for (const e of SIDES) oval(c, e * 0.16, 0.06, 0.08, 0.12, INK, e * 0.4);
      arc3(c, celShade(co.dark, 0.35), 0.1, -0.24, 0.5, 0, 0.66 + p.yawn * 0.2, 0.24, 0.5);
      for (const e of SIDES) {
        if (p.shut > 0.6) arc3(c, INK, 0.12, e * 0.56 - 0.14, -0.28, e * 0.56, -0.16, e * 0.56 + 0.14, -0.28);
        else oval(c, e * 0.56, -0.26, 0.13, 0.2 * (1 - p.shut), INK);
      }
    },
  },
  over(c, p, co, m) {
    const way = Math.cos(p.head);
    const cs = Math.cos(m.rot);
    const sn = Math.sin(m.rot);
    m.ex = m.hx + (0.3 * way * cs + 0.28 * sn) * m.hr;
    m.ey = m.hy + (0.3 * sn - 0.28 * cs) * m.hr;
    m.eg = m.hr * 0.36;
    m.side = Math.abs(way) >= 0.5;
    if (!m.side) m.eg = m.hr * 0.56;
    m.front = p.head > -0.9;
    m.nx -= 1.3 * p.f;
    m.nr = 2.7;
    // The fruit it balances, a beat behind its head. It stays on through everything but a hat.
    if (p.hat) return;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    c.translate(m.hr * 0.46 * way - p.drag * 0.2 * p.f, -m.hr * 0.74 - Math.max(0, p.bounce) * 0.3);
    c.rotate(-m.rot * 0.5);
    vol(c, 0, -1.5, 1.9, 1.7, co.accent);
    stroke(c, "#4c8a34", 0.6, 0, -3.1, 0.2, -3.7);
    oval(c, 0.9, -3.6, 0.9, 0.42, "#5fae45", -0.4);
    c.restore();
  },
};
/** Nothing hurries it: the bob and the glances come through at a fraction. */
const calm = {} as PetPose;
const capybara: PetArt = {
  ...four(capybaraRow),
  back: 3.4,
  draw(c, p, co) {
    Object.assign(calm, p);
    calm.run *= 0.6;
    calm.bounce *= 0.4;
    calm.look *= 0.6;
    return quad(c, capybaraRow, calm, co);
  },
};

const hamster = four({
  len: 3.4,
  rh: 3.7,
  rs: 3.4,
  leg: 0.9,
  lw: 1.4,
  hr: 4.1,
  flat: 0.88,
  hx: 1.6,
  hy: -2.6,
  ear: "round",
  tail: "none",
  paw: "accent",
  muzzle: 0.5,
  nose: "#e8708a",
  hide(c, co, hx, hy, _sx, _sy, f) {
    oval(c, hx - 0.8 * f, hy - 2.4, 2.8, 1.5, co.dark);
  },
  mask(c, co) {
    // Cheeks packed full.
    oval(c, -0.26, 0.5, 0.42, 0.36, co.belly);
    oval(c, 1.06, 0.5, 0.4, 0.36, co.belly);
  },
  over(c, p, co, m) {
    if (p.sit < 0.5 || p.nap > 0.2 || p.groom > 0.3 || seen(0.46) < 0.5) return;
    // Nibbling a seed held in both paws.
    const nib = p.t ? Math.abs(Math.sin(p.t / 110)) * 0.4 : 0;
    c.save();
    c.translate(m.hx + m.hr * on(0.46), m.hy + m.hr * 0.78 - nib);
    oval(c, 0, 0, 0.8, 1.25, "#5a4634");
    oval(c, -0.15, -0.1, 0.3, 0.8, "#cdb490");
    for (const e of SIDES) oval(c, e * 0.95, 0.4, 0.66, 0.55, co.accent);
    c.restore();
  },
});

const hedgehog = four({
  len: 4.6,
  rh: 3,
  rs: 2.6,
  leg: 1.2,
  lw: 1.4,
  hr: 3.3,
  hx: 2.3,
  hy: -1.6,
  ear: "tiny",
  tail: "none",
  muzzle: 0.44,
  under(c, p, co, hx, hy, sx, sy) {
    // Spines: two rows of points that settle flat asleep and bristle as it sniffs.
    const x = (hx + sx) / 2 - 0.6 * p.f;
    const y = (hy + sy) / 2 + 0.4;
    const long = 1 + p.sniff * 0.1 + p.shake * 0.12 - p.nap * 0.06 + p.breath * 0.012;
    const back = 0.86 + (1 - p.f) * 0.08;
    for (const [rad, n, fill] of [
      [6.4, 13, celShade(co.dark, 0.3)],
      [5.6, 11, co.dark],
    ] as const) {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const a = Math.PI * (back + (i / (n * 2)) * 1.12);
        const r = (i % 2 ? rad * long : rad * 0.8) * (1 + (i % 2) * p.bounce * 0.02);
        const px = x + Math.cos(a + (i % 2) * -0.09) * r;
        const py = y + Math.sin(a + (i % 2) * -0.09) * r * 0.92;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.lineTo(sx + lerp(2.6, 1.4, p.f), sy + 2);
      c.lineTo(hx - 2.6, hy + 2);
      c.closePath();
      c.fill();
    }
  },
  over(c, p, co, m) {
    // The spines come forward over the brow and hide the back of the body; from behind it is all spines.
    c.fillStyle = co.dark;
    if (p.e < -0.3) oval(c, m.bx, m.by + 1.8, 5, 4.6, co.dark);
    if (p.e > 0.6) return;
    c.save();
    c.translate(m.bx, 0);
    c.scale(Math.max(0.1, p.f), 1);
    c.translate(-m.bx, 0);
    c.beginPath();
    const x = m.bx - 0.9;
    const y = m.by + 2.2;
    c.moveTo(x - 4.6, y + 2.4);
    c.quadraticCurveTo(x - 5.6, y - 4.6, x + 0.6, y - 5);
    c.quadraticCurveTo(x + 2.6, y - 5, m.hx - 0.2, m.hy - 3);
    c.quadraticCurveTo(m.hx - 1.8, m.hy - 0.6, m.hx - 2.4, m.hy + 2);
    c.quadraticCurveTo(x, y + 3.6, x - 4.6, y + 2.4);
    c.fill();
    const light = shade(co.dark, 0.14);
    for (const [dx, dy] of [
      [-3, -1.4],
      [-1, -3],
      [-1.4, 0.2],
      [1.2, -2],
      [0.8, 0.8],
      [-3.2, 1],
    ] as const)
      stroke(c, light, 0.7, x + dx, y + dy, x + dx - 0.9, y + dy - 0.9);
    c.restore();
  },
});

const TURTLE_PLATES = [
  [-0.8, -3.6, 1.9],
  [-4.4, -1.4, 1.5],
  [2.8, -1.6, 1.5],
  [-0.8, -0.2, 1.3],
] as const;

const turtle: PetArt = {
  width: 8,
  draw(c, p, co) {
    const { f, e } = p;
    const tuck = p.nap;
    const low = Math.max(p.sit, p.lie, p.nap);
    turnFace(p, 0.3);
    // The shell rocks over whichever pair of feet bears it.
    const y = -3.6 + low * 0.9 - Math.abs(Math.sin(p.phase)) * 0.7 * p.walk;
    const skin = co.body;
    const wide = lerp(0.82, 1, f);
    if (e > -0.3)
      poly(c, skin, -6.4 * f, y + 1 - e * 3, (-8.6 + tuck * 2) * f, y + 1.8 - e * 4, -6 * f, y + 2.4 - e * 3);
    // Far feet, near feet.
    for (let n = 0; n < 4; n++) {
      const near = n > 1;
      const i = (n % 2) * 2 + (near ? p.near : 1 - p.near);
      const bx = p.feet[i * 3]!;
      const fx = lerp(bx, bx * 0.7, tuck);
      const fy = p.feet[i * 3 + 1]! - p.feet[i * 3 + 2]!;
      const fill = near ? skin : celShade(skin, 0.28);
      const root = ((i < 2 ? 4 : -4) * f + (near ? -e : e) * 3.4) * 0.86;
      stroke(c, fill, 2.4, root, y + 1.4, fx, fy - 1.1);
      oval(c, fx + 0.4 * f, fy - 0.8, 1.5, 0.9, fill);
    }
    // The head on its neck, drawn right in to sleep.
    const reach = (p.look * 0.9 + p.sniff * 1.4 + p.drag * 1.2) * (1 - tuck);
    const hx = (7.6 + reach - tuck * 4.4 - low * 0.8) * f;
    const hy =
      lerp(y - 3 - p.look * 0.8 - p.pat, -2.8, Math.max(p.sniff * 0.9, tuck)) +
      e * (3 - tuck * 2) +
      Math.sin(p.phase * 2 - 0.7) * 0.4 * p.walk;
    const beyond = e < -0.3;
    if (beyond) turtleHead(c, p, skin, hx, hy);
    stroke(c, celShade(skin, 0.2), 2.6, 3.6 * f, y + 0.4 + e, hx - 1 * f, hy + 0.8);
    if (tuck < 0.5 && !beyond && f > 0.45) turtleHead(c, p, skin, hx, hy);
    // The shell: a dome with chunky plates and a pale rim, tipping as it sets off and as it shakes.
    c.save();
    c.translate(0, y + 1.4);
    c.rotate((Math.sin(p.phase) * 0.05 * p.walk - p.tip * 0.09) * f);
    c.scale(wide, 1);
    c.fillStyle = celShade(co.dark, 0.3);
    c.beginPath();
    c.ellipse(-0.4 * f, 0, 6.8, 7 + p.breath * 0.08, 0, Math.PI, 0);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      oval(c, -1.2, -0.5, 6.6, 6.9, co.dark);
      for (const [x, dy, r] of TURTLE_PLATES)
        oval(c, (x + 0.8) * lerp(0.9, 1, f) - 0.8 * f, dy - 1.4, r, r * 0.86, co.accent);
      c.restore();
    }
    oval(c, -0.4 * f, 0.1, 7.2, 1.2, lighten(co.accent, 0.2));
    c.restore();
    if (!beyond && (tuck >= 0.5 || f <= 0.45)) turtleHead(c, p, skin, hx, hy);
    setMount(hx, hy, 2.9, 0, hx - 1.7 * f, hy + 1.9, 1.7, 0.5 * f);
    setBack(-0.6 * f, y - 4.2, 4.4);
    return setEyes(hx + 3 * on(0.3), hy - 0.2, 1.1);
  },
};

function turtleHead(c: Ctx, p: PetPose, skin: string, x: number, y: number) {
  c.save();
  c.translate(x, y);
  vol(c, 0, 0, 3, 2.7, skin);
  if (facesUs()) {
    for (const e of SIDES) cheekOn(c, 0.9 + e * 1.7, 0.9, 0.5, 0.34, 3, "rgba(255,110,130,0.4)");
    for (const e of SIDES) eyeOn(c, 0.9 + e * 1.1, -0.2, 0.66, 3, p.shut);
    mouthOn(c, 1, 1, 0.6, 3, p.yawn);
  }
  c.restore();
}

const komodo = four({
  len: 9.4,
  rh: 2.8,
  rs: 2.7,
  leg: 1.5,
  lw: 1.9,
  hr: 3.2,
  flat: 0.78,
  hx: 3.2,
  hy: -2.2,
  ear: "none",
  tail: "lizard",
  paw: "dark",
  muzzle: 0.72,
  long: 0.7,
  nose: "#3d3c2a",
  hide(c, co, hx, hy, sx, sy) {
    spots(
      c,
      co.dark,
      hx,
      hy,
      sx,
      sy,
      [0, -1.6, 0.7, 0.24, -1.9, 0.8, 0.5, -1.7, 0.7, 0.76, -1.9, 0.8, 0.38, -0.3, 0.5],
    );
  },
  over(c, p, co, m) {
    // The tongue: a quick forked flick, more often while it sniffs.
    const beat = p.t ? (p.t / 1000 + p.seed) % (p.sniff > 0.3 ? 0.7 : 2.6) : 9;
    const out = beat < 0.36 && p.nap < 0.2 ? Math.sin((beat / 0.36) * Math.PI) : 0;
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    if (out > 0.05 && ratio > 0.2) {
      const x = m.hr * 1.66 * Math.min(1, ratio);
      const l = 3.4 * out;
      const y = m.hr * 0.34;
      stroke(c, co.accent, 0.7, x, y, x + l, y + 0.3);
      stroke(c, co.accent, 0.55, x + l, y + 0.3, x + l + 1, y - 0.4);
      stroke(c, co.accent, 0.55, x + l, y + 0.3, x + l + 1, y + 0.9);
    }
    c.restore();
    // A low crest down the spine.
    for (let i = 0; i < 5; i++) {
      const k = (i - 2) * 1.7;
      const px = m.bx + k * Math.cos(m.brot) * p.f;
      const py = m.by - 0.6 + k * Math.sin(m.brot) + k * p.e * FLOOR * 0.8;
      poly(c, co.dark, px - 0.8, py + 0.6, px - 0.2, py - 1, px + 0.8, py + 0.6);
    }
  },
});

const axolotl = four({
  len: 6.6,
  rh: 2.3,
  rs: 2.5,
  leg: 1.1,
  lw: 1.4,
  hr: 4.4,
  flat: 0.78,
  hx: 2.2,
  hy: -2.6,
  ear: "none",
  tail: "fin",
  swims: true,
  muzzle: 0,
  nose: "rgba(0,0,0,0)",
  under(c, p, co, _hx, _hy, sx, sy) {
    // Frilled gills, three a side, waving out of step.
    const x = sx + 2.2 * p.f;
    const y = sy - 2.6 + 2.2 * p.e * FLOOR;
    for (const e of SIDES)
      for (let i = 0; i < 3; i++) {
        const w = p.t ? Math.sin(p.t / 260 + i * 0.8 + e) * 0.12 : 0;
        const way = -Math.PI / 2 + e * (0.62 + i * 0.42) + w - p.drag * 0.3 * p.f - p.bounce * 0.1;
        const x0 = x + e * 3;
        const y0 = y - 0.6 + i * 0.7;
        const x1 = x0 + Math.cos(way) * 4;
        const y1 = y0 + Math.sin(way) * 4;
        stroke(c, co.accent, 1.5, x0, y0, x1, y1);
        for (const k of [0.45, 0.75, 1]) oval(c, lerp(x0, x1, k) + e * 0.3, lerp(y0, y1, k), 0.9, 0.6, co.accent, way);
      }
  },
  hide(c, co, hx, hy, sx, sy) {
    spots(c, co.dark, hx, hy, sx, sy, [0.1, -1.2, 0.5, 0.5, -1, 0.4, 0.8, -1.4, 0.45]);
  },
});

const dragon = four({
  len: 5.4,
  rh: 3.2,
  rs: 2.9,
  leg: 2.4,
  lw: 1.9,
  hr: 4.2,
  hx: 1.9,
  hy: -4.6,
  ear: "none",
  tail: "whip",
  muzzle: 0.5,
  nose: "#5b1f24",
  over(c, p, co, m) {
    // Horns, a crest, and a wing that flaps on the move and folds to sleep.
    c.save();
    c.translate(m.hx, m.hy);
    c.rotate(m.rot);
    for (const e of SIDES) {
      const x = m.hr * (0.18 * Math.cos(p.head) + e * 0.5);
      c.fillStyle = "#fff0cc";
      c.beginPath();
      c.moveTo(x - 0.9, -m.hr * 0.72);
      c.quadraticCurveTo(x - 0.8 * p.f - p.drag * 0.4, -m.hr * 1.3, x - 1.3 * p.f + e * 0.5, -m.hr * 1.56);
      c.quadraticCurveTo(x + 0.5, -m.hr * 1.3, x + 0.8, -m.hr * 0.7);
      c.fill();
    }
    for (const [x, y] of [
      [-0.9, -0.42],
      [-1.02, 0.06],
    ] as const)
      if (p.f > 0.5)
        poly(
          c,
          co.accent,
          x * m.hr + 0.6,
          y * m.hr - 0.8,
          x * m.hr - 1.6,
          y * m.hr - 0.5,
          x * m.hr + 0.6,
          y * m.hr + 0.9,
        );
    c.restore();
    if (p.f >= 0.5) dragonWings(c, p, co, m.bx - 0.4 * p.f, m.by + 0.6);
  },
  under(c, p, co, hx, hy, sx, sy) {
    // End on, both wings show, behind it.
    if (p.f < 0.5) dragonWings(c, p, co, (hx + sx) / 2, (hy + sy) / 2 - 1.6);
  },
});

/** The dragon's near wing, and its far one as it comes round: they beat as it runs and fold asleep. */
function dragonWings(c: Ctx, p: PetPose, co: Coat, x: number, y: number) {
  const flap = p.t ? Math.sin(p.walk > 0.3 ? p.phase * 2 : p.t / 420) * (0.14 + p.walk * 0.4 + p.hop) * (1 - p.nap) : 0;
  for (const e of SIDES) {
    const wide = e > 0 ? lerp(0.75, 1, p.f) : -0.75 * (1 - p.f * 1.8);
    if (e < 0 && wide > -0.12) continue;
    c.save();
    c.translate(x, y);
    c.scale(wide, 1);
    c.rotate(-0.25 + flap + p.nap * -0.7);
    c.scale(1 - p.nap * 0.25, 1);
    c.fillStyle = celShade(co.dark, 0.1);
    c.beginPath();
    c.moveTo(1, 0.6);
    c.quadraticCurveTo(-0.4, -6, -4.2, -8);
    c.quadraticCurveTo(-7.6, -6.6, -8.6, -3.4);
    c.quadraticCurveTo(-6.4, -3.6, -5.6, -1.2);
    c.quadraticCurveTo(-3.6, -2, -2.4, 0.6);
    c.fill();
    arc3(c, co.body, 1.2, 0.8, 0.2, -0.6, -6, -4.2, -7.8);
    arc3(c, co.body, 0.8, -4.2, -7.8, -5.4, -4.4, -5.5, -1.6);
    c.restore();
  }
}

// ---------------------------------------------------------------------------------------------
// Birds

/** Two webbed or clawed feet where they stand, under legs down from the body at `y` (0 for none). */
function birdFeet(c: Ctx, p: PetPose, fill: string, w = 1.9, y = 0) {
  if (p.nap > 0.6) return;
  const hide = Math.max(p.sit, p.lie) * 0.6;
  for (let n = 0; n < 2; n++) {
    const i = n === 0 ? 1 - p.near : p.near;
    const x = p.feet[i * 3]!;
    const z = p.feet[i * 3 + 2]!;
    const fy = p.feet[i * 3 + 1]! - z;
    const colour = n === 0 ? celShade(fill, 0.2) : fill;
    if (y < 0) stroke(c, colour, 1, x * 0.4, y, x, fy - 0.6);
    // Toes hang as it swings.
    oval(c, x + 0.5 * p.f, fy - 0.45 + hide * 0.2, w * (0.7 + 0.3 * p.f), 0.75, colour, Math.min(0.7, z * 0.3) * p.f);
  }
}

/** How far a waddler rolls over the foot that bears it, and how high it comes between steps. */
const waddle = (p: PetPose): number => Math.sin(p.phase + 0.6) * p.walk;
const spring2 = (p: PetPose): number => (0.5 - 0.5 * Math.cos(2 * p.phase - 1.1)) * p.walk;

type Bird = {
  /** Body half sizes and centre height; the head's radius and place (0 radius: the body is the head). */
  bw: number;
  bh: number;
  by: number;
  hr: number;
  hx: number;
  hy: number;
  beak: number;
  /** A wing's length, in body half widths. */
  wing: number;
  feet: number;
  /** A mallard's green head. */
  hood?: boolean;
};

/** A round-bodied bird: it waddles, holds its head still between thrusts, runs on open wings and tucks in to sleep. */
function bird(c: Ctx, b: Bird, p: PetPose, co: Coat): Mount {
  const { f, e } = p;
  turnFace(p, 0.36);
  const rock = waddle(p) * 0.13;
  const low = Math.max(p.sit * 0.55, p.lie * 0.8, p.nap);
  const y = b.by + low * 1.6 - spring2(p) * 1.1;
  birdFeet(c, p, co.accent, b.feet, y + b.bh * 0.6);
  c.save();
  c.rotate(rock + (p.tip * 0.12 + p.drag * 0.05) * f);
  const back = -e * 1.4;
  // Tail tuft, wagging after a stop.
  const wag = p.t ? Math.sin(p.t / 90) * (p.ear * 0.5 + p.wag * 0.35 * (1 - p.walk)) : 0;
  const tuft = () =>
    poly(
      c,
      co.dark,
      -b.bw * 0.7 * f - b.bw * 0.3 * (1 - f),
      y - b.bh * 0.3 + back * 0.6,
      -b.bw * 1.42 * f + wag * (1 - f),
      y - b.bh * 0.75 + wag * f + back,
      -b.bw * 1.2 * f + (wag + b.bw * 0.2) * (1 - f),
      y + b.bh * 0.05 + back,
      -b.bw * 0.6 * f + b.bw * 0.3 * (1 - f),
      y + b.bh * 0.3 + back * 0.4,
    );
  const beyond = e < -0.3;
  if (beyond) birdHead(c, b, p, co, y);
  else tuft();
  vol(c, 0, y, b.bw * lerp(0.86, 1, f) * (1 + p.breath * 0.012), b.bh * (1 + p.breath * 0.022), co.body);
  if (!beyond) oval(c, b.bw * 0.34 * f, y + b.bh * 0.22, b.bw * 0.6, b.bh * 0.66, co.belly);
  // The wings: shaken out while it stretches, open and beating on the run, held in on the waddle.
  const flap =
    p.stretch * (0.7 + 0.5 * Math.sin(p.t / 60)) +
    p.walk * (0.3 + p.run * 0.35 + Math.sin(p.phase * 2) * (0.14 + p.run * 0.3)) +
    p.shake * 0.5 +
    p.hop * 0.9 +
    p.scratch * 0.3;
  for (const side of SIDES) {
    // The far wing only shows as it comes round.
    const show = side > 0 ? 1 : 1 - f * 1.4;
    if (show <= 0.05) continue;
    c.save();
    c.translate(-side * (b.bw * 0.14 * f + b.bw * 0.72 * (1 - f)), y - b.bh * 0.34);
    c.scale(side * lerp(0.62, 1, f) * Math.min(1, show * 2), 1);
    c.rotate(0.32 + flap - (1 - f) * 0.5);
    oval(c, -b.bw * b.wing * 0.42, b.bh * 0.3, b.bw * b.wing * 0.56, b.bh * 0.44, celShade(co.dark, 0.08), 0.18);
    c.restore();
  }
  if (beyond) tuft();
  else birdHead(c, b, p, co, y);
  const m = mount;
  // What it wears goes where the body has rolled to.
  c.restore();
  setMount(m.hx, m.hy, b.hr, m.rot, m.hx * 0.7, m.hy + b.hr * 0.86, b.hr * 0.72, 0.12 * f);
  setBack(-b.bw * 0.4 * f, y - b.bh * 0.62, b.bw * 0.8, -0.2 * f);
  return setEyes(m.hx + b.hr * on(0.36), m.hy - b.hr * 0.06, b.hr * 0.38 * seen(0.36));
}

/** A bird's head: thrust forward and held as the body catches up, pecking, preening, or turned onto its back asleep. */
function birdHead(c: Ctx, b: Bird, p: PetPose, co: Coat, y: number) {
  const { f, e } = p;
  const peck = p.sniff * (0.7 + 0.3 * Math.sin(p.t / 90));
  // Quick forward, slow back.
  const u = p.phase * 2;
  const thrust = (Math.cos(u) + 0.35 * Math.cos(u * 2 - 0.8)) * 0.55 * p.walk;
  const preen = p.groom * (0.85 + 0.15 * (p.t ? Math.sin(p.t / 110) : 0));
  let hx = b.hx + thrust + p.look * 0.4 + p.drag * 0.5;
  let hy = y + b.hy - p.look * 0.4 - p.pat * 0.4 + spring2(p) * 0.6;
  hx = lerp(hx, b.hx + 1.4, peck);
  hy = lerp(hy, Math.min(-b.hr * 0.9, y + b.hy * 0.1), peck);
  hx = lerp(hx, b.hx * 0.2 - 0.6, preen);
  hy = lerp(hy, y + b.hy * 0.7, preen);
  hx = lerp(hx, b.hx * 0.6, p.nap);
  hy = lerp(hy, y + b.hy * 0.62, p.nap);
  hy += hx * e * FLOOR;
  hx *= f;
  const rot = (peck * 0.5 + preen * 0.6 - p.look * 0.18 - p.yawn * 0.3) * (0.3 + 0.7 * f) - waddle(p) * 0.08;
  c.save();
  c.translate(hx, hy);
  c.rotate(rot);
  vol(c, 0, 0, b.hr, b.hr * 0.95, co.body);
  if (b.hood) vol(c, 0, 0, b.hr, b.hr * 0.95, co.dark);
  if (facesUs()) {
    const { hr } = b;
    const open = p.yawn * 1.2;
    const bx = hr * out(0.72);
    const long = b.beak * lerp(0.62, 1, clamp01(ratio));
    for (const s of SIDES)
      cheekOn(c, hr * (0.4 + s * 0.62), hr * 0.34, hr * 0.16, hr * 0.11, hr, "rgba(255,110,130,0.4)");
    for (const s of SIDES) eyeOn(c, hr * (0.36 + s * 0.38), -hr * 0.06, Math.max(0.6, hr * 0.17), hr, p.shut);
    oval(c, bx, hr * 0.3 + open * 0.7, long * 0.85, b.beak * 0.36, shade(co.accent, -0.14), open * 0.25);
    oval(c, bx + long * 0.12 * clamp01(ratio), hr * 0.2 - open * 0.2, long, b.beak * 0.4, co.accent, -open * 0.2);
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
  mount.rot = rot;
}

const DUCK: Bird = { bw: 5.3, bh: 3.9, by: -4.6, hr: 3.7, hx: 2.8, hy: -5.4, beak: 2.2, wing: 1.1, feet: 1.9 };
const MALLARD: Bird = { ...DUCK, hood: true };
const duck: PetArt = {
  width: 6.4,
  draw: (c, p, co) => bird(c, co.dark === "#2f8a5b" ? MALLARD : DUCK, p, co),
};

const CHICK: Bird = { bw: 4.2, bh: 3.9, by: -4.6, hr: 3.6, hx: 1.2, hy: -3.4, beak: 1.2, wing: 0.8, feet: 1.4 };
const chick: PetArt = {
  width: 4.8,
  draw(c, p, co) {
    const m = bird(c, CHICK, p, co);
    // The tuft springs a beat late.
    const s = (p.bounce * 0.5 + p.drag * 0.6) * p.f;
    for (const k of [-0.5, 0.2, 0.9])
      arc3(
        c,
        co.dark,
        0.9,
        m.hx + k * 0.6,
        m.hy - 3.1,
        m.hx + k * 0.6 - s * 0.4,
        m.hy - 4.4,
        m.hx + k * 1.4 - s,
        m.hy - 5 + s * 0.3,
      );
    return m;
  },
};

const penguin: PetArt = {
  width: 5.4,
  draw(c, p, co) {
    // Upright, flippers out for balance: a proper side-to-side waddle, leaning into a run.
    const { f, e } = p;
    turnFace(p, 0.26);
    const low = Math.max(p.sit * 0.3, p.lie * 0.6, p.nap * 0.9);
    const y = -6.6 + low * 1.4 - spring2(p) * 0.8;
    birdFeet(c, p, co.accent, 1.8);
    c.save();
    c.rotate(waddle(p) * 0.2 + (p.tip * 0.14 + p.drag * 0.12 + p.sniff * 0.12) * f);
    const beat = p.t ? Math.sin(p.t / 90) * (p.stretch * 0.4 + p.wag * 0.12 * (1 - p.nap)) : 0;
    const open = 0.24 + p.walk * (0.5 + p.run * 0.35) + p.stretch * 1.1 + p.shake * 0.7 + p.hop + beat;
    const beyond = e < -0.3;
    penguinFlipper(c, 4, y - 2.4, -open + waddle(p) * 0.2, celShade(co.dark, 0.1));
    if (beyond) penguinHead(c, p, co, y);
    vol(c, 0, y, 4.9, 6.3 + p.breath * 0.1, co.body);
    if (!beyond) oval(c, 1 * f, y + 1, 3.4, 4.7, co.belly);
    penguinFlipper(c, -4.1, y - 2.4, open + waddle(p) * 0.2, f > 0.4 ? co.dark : celShade(co.dark, 0.1));
    if (!beyond) penguinHead(c, p, co, y);
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy, 4, 0, 0.6 * f, y - 1.8, 3.8, 0);
    setBack(-2.4 * f, y - 1, 3.4, -0.9 * f);
    return setEyes(hx + 4.2 * on(0.26), hy + 0.1, 1.25 * seen(0.26));
  },
};

function penguinFlipper(c: Ctx, x: number, y: number, turn: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  oval(c, 0, 3.2, 1.3, 3.7, fill);
  c.restore();
}

function penguinHead(c: Ctx, p: PetPose, co: Coat, y: number) {
  const hx = (0.9 + p.look * 0.5) * p.f;
  const hy = y - 5 + (p.sniff + p.groom * 0.8) * 1.4 + p.nap * 1.2 - p.look * 0.3 - p.pat * 0.4 + p.e * 0.5;
  c.save();
  c.translate(hx, hy);
  c.rotate((p.sniff * 0.35 + p.groom * 0.4 + p.nap * 0.2 - p.yawn * 0.3) * p.f - waddle(p) * 0.12);
  vol(c, 0, 0, 4.2, 3.8, co.body);
  if (facesUs()) {
    // The white face, heart shaped, and an emperor's gold cheeks.
    for (const e of SIDES) {
      const k = seen((1 + e * 1.3) / 4.2);
      if (k > 0.1) oval(c, 4.2 * on((1 + e * 1.3) / 4.2), 0.4, 1.7 * Math.min(1, k), 2, co.belly);
    }
    if (co.accent === "#ffc93c") cheekOn(c, -2.6, 1.3, 1, 1.5, 4.2, co.accent);
    for (const e of SIDES) cheekOn(c, 1.1 + e * 2, 1.4, 0.55, 0.38, 4.2, "rgba(255,110,130,0.45)");
    for (const e of SIDES) eyeOn(c, 1.1 + e * 1.25, 0.1, 0.72, 4.2, p.shut);
    oval(c, out(1.3), 1.5 + p.yawn * 0.8, 1, 0.5, shade(co.accent, -0.14));
    oval(c, out(1.4), 1.2, lerp(1, 1.2, clamp01(ratio)), 0.62, co.accent);
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

const OWL_FLECKS = [
  [-0.8, 0.8],
  [1.6, 0.8],
  [0.4, 2.4],
  [-1, 3.6],
  [1.9, 3.6],
] as const;

const owl: PetArt = {
  width: 5,
  lift: (p) => p.air * 7,
  draw(c, p, co) {
    // It flies when its person walks and perches when they stop: a few strong beats, then a glide.
    const { f, e } = p;
    turnFace(p, 0.16);
    const fly = p.air;
    const beat = Math.sin(p.flap) * p.beat;
    // Each downstroke lifts it.
    const y = -6.2 - fly * 7 - Math.cos(p.flap + 0.5) * p.beat * fly * 1.1 + Math.max(p.nap, p.lie * 0.6) * 0.8;
    c.save();
    c.translate(0, y);
    c.rotate((fly * 0.24 + p.tip * 0.28) * f);
    const spread = fly * (1.25 - beat * 0.95) + p.stretch * 0.9 + p.shake * 0.5 + p.hop;
    owlWing(c, 1, spread, fly, e < 0 ? co.dark : celShade(co.dark, 0.1));
    // Feet tucked up as it flies, reaching for the floor as it comes down.
    const reach = fly * (1 - fly) * 5;
    for (const x of [-1.4, 1.6])
      oval(c, x * f + (1 - f) * Math.sign(x) * 1.5 - fly * 1.4 * f, 5.9 - fly * 0.7 + reach, 1.3, 0.7, "#f2933a");
    const beyond = e < -0.3;
    if (beyond) owlHead(c, p, co);
    vol(c, 0, 0, 5, 6 + p.breath * 0.1, co.body);
    if (!beyond) {
      oval(c, 0.5 * f, 2, 3.2, 3.4, co.belly);
      if (!lite)
        for (const [x, dy] of OWL_FLECKS) arc3(c, co.dark, 0.6, x * f - 0.6, dy, x * f, dy + 0.6, x * f + 0.6, dy);
    }
    owlWing(c, -1, spread, fly, co.dark);
    if (!beyond) owlHead(c, p, co);
    c.restore();
    setMount(0.2 * f, y - 3.6, 4.4, p.look * 0.26 * f, 0.2 * f, y + 0.2, 4, 0);
    setBack(-2 * f, y - 0.6, 3.6, -0.6 * f);
    return setEyes(4.5 * on(0.16), y - 3.2, 2 * seen(0.16));
  },
};

function owlWing(c: Ctx, e: -1 | 1, spread: number, fly: number, fill: string) {
  c.save();
  c.translate(e * 3.6, -1);
  c.rotate(e * (-0.12 - spread));
  oval(c, e * 0.6, 2.7 + fly * 1.1, 1.9 + fly * 0.4, 4.4 + fly * 1.7, fill);
  c.restore();
}

function owlHead(c: Ctx, p: PetPose, co: Coat) {
  // The head turns a long way round, as owls do.
  c.save();
  c.translate(0.2 * p.f, -3.2 + p.groom * 1.2);
  c.rotate((p.look * 0.26 + p.sniff * 0.16 + p.groom * 0.4) * p.f - (p.air * 0.24 + p.tip * 0.2) * p.f);
  for (const e of SIDES)
    poly(c, co.dark, e * 4.5, 0, e * (4.4 - p.ear * 0.6), -5.2 + p.nap + p.drag * 0.6, e * 0.8, -2.2);
  if (!facesUs()) {
    oval(c, 0, -0.6, 4.6, 3.2, co.body);
    c.restore();
    return;
  }
  for (const e of SIDES) {
    const x0 = 0.5 + p.look * 0.6 + e * 2;
    const k = Math.min(1, seen(x0 / 4.5));
    if (k < 0.15) continue;
    const x = 4.5 * on(x0 / 4.5);
    oval(c, x, 0, 2.3 * k, 2.4, co.belly);
    if (p.shut < 0.72)
      oval(c, x, 0, 1.6 * k, 1.7 * (1 - p.shut * 0.8), co.accent === "#33313d" ? "#5a5666" : co.accent);
    eye(c, x + 0.1, 0.1, 0.95, p.shut, INK, k);
  }
  const bx = 4.5 * on((0.55 + p.look * 0.6) / 4.5);
  poly(c, "#f2933a", bx - 0.85, 0.9, bx + 0.85, 0.9, bx, 2.8);
  c.restore();
}

const PLUMES = [-0.5, 0.5, 0] as const;
const CREST = [-1.4, -0.2, 1] as const;

const phoenix: PetArt = {
  width: 5.4,
  lift: (p) => (1.6 + p.air * 6) * (1 - p.nap * 0.9),
  draw(c, p, co) {
    const { f, e } = p;
    turnFace(p, 0.35);
    const fly = p.air;
    const strong = lerp(0.6, p.beat, fly) * (1 - p.nap);
    const flap = Math.sin(p.flap) * strong;
    const hover =
      (1.4 + fly * 5.4 + (p.t ? Math.sin(p.t / 380) * 0.8 : 0) - Math.cos(p.flap + 0.5) * strong) * (1 - p.nap * 0.9);
    const y = -5.4 - hover;
    c.save();
    c.translate(0, y);
    c.rotate((fly * 0.12 + p.tip * 0.24) * f);
    const beyond = e < -0.3;
    if (!beyond) phoenixTail(c, p, co);
    for (const x of [-0.6, 1.6]) {
      const tx = (x - 0.5) * lerp(0.9, 1, f) + 0.5 * f - fly * 2 * f;
      stroke(c, co.accent, 0.9, x * f, 2.8, tx, 4.6 - fly * 1);
    }
    if (beyond) phoenixHead(c, p, co);
    if (f < 0.6) phoenixWing(c, p, co, flap, -1);
    vol(c, 0, 0, 4.3 * lerp(0.9, 1, f), 3.7, co.body);
    if (!beyond) oval(c, 1.1 * f, 0.9, 2.6, 2.4, co.belly);
    if (beyond) phoenixTail(c, p, co);
    phoenixWing(c, p, co, flap, 1);
    if (!beyond) phoenixHead(c, p, co);
    // Embers drifting off it.
    if (p.t && !lite)
      for (let i = 0; i < 4; i++) {
        const k = (p.t / 1500 + i * 0.25) % 1;
        const r = 0.75 * Math.sin(k * Math.PI);
        oval(c, (-6 - k * 5 - fly * 4) * f + Math.sin(k * 7 + i) * 1.2, 3 - k * 8, r, r, co.accent);
      }
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy + y, 3.3, 0, hx - 1 * f, hy + y + 2.8, 2.4, 0.4 * f);
    setBack(-1 * f, y - 2.4, 3.4, -0.3 * f);
    return setEyes(hx + 3.4 * on(0.35), hy + y - 0.1, 1.15 * seen(0.35));
  },
};

/** Three tail plumes, licking like flame. */
function phoenixTail(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const rest = Math.max(p.sit, p.lie);
  for (let i = 0; i < 3; i++) {
    const k = PLUMES[i]!;
    const w = p.t ? Math.sin(p.t / 230 + k * 3) * 1.1 + Math.sin(p.flap - 1.4 - i * 0.4) * p.air * p.beat : 0;
    const len = i === 0 ? 9 : i === 1 ? 9.4 : 11;
    const ex = (-3 - len + rest * 2.6) * f + k * 7 * (1 - f) + w * 0.6 * (1 - f);
    const ey = 3 + k * 5 * f + w - p.drag * 1.4 * f + rest * 2 - e * (e > 0 ? 7 : 4);
    c.fillStyle = i === 0 ? co.dark : i === 1 ? co.belly : co.body;
    c.beginPath();
    c.moveTo(-2 * f - (1 - f) * 1.2, -0.8);
    c.quadraticCurveTo(-6 * f + k * 4 * (1 - f) - (1 - f), (-1 + k * 3 + w * 0.4) * f + ey * 0.5 * (1 - f), ex, ey);
    c.quadraticCurveTo(
      -6 * f + k * 4 * (1 - f) + (1 - f),
      (2.6 + k * 2.4 + w * 0.4) * f + ey * 0.5 * (1 - f),
      -1.6 * f + (1 - f) * 1.2,
      2 * f,
    );
    c.fill();
    oval(c, ex + 1 * f, ey - 0.2, 1.1, 0.9, co.accent);
  }
}

function phoenixWing(c: Ctx, p: PetPose, co: Coat, flap: number, side: -1 | 1) {
  const f = p.f;
  c.save();
  c.translate(-side * (0.6 * f + 2 * (1 - f)), -1.4);
  c.scale(side * lerp(0.8, 1, f), 1);
  const rest = Math.max(p.sit, p.lie);
  c.rotate(0.3 - flap * 0.85 - p.nap * 1.1 - rest * (1 - p.stretch) * 0.35 - p.air * 0.15);
  for (let i = 0; i < 3; i++) {
    const k = i === 0 ? 1 : i === 1 ? 0.72 : 0.42;
    // The tips bend a beat behind.
    const bend = Math.cos(p.flap) * p.beat * p.air * 1.6 * k;
    c.fillStyle = i === 0 ? co.dark : i === 1 ? co.body : co.accent;
    c.beginPath();
    c.moveTo(1.4, 0.6);
    c.quadraticCurveTo(-1, -5 * k, -6.4 * k, -6.4 * k + bend);
    c.quadraticCurveTo(-6 * k, -2.4 * k + bend * 0.4, -3.4 * k, 1.4);
    c.fill();
  }
  c.restore();
}

function phoenixHead(c: Ctx, p: PetPose, co: Coat) {
  const hx = (3 + p.look * 0.4 - p.groom * 2) * p.f;
  const hy =
    -4.6 +
    (p.sniff + p.groom) * 2 +
    p.nap * 1.6 -
    p.look * 0.3 +
    p.e * 1.4 +
    Math.cos(p.flap + 0.5) * p.beat * p.air * 0.6;
  c.save();
  c.translate(hx, hy);
  c.rotate((p.sniff * 0.4 + p.groom * 0.5 + p.nap * 0.3 - p.air * 0.1) * p.f);
  // A crest of flame.
  for (let i = 0; i < 3; i++) {
    const x = CREST[i]! + 0.2 * (1 - p.f);
    const h = i === 1 ? 4.6 : 3.5;
    const w = p.t ? Math.sin(p.t / 140 + x * 2) * 0.5 : 0;
    const trail = p.drag * 1.6 * p.f;
    c.fillStyle = co.accent;
    c.beginPath();
    c.moveTo(x - 0.9, -2.2);
    c.quadraticCurveTo(x - 1 * p.f + w, -2.4 - h * 0.6, x - 0.8 * p.f + w - trail, -2.4 - h + trail * 0.4);
    c.quadraticCurveTo(x + 0.9 + w * 0.5, -2.4 - h * 0.5, x + 0.9, -2.2);
    c.fill();
  }
  vol(c, 0, 0, 3.4, 3.2, co.body);
  if (facesUs()) {
    for (const e of SIDES) cheekOn(c, 1.2 + e * 1.9, 1, 0.5, 0.36, 3.4, "rgba(255,240,200,0.6)");
    for (const e of SIDES) eyeOn(c, 1.2 + e * 1.15, -0.1, 0.66, 3.4, p.shut);
    const k = clamp01(ratio);
    poly(
      c,
      co.accent,
      1.8 * k - 0.9 * (1 - k),
      0.4,
      4.6 * k,
      1.2 + p.yawn * 0.4 + (1 - k),
      1.8 * k + 0.9 * (1 - k),
      lerp(0.4, 1.9, k),
    );
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

/** Cenderawasih, the bird of paradise: long golden plumes that open like a fan when it dances. */
const paradiseBird: PetArt = {
  width: 5.2,
  draw(c, p, co) {
    const { f, e } = p;
    turnFace(p, 0.33);
    // At rest it shows off now and then: the fan opens on the stretch and the look.
    const rest = Math.max(p.sit, p.lie);
    const show = clamp01(p.stretch + Math.max(0, p.look) * 0.6 + p.shake + p.hop) * (1 - p.nap);
    const y = -5.8 + p.crouch * 1.2 + rest * 0.8 + p.nap * 1.2;
    const sway = p.t ? Math.sin(p.t / 540) : 0;
    const shimmer = show * (p.t ? Math.sin(p.t / 46) * 0.05 : 0);
    const climb = p.air > 0 ? -Math.cos(p.phase) * p.air : 0;
    const beyond = e < -0.3;
    c.save();
    c.translate(0, y);
    c.rotate(climb * 0.2 * f);
    const plumes = () => {
      // Two wire feathers with little discs.
      for (const s of SIDES) {
        const ex = (-11 - p.drag * 2 + s * 0.8) * f + s * 5 * (1 - f);
        const ey = 2.6 + s * 2.2 * f + sway * 1.2 - p.walk * 1.4 + climb * 2 - e * 5;
        arc3(c, co.dark, 0.5, -3 * f, 0.6, -8 * f + s * 3 * (1 - f), (4 + s * 2 + sway) * f - e * 2, ex, ey);
        oval(c, ex, ey, 0.9, 0.9, co.accent);
      }
      // The plumes: soft, layered, spreading.
      for (let i = 0; i < 6; i++) {
        const k = i / 5 - 0.5;
        const way =
          Math.PI * (0.94 + show * 0.2) +
          k * (0.5 + show * 1.3) +
          sway * 0.05 * (i - 2) +
          shimmer * (i % 2 ? 1 : -1) -
          climb * 0.14;
        const l = 9.6 - Math.abs(k) * 2.4 + show * 1.6;
        c.save();
        c.translate(-1.8 * f, 0.2);
        // End on they stand up behind it, or hang down our side of it.
        c.rotate(lerp(e > 0 ? Math.PI * 1.5 + k * 1.6 : Math.PI * 0.5 + k * 1.2, way - p.drag * 0.12, smoothOpen(f)));
        const r = l * lerp(0.75, 1, f);
        oval(c, r * 0.55, 0, r * 0.55, 1.25, i % 2 ? co.belly : lighten(co.belly, 0.36));
        oval(c, r * 0.96, 0, 1.2, 0.7, "#fffbe8");
        c.restore();
      }
    };
    if (!beyond) plumes();
    // Legs folding in the air and reaching to land.
    const drop = Math.max(0.6, -y - 0.8) - p.air * 1.6;
    for (const x of [-0.6, 1.4]) {
      const at = (x - 0.4) * lerp(1.1, 1, f) + 0.4 * f;
      const tx = at + climb * 1.8 * f;
      if (rest < 1) stroke(c, "#e89a5a", 0.9, at, 2.4, tx, drop);
      oval(c, tx + 0.5 * f, drop + 0.35, 1.3, 0.6, "#e89a5a");
    }
    if (beyond) paradiseHead(c, p, co, show);
    vol(c, 0, 0, 4.1, 3.5, co.body);
    const open = show * 0.5 + p.air * (0.9 + Math.sin(p.phase * 3) * 0.7);
    for (const s of SIDES) {
      if (s < 0 && f > 0.6) continue;
      c.save();
      c.translate(-s * (0.4 * f + 2.4 * (1 - f)), -0.8);
      c.scale(s * lerp(0.7, 1, f), 1);
      c.rotate(0.3 + open);
      oval(c, -2, 0.8, 3, 1.7, co.dark, 0.1);
      c.restore();
    }
    if (beyond) plumes();
    else paradiseHead(c, p, co, show);
    c.restore();
    const { hx, hy } = mount;
    setMount(hx, hy + y, 3.2, 0, hx - 1 * f, hy + y + 2.6, 2.3, 0.4 * f);
    setBack(-1 * f, y - 2.2, 3.2, -0.25 * f);
    return setEyes(hx + 3.3 * on(0.33), hy + y - 0.2, 1.1 * seen(0.33));
  },
};
const smoothOpen = (f: number): number => clamp01(f * 1.5) ** 2 * (3 - 2 * clamp01(f * 1.5));

function paradiseHead(c: Ctx, p: PetPose, co: Coat, show: number) {
  const hx = (2.8 + p.look * 0.5 - p.groom * 1.8) * p.f;
  const hy = -4.2 + (p.sniff + p.groom * 0.7) * 2.6 + p.nap * 1.8 - show * 0.6 + p.crouch * 0.5 + p.e * 1.2;
  c.save();
  c.translate(hx, hy);
  c.rotate((p.sniff * 0.5 + p.groom * 0.5 - show * 0.2 + p.nap * 0.3) * p.f);
  vol(c, 0, 0, 3.3, 3.1, "#ffd84e");
  if (facesUs()) {
    // An emerald throat.
    if (!lite) {
      c.save();
      c.beginPath();
      c.ellipse(0, 0, 3.3, 3.1, 0, 0, TAU);
      c.clip();
      oval(c, out(1.4), 2.6, 3.2, 2.1, co.accent === "#ffd447" ? "#1f9a68" : co.accent);
      c.restore();
    }
    for (const e of SIDES) eyeOn(c, 1.1 + e * 1.1, -0.2, 0.64, 3.3, p.shut);
    const k = clamp01(ratio);
    poly(
      c,
      "#9fc4d8",
      1.9 * k - 0.8 * (1 - k),
      0.2,
      5 * k,
      1.2 + p.yawn * 0.5 + (1 - k),
      1.9 * k + 0.8 * (1 - k),
      lerp(0.2, 1.7, k),
    );
  }
  c.restore();
  mount.hx = hx;
  mount.hy = hy;
}

// ---------------------------------------------------------------------------------------------
// Everything else

const frog: PetArt = {
  width: 6.4,
  draw(c, p, co) {
    // Real leaps: gathered on its haunches, a stretch into the air, front feet down first.
    const { f, e } = p;
    turnFace(p, 0.3);
    const { air, crouch } = p;
    const u = p.phase;
    const y = -4.4 + crouch * 0.9 + Math.max(p.nap, p.lie * 0.5) * 0.9;
    const tilt = (air > 0 ? -Math.cos(u) * 0.42 * Math.min(1, air * 2.4) : -p.tip * 0.1) * f;
    const throat = (p.t ? Math.max(0, Math.sin(p.t / 300)) : 0) * (1 - p.walk);
    const beyond = e < -0.3;
    const wide = lerp(0.9, 1, f);
    c.save();
    c.translate(0, y);
    c.rotate(tilt);
    // Hind legs: folded springs that kick out behind as it leaves, and fold again as it comes down.
    const kick = air > 0 ? Math.sin(Math.min(1, u / 2.1) * Math.PI) * 5.2 : 0;
    const legs = () => {
      stroke(
        c,
        celShade(co.body, 0.24),
        2.6,
        -2.8 * f - 2.6 * (1 - f),
        1,
        (-5 - kick * 0.4) * f - 4.4 * (1 - f),
        1.4 + kick * 0.2,
        (-4.4 - kick) * f - 4.6 * (1 - f),
        3.4 + kick * 0.3 * f,
      );
      oval(
        c,
        (-3.8 - kick) * f - 4.6 * (1 - f),
        3.8 + kick * 0.34 * f + kick * 0.4 * (1 - f),
        2.3,
        0.85,
        co.dark,
        kick * 0.1 * f,
      );
      if (f > 0.6) return;
      // The other one, as it comes round.
      stroke(c, celShade(co.body, 0.24), 2.6, 2.6 * (1 - f), 1, 4.6 * (1 - f), 3.4);
      oval(c, 4.6 * (1 - f), 3.8 + kick * 0.4 * (1 - f), 2.3 * (1 - f), 0.85, co.dark);
    };
    if (!beyond) legs();
    vol(c, 0, 0, 5.8 * wide, 4 - crouch * 0.4, co.body);
    if (!beyond) oval(c, 1.2 * f, 1.3, 4, 2.4 + throat * 0.5, co.belly);
    if (f > 0.35) vol(c, -3 * f, 1.1, 2.4 - kick * 0.1, 2.3, co.body);
    // Front feet, tucked back, then reaching to land.
    const reach = air > 0 ? -Math.cos(u) * 2.6 * Math.min(1, air * 2) : 0;
    for (let n = 0; n < 2; n++) {
      const near = n === 1;
      const x = (near ? 2.2 : 3.6) * f + (near ? -2.4 : 2.4) * (1 - f);
      const skin = near ? co.body : celShade(co.body, 0.24);
      const fx = x + reach * f;
      stroke(c, skin, 1.5, x - 0.6 * f, 1.8, fx, 3.8 - air * 0.6);
      oval(c, fx + 0.4 * f, 4 - air * 0.6, 1.5, 0.62, near ? co.dark : celShade(co.dark, 0.2));
    }
    if (beyond) legs();
    for (const s of SIDES) {
      const x = 5.8 * on((1.3 + s * 2.4 + p.look * 0.4) / 5.8) * (beyond ? 0.5 : 1) + (beyond ? s * 2.2 : 0);
      const ey = -3.6 - p.look * 0.2 + p.nap * 0.4 + crouch * 0.3;
      vol(c, x, ey, 2, 2, co.body);
      if (!facesUs()) continue;
      if (p.shut < 0.72) oval(c, x + 0.2 * f, ey - 0.1, 1.4, 1.5 * (1 - p.shut * 0.8), "#ffffff");
      eye(c, x + 0.3 * f, ey, 0.9, p.shut);
    }
    if (facesUs()) {
      for (const s of SIDES) cheekOn(c, 1.4 + s * 3.6, -0.8, 0.8, 0.5, 5.8, co.accent);
      const mx = 1.6 * ratio;
      if (p.yawn > 0.1) mouth(c, mx, -0.9, 1.1, p.yawn);
      else arc3(c, celShade(co.dark, 0.3), 0.7, mx - 2.6, -1, mx, 0.7, mx + 2.6, -1);
    }
    c.restore();
    setMount(1 * f, y - 2.6, 4, tilt, 1.4 * f, y + 1.6, 4, 0);
    setBack(-3.8 * f, y - 1.4, 3, tilt - 0.1 * f);
    return setEyes(1.6 * ratio, y - 3.5, 2.4);
  },
};

const slime: PetArt = {
  width: 6.8,
  draw(c, p, co) {
    // A jelly dome: squash on landing, stretch in the air, a wobble that runs on after a stop.
    const { f } = p;
    turnFace(p, 0.2);
    const wob = p.t ? Math.sin(p.t / 260) * 0.05 * (1 - p.walk) : 0;
    const flat =
      p.crouch * 0.22 +
      p.nap * 0.3 +
      Math.max(p.sit, p.lie * 2.4) * 0.06 -
      p.air * 0.2 +
      wob -
      p.stretch * 0.24 -
      p.hop * 0.2 -
      p.bounce * 0.05 +
      p.pat * 0.08;
    const w = 6.2 * (1 + flat * 0.7);
    const h = 8.6 * (1 - flat);
    // The top trails the way it goes, and runs on when it stops.
    const lean = (p.drag * -1.5 + p.tip * -1.6) * f + p.shake * Math.sin(p.t / 40) * 1.6;
    c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
    slimeDome(c, 0, w, h, lean);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      c.fillStyle = co.body;
      slimeDome(c, -0.9, w * 0.96, h * 0.96, lean);
      c.fill();
      // Two bubbles rising through it.
      for (let i = 0; i < 2; i++) {
        const k = p.t ? (p.t / 2600 + i * 0.5) % 1 : 0.3 + i * 0.4;
        oval(c, -2.6 * f + i * 1.8 + Math.sin(k * 6) * 0.4, -0.6 - k * h * 0.8, 0.8 - i * 0.2, 0.8 - i * 0.2, co.belly);
      }
      c.restore();
      oval(c, -w * 0.44 + lean * 0.6, -h * 0.72, 1.4, 0.8, co.belly, -0.6);
    }
    const ey = -h * 0.46 - p.look * 0.4;
    const ex = 1.2 + p.look * 0.4;
    c.save();
    c.translate(lean * 0.4, 0);
    if (facesUs()) {
      for (const e of SIDES) cheekOn(c, ex + e * 3.1, ey + 1.3, 0.7, 0.45, 6, "rgba(255,110,130,0.45)");
      for (const e of SIDES) eyeOn(c, ex + e * 1.8, ey, 0.92, 6, p.shut, co.accent);
      mouthOn(c, ex, ey + 1.3, 0.8, 6, p.yawn, co.accent);
    }
    c.restore();
    setMount(lean * 0.8, -h * 0.56, h * 0.46, 0, 0.4 * f, -h * 0.2, w * 0.86, 0);
    setBack(-w * 0.4 * f, -h * 0.6, 3.4, -0.4 * f);
    return setEyes(6 * on(ex / 6) + lean * 0.4, ey, 1.8 * seen(ex / 6));
  },
};

function slimeDome(c: Ctx, dx: number, w: number, h: number, lean: number) {
  c.beginPath();
  c.moveTo(-w + dx, 0);
  c.bezierCurveTo(-w * 1.16 + dx, -h * 0.62, -w * 0.7 + lean + dx, -h, lean + dx, -h);
  c.bezierCurveTo(w * 0.7 + lean + dx, -h, w * 1.16 + dx, -h * 0.62, w + dx, 0);
  c.quadraticCurveTo(dx, 1.1, -w + dx, 0);
  c.closePath();
}

const ghost: PetArt = {
  width: 4.6,
  lift: (p) => 3 + p.air * 2,
  draw(c, p, co) {
    const { f } = p;
    turnFace(p, 0.3);
    const float =
      2.8 + p.air * 2 + (p.t ? Math.sin(p.t / 520) * 1.1 + Math.sin(p.flap * 0.5) * 0.7 * p.air : 0) - p.nap * 1.6;
    const y = -float;
    const h = 12.6 * (1 - p.nap * 0.2 + p.stretch * 0.1 - p.lie * 0.08);
    // The hem streams out behind, a beat after the rest of it.
    const drag = (p.drag * 3.6 - p.bounce * 0.2) * f;
    const lean = p.tip * 0.16 * f + p.air * 0.1 * f;
    c.save();
    c.translate(0, y);
    c.rotate(lean);
    c.fillStyle = lite ? co.body : co.dark;
    ghostSheet(c, p, 0, 0, h, drag);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      c.fillStyle = co.body;
      ghostSheet(c, p, -1.3, -0.9, h, drag);
      c.fill();
      c.restore();
    }
    // Little arms, up for a boo when it stretches, out behind when it flies.
    const up = p.stretch * 3.4 + p.look * 0.8 + p.hop * 3 + p.groom * 1.6 - p.air * 0.6;
    const ax = lerp(5, 5.4, f);
    vol(c, ax - drag * 0.3, -5.6 - up, 1.6, 1.2, co.body, -0.5);
    vol(c, -ax + 0.6 * f - drag * 0.3, -5.2 - up, 1.6, 1.2, co.body, 0.5);
    const ex = 1.7 + p.look * 0.5;
    const ey = -h * 0.62 - p.look * 0.3;
    if (facesUs()) {
      for (const e of SIDES) cheekOn(c, ex + e * 2.8, ey + 1.7, 0.9, 0.55, 5.6, co.accent);
      for (const e of SIDES) eyeOn(c, ex + e * 1.6, ey, 1, 5.6, p.shut);
      const k = seen(ex / 5.6);
      if (k > 0.3)
        oval(
          c,
          5.6 * on(ex / 5.6),
          ey + 2.4,
          (0.7 + p.stretch * 0.5) * Math.min(1, k),
          0.8 + p.stretch * 0.8 + p.yawn * 0.6,
          INK,
        );
    }
    c.restore();
    setMount(0.4 * f, y - h * 0.66, 4.6, lean, 0.6 * f, y - h * 0.34, 4.8, 0);
    setBack(-3 * f, y - h * 0.5, 3.6, -0.5 * f);
    return setEyes(5.6 * on(ex / 5.6), y + ey, 1.6 * seen(ex / 5.6));
  },
};

function ghostSheet(c: Ctx, p: PetPose, dx: number, dy: number, h: number, drag: number) {
  const l = -5.3 + 0.3 * p.f;
  const r = 5.3 + 0.3 * p.f;
  c.beginPath();
  c.moveTo(l + dx - drag, -1 + dy);
  c.quadraticCurveTo(-6.4 + 0.2 * p.f + dx, -h + dy, 0.4 * p.f + dx, -h + dy);
  c.quadraticCurveTo(6.4 + 0.2 * p.f + dx, -h + dy, r + dx - drag * 0.6, -1 + dy);
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) / 4;
    const x = lerp(r - drag * 0.6, l - drag, k);
    const px = lerp(r - drag * 0.6, l - drag, k - 0.125);
    const w = p.t ? Math.sin(p.t / 210 + i * 1.3) * (0.7 + p.air * 0.5) : 0;
    c.quadraticCurveTo(px + dx, dy + (i % 2 ? -2.4 : 1.7) + w, x + dx, -1 + dy);
  }
  c.closePath();
}

const jellyfish: PetArt = {
  width: 4.2,
  lift: (p) => 5 + p.air * 2,
  draw(c, p, co) {
    // It swims: a squeeze drives it on, then it drifts with its arms trailing.
    const { f } = p;
    turnFace(p, 0.2);
    const beat = p.flap;
    const s = Math.sin(beat);
    // Quick in, slow out.
    const squeeze = p.t ? Math.max(0, s) ** 0.7 * (1 - p.nap * 0.6) : 0;
    const late = p.t ? Math.sin(beat - 1) : 0;
    const y = -(6.4 + p.air * 2.4 + (p.t ? Math.sin(beat - 0.9) * 1.3 : 0) - p.nap * 0.6 + p.hop * 2);
    const w = 5.4 - squeeze * 0.9 + p.stretch * 0.5;
    const h = 5.8 + squeeze * 0.8;
    c.save();
    c.translate(0, y);
    c.rotate((p.air * 0.42 + p.tip * 0.2) * f);
    const back = p.drag * f;
    for (let i = 0; i < (lite ? 3 : 5); i++) {
      const n = lite ? i * 2 : i;
      const x = -3.2 + n * 1.6;
      const wave = p.t ? Math.sin(p.t / 330 + n * 1.1) * 1.1 : 0;
      const l = 5.6 + (n % 2) * 1.6 - late * 0.9 + p.air * 1.2;
      c.strokeStyle = n % 2 ? co.accent : co.dark;
      c.lineWidth = n % 2 ? 1.5 : 1;
      c.beginPath();
      c.moveTo(x * (1 - squeeze * 0.14), -0.4);
      c.bezierCurveTo(
        x + wave - back * 0.8,
        l * 0.35,
        x - wave - back * 1.8,
        l * 0.7,
        x + wave * 0.5 - back * 3 + late * 0.6,
        l,
      );
      c.stroke();
    }
    c.fillStyle = lite ? co.body : co.dark;
    jellyBell(c, 0, 0, w, h);
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      c.fillStyle = co.body;
      jellyBell(c, -1, -0.8, w * 0.98, h * 0.98);
      c.fill();
      for (const x of [-2.6, 1.2]) oval(c, x, -4.6, 1, 0.7, co.belly, -0.3);
      c.restore();
    }
    if (facesUs()) {
      for (const e of SIDES) cheekOn(c, 1 + e * 2.6, -1, 0.65, 0.42, 5, "rgba(255,110,150,0.45)");
      for (const e of SIDES) eyeOn(c, 1 + e * 1.6, -2.2, 0.82, 5, p.shut);
      mouthOn(c, 1, -1, 0.7, 5, p.yawn);
    }
    c.restore();
    setMount(0, y - 2.6, 4, (p.air * 0.42 + p.tip * 0.2) * f, 0, y + 0.2, 4.6, 0);
    setBack(-2.4 * f, y - 3, 3.4, -0.5 * f);
    return setEyes(5 * on(0.2), y - 2.2, 1.6 * seen(0.2));
  },
};

function jellyBell(c: Ctx, dx: number, dy: number, w: number, h: number) {
  c.beginPath();
  c.ellipse(dx, dy - 0.6, w, h, 0, Math.PI, 0);
  for (let i = 0; i < 4; i++) {
    const x = dx + w * (1 - (i + 1) / 2);
    c.quadraticCurveTo(x + w * 0.25, dy + 1.5, x, dy - 0.6);
  }
  c.closePath();
}

const bot: PetArt = {
  width: 5.6,
  lift: (p) => 1 + p.air,
  draw(c, p, co) {
    const { f } = p;
    turnFace(p, 0.12);
    const rest = Math.max(p.sit, p.lie);
    const hover = (p.t ? Math.sin(p.t / 380) * 0.6 + 1.3 : 1.2) * (1 - rest * 0.45) * (1 - p.nap) + p.air * 1.2;
    const y = -5.6 - hover + p.nap * 0.4;
    // A cushion of light instead of legs, brighter as it pushes off.
    if (p.nap < 0.9) {
      const k = (p.t ? 0.8 + 0.2 * Math.sin(p.t / 90) : 1) + Math.abs(p.tip) * 0.3;
      const alpha = c.globalAlpha;
      c.globalAlpha = alpha * 0.4 * (1 - p.nap);
      oval(c, -p.tip * 1.6 * f, -0.7 - hover * 0.3, 3.4 * k, 0.9, "#5ac8ff");
      c.globalAlpha = alpha;
    }
    c.save();
    c.translate(0, y);
    // It leans into its way, and back to brake.
    c.rotate((p.air * 0.1 + p.tip * 0.3 + p.look * -0.1 + p.bounce * 0.04) * f);
    // The aerial whips on a stop; its lamp breathes.
    const whip =
      (p.drag * -2 - p.tip * 2.4) * f + (p.t ? Math.sin(p.t / 640) * 0.4 : 0) + p.shake * Math.sin(p.t / 30) * 2;
    arc3(c, co.dark, 0.9, -0.4 * f, -4.6, -0.4 * f, -6.8, 0.2 * f + whip, -8.4);
    const lit = p.nap > 0.5 ? 0.3 : p.t ? 0.6 + 0.4 * Math.sin(p.t / 300) : 1;
    oval(c, 0.2 * f + whip, -8.8, 1.3, 1.3, lit > 0.6 ? "#ff6a5a" : "#a8443a");
    // Arms on ball joints: a wave when it stretches, trailing as it goes.
    const wave = p.stretch * (1.8 + Math.sin(p.t / 90) * 0.35) + p.hop * 2;
    for (const s of SIDES) {
      c.save();
      c.translate(s * 5, 0.8);
      c.rotate(s * -(0.24 + p.air * 0.3 + (s > 0 ? wave : p.hop * 2)) + p.drag * 0.4 * f);
      stroke(c, co.dark, 1.5, 0, 0, s * 0.5, 3);
      oval(c, s * 0.6, 3.5, 1.2, 1.1, s > 0 ? celShade(co.body, 0.2) : co.body);
      c.restore();
    }
    botShell(c, 0, 0, 1, celShade(co.body, 0.28));
    if (!lite) botShell(c, -0.4, -0.5, 0.94, co.body);
    if (facesUs()) {
      const k = Math.min(1, seen(0.12));
      const px = 5 * on(0.12);
      c.fillStyle = "#1c2230";
      c.beginPath();
      c.roundRect(px - 4 * k, -3.2, 8 * k, 5.4, 2.2 * k);
      c.fill();
      // A face of light: eyes that blink, sweep, and dim to dashes asleep.
      const ex = px + p.look * 1 * f;
      for (const s of SIDES) {
        const open = 1 - Math.min(0.86, p.shut);
        c.fillStyle = co.accent;
        c.beginPath();
        c.roundRect(ex + (s * 1.9 - 0.8) * k, -0.8 - 1.2 * open, 1.6 * k, 2.4 * open, 0.7 * open * k);
        c.fill();
      }
      if (p.nap < 0.5) arc3(c, co.accent, 0.6, ex - 0.8 * k, 0.9, ex, 1.5 + p.yawn, ex + 0.8 * k, 0.9);
      if (!lite)
        for (const x of [-2.6, -1.2]) {
          const at = x * f - 0.5 * (1 - f) + (x + 1.9) * (1 - f);
          oval(c, at, 3.4, 0.5, 0.5, x < -2 ? "#ffc93c" : co.dark);
        }
    } else if (!lite) {
      // Its back: a hatch with two vents.
      for (const vy of [-1.4, 0.2]) stroke(c, co.dark, 0.7, -2, vy, 2, vy);
    }
    c.restore();
    setMount(0, y - 0.6, 4.6, 0, 0.2 * f, y + 4, 4.2, 0);
    setBack(-3 * f, y - 1.6, 3.6, -0.4 * f);
    return setEyes(5 * on(0.12) + p.look * f, y - 0.8, 1.9 * seen(0.12));
  },
};

function botShell(c: Ctx, dx: number, dy: number, k: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(-5.4 * k + dx, -4.6 * k + dy, 10.8 * k, 9.4 * k, 4 * k);
  c.fill();
}

const snail: PetArt = {
  width: 7.4,
  draw(c, p, co) {
    // It creeps like an inchworm: the front reaches while the tail holds, then the tail catches up.
    const { f, e } = p;
    turnFace(p, 0.24);
    const front = clamp(f > 0.2 ? lerp(1, p.feet[0]! / (5 * f), p.walk) : 1, 0.7, 1.4);
    const rear = clamp(f > 0.2 ? lerp(1, p.feet[3]! / (-5 * f), p.walk) : 1, 0.7, 1.4);
    // Bunched up, it stands taller.
    const tall = 1 + (2 - front - rear) * 0.5 * p.walk;
    const wave = Math.sin(p.phase) * p.walk;
    const tuck = p.nap;
    const dy = e * 2.4;
    const beyond = e < -0.3;
    // Side on a long foot with the neck at its end; end on an even mound under the head.
    const to = (side: number, end: number) => lerp(end, side, f);
    c.fillStyle = lite ? co.body : celShade(co.body, 0.2);
    c.beginPath();
    c.moveTo(to(-7.4 * rear, -2.8), -Math.max(0, dy) * f);
    c.quadraticCurveTo(to(-7 * rear, -3), -2.6 * tall, to(-2, -2.2), -3 * tall);
    c.lineTo(to(3.6 * front, -1.9), -3.2 * tall);
    c.quadraticCurveTo(to(5.4 * front, -1.8), -3.6, to(5.6 * front, -1.6), -6.4);
    c.quadraticCurveTo(to(9.4 * front, 2.4), -5.4, to(8.4 * front, 2.8), -0.8);
    c.quadraticCurveTo(to(8 * front, 2.8), 0, to(6.6 * front, 2.4), 0);
    c.closePath();
    c.fill();
    if (!lite) {
      c.save();
      c.clip();
      oval(c, 0, -2.6 * tall, 9.6, 2.4, co.body);
      oval(c, 6.4 * front * f, -4.4, 2.6, 3.6, co.body);
      c.restore();
    }
    const hx = lerp(6.6 * front + p.look * 0.4, 4.6, tuck) * f;
    const hy = lerp(-5.4 + (p.sniff + p.groom * 0.5) * 1.6 - p.pat * 0.4, -2.4, tuck) + dy * (beyond ? 1.9 : 0.6);
    if (beyond) snailHead(c, p, co, hx, hy);
    // The shell, its spiral one fat band, riding on after the foot.
    c.save();
    c.translate(
      -1.6 * f - p.tip * 1.1 * f + (front - rear) * 1.2 * f,
      -7 * (0.85 + 0.15 * tall) - Math.abs(wave) * 0.3 + p.lie * 0.4,
    );
    c.rotate((-0.12 - wave * 0.06 + p.drag * -0.08 - p.tip * 0.12) * f);
    c.scale(lerp(0.8, 1, f), 1);
    vol(c, 0, 0, 5.9, 5.6, co.dark);
    c.strokeStyle = co.accent;
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 0; i <= 26; i += lite ? 2 : 1) {
      const at = i * 0.42 + 0.4;
      const r = 0.5 + i * 0.155;
      c.lineTo((Math.cos(at) * r - 0.2) * Math.max(0.3, f), Math.sin(at) * r - 0.2);
    }
    c.stroke();
    c.restore();
    if (!beyond) snailHead(c, p, co, hx, hy);
    setMount(-1.4 * f, -9.6, 3.6, -0.1 * f, hx - 0.2 * f, hy + 1.8, 2.2, 0);
    setBack(-2.4 * f, -10.6, 4, -0.2 * f);
    return setEyes(hx, hy - 1 - 4.4 * (1 - tuck * 0.8), 1.2);
  },
};

function snailHead(c: Ctx, p: PetPose, co: Coat, hx: number, hy: number) {
  c.save();
  c.translate(hx, hy);
  // Stalks: each eye wanders on its own, trails as it goes, drawn in when it sleeps.
  const l = (4.4 + p.look * 0.6) * (1 - p.nap * 0.8);
  const front = facesUs();
  vol(c, 0, 0, 2.9, 2.6, co.body);
  for (let n = 0; n < 2; n++) {
    const e = n === 0 ? 1 : -1;
    const w = p.t ? Math.sin(p.t / 700 + e * 1.4) * 0.5 : 0;
    const lag = (p.drag * 1.7 + p.tip * 1.2) * p.f;
    const x = e * 1.2 + w - lag;
    const y = -1 - l + Math.abs(lag) * 0.3 + p.bounce * 0.2;
    arc3(c, e < 0 ? co.body : celShade(co.body, 0.2), 1.4, e * 0.8, 0, e * 1.1, -l * 0.6, x, y);
    oval(c, x, y, 1.3, 1.3, front ? "#ffffff" : co.body);
    if (front) eye(c, x + 0.25 * p.f, y + 0.05, 0.8, p.shut);
  }
  if (front) {
    for (const e of SIDES) cheekOn(c, 0.7 + e * 1.4, 0.7, 0.6, 0.38, 2.9, "rgba(255,110,130,0.45)");
    mouthOn(c, 0.8, 0.9, 0.6, 2.9, p.yawn);
  }
  c.restore();
}

const bee: PetArt = {
  width: 4.4,
  lift: (p) => 6 * (1 - p.nap),
  draw(c, p, co) {
    // It hovers in a lazy figure of eight, tilts into its flight and lands to sleep.
    const { f, e } = p;
    turnFace(p, 0.24);
    const t = p.t / 1000;
    const up = 1 - p.nap;
    const y = -3.6 - (4.6 + (p.t ? Math.sin(t * 3.4) * 1 : 0) + p.air * 2.4 - p.lie * 1.4) * up;
    const x = p.t ? Math.sin(t * 1.7) * 1.5 * up * (1 - p.air) : 0;
    const slim = lerp(0.72, 1, f);
    c.save();
    c.translate(x * f, y);
    c.rotate((p.air * 0.26 + p.tip * 0.32 + (p.t ? Math.sin(t * 1.7 + 1) * 0.06 : 0) - p.look * 0.12) * f);
    // Wings a blur of two beats; folded on the ground.
    const buzz = p.t ? Math.sin(p.t / 17) : 0.4;
    const beyond = e < -0.3;
    beeWing(c, 0.8 * f + 2 * (1 - f), 0.9, f < 0.6 ? -1 : 1, buzz, p, "rgba(205,228,245,0.75)");
    if (beyond) beeHead(c, p, co);
    // The sting, the fat striped body, clipped bands.
    if (f > 0.3) poly(c, co.dark, -5.6 * f, -0.6, -7.6 * f, 0.2 + p.bounce * 0.2, -5.4 * f, 1.2);
    c.fillStyle = lite ? co.body : celShade(co.body, 0.26);
    c.beginPath();
    c.ellipse(-0.4 * f, 0, 5.7 * slim, 4.1 + p.breath * 0.06, 0, 0, TAU);
    c.fill();
    c.save();
    c.clip();
    if (!lite) oval(c, -0.8, -0.6, 5.4 * slim, 3.8, co.body);
    for (const bx of [-4.4, -1.4]) {
      c.fillStyle = co.dark;
      c.beginPath();
      // End on, the bands ring it.
      c.ellipse(
        bx * f,
        (1 - f) * (bx + 2.4) * (e < 0 ? -1 : 1) * 0.8,
        lerp(4.6, 1.05, f),
        lerp(1, 4.6, f),
        0.06 * f,
        0,
        TAU,
      );
      c.fill();
    }
    c.restore();
    beeWing(c, -0.4 * f - 2 * (1 - f), 1, 1, buzz, p, "rgba(236,246,255,0.92)");
    if (!beyond) beeHead(c, p, co);
    if (!lite)
      for (const lx of [-2, 0.2, 2])
        stroke(c, co.dark, 0.8, lx * f, 3.6, (lx - 0.5 - p.drag * 1.2 - p.tip * 0.8) * f, 4.8);
    c.restore();
    const mx = mount.hx + x * f;
    setMount(mx, y - 0.4, 3.3, 0, mx - 2 * f, y + 0.4, 3.2, 1.4 * f);
    setBack((x - 1.6) * f, y - 2.6, 3.6, 0);
    return setEyes(mx + 3.4 * on(0.24), y - 0.6, 1.25 * seen(0.24));
  },
};

function beeWing(c: Ctx, x: number, k: number, side: -1 | 1, buzz: number, p: PetPose, fill: string) {
  const up = 1 - p.nap;
  c.save();
  c.translate(x, -3);
  c.scale(side, 1);
  c.rotate(-0.55 - buzz * 0.42 * up + p.nap * -0.7 - p.drag * 0.2 * p.f);
  oval(c, -1.2, -3.6 * k, 2.1 * k, 4 * k, fill, -0.12);
  c.restore();
}

function beeHead(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const t = p.t / 1000;
  const hx = 3.4 * f;
  // Fluffy collar, face, springy feelers.
  if (!lite)
    for (const dy of [-2.2, 0, 2.2]) oval(c, 1.2 * f + dy * 0.8 * (1 - f), dy * f - 1.6 * (1 - f), 1.1, 1.3, co.belly);
  c.save();
  c.translate(hx, -0.4 + e * 0.8);
  vol(c, 0, 0, 3.4, 3.3, co.body);
  const lag = p.drag * 1.5 * f + p.tip * f;
  for (const s of SIDES) {
    const b = p.bounce * 0.5 + (p.t ? Math.sin(t * 5 + s) * 0.2 : 0) + Math.abs(lag) * 0.4;
    arc3(c, co.dark, 0.7, s * 1, -2.8, 0.2 * f + s * 1.4, -4.8, 0.8 * f + s * 1.8 - lag, -5.6 + b);
    oval(c, 0.8 * f + s * 1.8 - lag, -5.6 + b, 0.8, 0.8, co.dark);
  }
  if (facesUs()) {
    for (const s of SIDES) cheekOn(c, 0.8 + s * 2, 1.2, 0.6, 0.4, 3.4, "rgba(255,110,110,0.5)");
    for (const s of SIDES) eyeOn(c, 0.8 + s * 1.25, -0.2, 0.78, 3.4, p.shut);
    mouthOn(c, 0.8, 1.1, 0.6, 3.4, p.yawn);
  }
  c.restore();
  mount.hx = hx;
}

const WHEELS = [
  [-4.2, 2.3],
  [3.2, 2.7],
] as const;
const CRATE = "#d9a05e";

const forklift: PetArt = {
  width: 8,
  draw(c, p, co) {
    // A warehouse truck the size of a cat: wheels that roll, a mast that lifts, a face in the cab.
    const { f, e } = p;
    turnFace(p, 0.15);
    const idle = p.t && p.nap < 0.5 ? Math.sin(p.t / 60) * 0.06 : 0;
    // On its springs: it squats as it sets off, dips as it brakes, and jolts over the joints in the floor.
    const jolt = Math.max(0, Math.sin(p.roll / 9)) ** 12 * 0.8 * p.walk;
    const beyond = e < -0.3;
    c.save();
    c.translate(0, idle - jolt + p.shake * Math.sin(p.t / 30) * 0.5);
    c.rotate((-p.tip * 0.1 + p.shake * Math.sin(p.t / 34) * 0.05) * f);
    if (beyond || f > 0.5) forks(c, p, co);
    // Counterweight and body.
    const w = lerp(8.6, 12.2, f);
    const mid = -0.9 * f;
    for (let n = 0; n < (lite ? 1 : 2); n++) {
      c.fillStyle = n === 0 && !lite ? celShade(co.body, 0.3) : co.body;
      c.beginPath();
      c.roundRect(mid - w / 2 - n * 0.4, -7.6 - n * 0.5, w, 6, 2);
      c.fill();
    }
    c.fillStyle = co.dark;
    c.beginPath();
    c.roundRect(mid - w / 2, -3.2, w, 1.6, 0.6);
    c.fill();
    // The overhead guard and a lamp on it.
    stroke(c, co.dark, 1.1, -4.6 * f - 3.8 * (1 - f), -7.6, -3.6, -14, 3.5, -14, 4.4 * f + 3.8 * (1 - f), -7.8);
    const blink = p.nap > 0.5 ? 0 : p.t ? (Math.sin(p.t / 190) > 0 ? 1 : 0) : 1;
    oval(c, -0.4 * f, -15, 1.2, 0.9, blink ? "#ffb02e" : "#a8651c");
    if (blink) oval(c, -0.4 * f, -15, 2.2, 1.7, "rgba(255,176,46,0.25)");
    // The driver is the truck: a round screen face in the cab.
    const hy = -10.2 - p.look * 0.2 + p.nap * 0.7 + p.tip * 0.5;
    vol(c, 0, hy, 3.9, 3.3, "#eef2f7");
    const front = facesUs();
    const ex = 3.9 * on(0.15) + p.look * 0.6 * f;
    if (front) {
      const k = Math.min(1, seen(0.15));
      oval(c, 0.5 * ratio, hy + 0.1, 3 * k, 2.3, "#1c2230");
      for (const s of SIDES) {
        const open = 1 - Math.min(0.86, p.shut);
        c.fillStyle = "#7df0c0";
        c.beginPath();
        c.roundRect(ex + (s * 1.2 - 0.55) * k, hy - 0.2 - 0.9 * open, 1.1 * k, 1.8 * open, 0.5 * open * k);
        c.fill();
      }
      arc3(c, "#7df0c0", 0.5, ex - 0.6 * k, hy + 1.1, ex, hy + 1.6, ex + 0.6 * k, hy + 1.1);
    }
    c.restore();
    // Wheels, turning with the ground.
    for (const [x0, r] of WHEELS) {
      const x = x0 * lerp(0.95, 1, f) + (1 - f) * 0.6;
      const thin = lerp(0.45, 1, f);
      oval(c, x, -r, r * thin, r, "#23262f");
      oval(c, x, -r, r * 0.52 * thin, r * 0.52, co.accent);
      if (lite) continue;
      for (let i = 0; i < 3; i++) {
        const at = p.roll / r + (i * TAU) / 3;
        stroke(c, "#23262f", 0.6, x, -r, x + Math.cos(at) * r * 0.5 * thin, -r + Math.sin(at) * r * 0.5);
      }
    }
    if (!beyond && f <= 0.5) forks(c, p, co);
    setMount(0, -10.8, 3.8, 0, 0.2 * f, -7.4, 3.4, 0);
    setBack(-5 * f, -9.4, 3.2, 0);
    return setEyes(ex, hy - 0.2, 1.2);
  },
};

/** Mast, carriage, forks and the crate, up while it stretches or shows its crate, low on the move. */
function forks(c: Ctx, p: PetPose, co: Coat) {
  const { f, e } = p;
  const raise = Math.min(1, p.stretch + Math.max(0, p.look) * 0.7 + p.hop) * 6 + p.walk * 0.8;
  const deep = e * 2;
  const mast = f > 0.5 ? 0 : 1;
  for (const s of SIDES) {
    const x = 6.15 * f + s * (0.75 * f + 2.6 * (1 - f));
    stroke(c, co.dark, 1.2, x, -1.6 + deep, x, mast ? -8 : -13.6);
  }
  if (!mast) stroke(c, co.dark, 1, 6.15 * f - 0.75, -13.4, 6.15 * f + 0.75, -13.4);
  // The load jumps a little on the forks.
  const y = -1.7 - raise + deep;
  stroke(c, "#6a7384", 1.4, 7.6 * f, y - 3.6, 7.6 * f, y);
  stroke(c, "#6a7384", 1.2, 7.4 * f - 1.6 * (1 - f), y, 12.6 * f + 1.6 * (1 - f), y);
  const x = 10.6 * f - 2.2;
  const by = y - 4.6 - Math.max(0, -p.bounce) * 0.5;
  c.fillStyle = celShade(CRATE, 0.28);
  c.fillRect(x, by, 4.4, 4);
  c.fillStyle = CRATE;
  c.fillRect(x, by, 3.6, 3.3);
  c.fillStyle = "#f2dcb4";
  c.fillRect(x + 1.4, by, 0.9, 3.3);
}

export const PETS: Record<Species, PetArt> = {
  cat,
  dog,
  duck,
  bot,
  rabbit,
  fox,
  penguin,
  slime,
  frog,
  turtle,
  owl,
  ghost,
  dragon,
  snail,
  chick,
  hamster,
  hedgehog,
  capybara,
  axolotl,
  jellyfish,
  phoenix,
  corgi,
  lamb,
  raccoon,
  "red-panda": redPanda,
  panda,
  otter,
  bee,
  komodo,
  forklift,
  "paradise-bird": paradiseBird,
};
