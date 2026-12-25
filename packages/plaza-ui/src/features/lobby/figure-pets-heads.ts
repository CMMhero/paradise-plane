import type { Coat } from "./figure-pets-coats";
import { arc3, celShade, INK, lite, oval, setLite, SIDES, stroke, TAU, vol, type PetPose } from "./figure-pets-kit";
import { clamp, clamp01, lerp } from "./procedural";

/**
 * A companion's head, built from parts placed in space: `f` ahead of its middle, `l` to its left and right,
 * `u` up, all in head radii. Seen from any side the parts fall where they should: a muzzle runs out to the
 * side, eyes on the flanks of a deer's head leave our view one after the other, a face goes round to the
 * back. What makes each animal itself is in its row of `figure-pets-head-table.ts`; this file only knows how
 * to look at one.
 *
 * The parts that never move are painted as one still (`paintStillHead`), kept as a sprite for the view it
 * is mostly in; ears, eyes, brows, mouth and whiskers go over it (`drawHead`).
 */

type Ctx = CanvasRenderingContext2D;
/** A coat's colour by name, or a colour of its own. */
export type Tone = "body" | "belly" | "dark" | "accent" | `#${string}`;

/** A lump: where, how long, wide and tall, its colour. Off the middle (`l` above 0) there is one a side. */
export type Lump = readonly [f: number, l: number, u: number, long: number, wide: number, tall: number, tone: Tone];
/** A patch lying on the skull: which way round from the front (degrees) and up, its size, tilt, colour. */
export type Patch = readonly [round: number, up: number, w: number, h: number, tilt: number, tone: Tone];

export type EyeKind =
  /** Small, black and shiny. */
  | "bead"
  /** Large, dark and wet: an animal of the dusk, or one that watches for danger. */
  | "dark"
  /** An iris and a round pupil. */
  | "round"
  /** A cat's or a fox's: pointed at both ends, the pupil upright. */
  | "almond"
  /** A round iris with an upright slit. */
  | "slit"
  /** A pupil lying flat: sheep, goat, frog, octopus. */
  | "bar"
  /** An insect's, all facets. */
  | "facets";

export type Head = {
  /** How far it is turned from facing us when its body is side on, degrees. */
  turn: number;
  skull: readonly [long: number, wide: number, tall: number];
  tone?: Tone;
  /** Cheeks with locks of fur standing off them, this long. */
  tufts?: number;
  /** Lumps behind the eyes' plane and before it, in the order they are painted. */
  lumps?: readonly Lump[];
  patches?: readonly Patch[];
  eye: {
    /** Round from the front and up, degrees; and its size. */
    round: number;
    up: number;
    r: number;
    kind: EyeKind;
    iris?: Tone;
    /** How far a heavy lid comes down when it is drowsy, 0..1 (awake it is well up), and how far its outer corner tips up. */
    lid?: number;
    slant?: number;
    /** A pale rim, or lashes. */
    rim?: Tone;
    lashes?: boolean | "outer";
  };
  /** Where its cheeks are rosy: round from the front and up. */
  cheek?: readonly [round: number, up: number];
  brow?: { up: number; w: number; tone: Tone; slant?: number };
  nose?: {
    f: number;
    u: number;
    w: number;
    h: number;
    kind: "pad" | "button" | "split" | "nostrils" | "disc";
    tone: Tone;
  };
  /** The line of the mouth from its middle back along one side: `f`, `l`, `u` in turn. `gape` is where it opens. */
  mouth?: { line: readonly number[]; gape: readonly [f: number, u: number, size: number]; tone?: Tone; w?: number };
  /** Two front teeth. */
  teeth?: readonly [f: number, u: number];
  /** Where the ears stand: apart, back and up. */
  ears?: readonly [apart: number, f: number, u: number];
  whiskers?: Tone;
  /** Where the crown is, for a hat. */
  crown?: number;
};

const D = Math.PI / 180;
/** Which way the head is turned from facing us (positive to the right), and that as sine and cosine. */
let view = 0;
let s = 0;
let c = 1;

/** The view of a head whose body is side on. */
export const sideAngle = (h: Head): number => h.turn * D;

/** Turns the head as `p.head` says: the side view is `h.turn` off facing us, and a quarter more is right round. */
export function turnHead(p: PetPose, h: Head): void {
  setLite(p.lite);
  const at = sideAngle(h);
  const way = p.head;
  const half = Math.PI / 2;
  // Toward us it comes round to the front and on to the other side; away, round to the back of it.
  look(way >= 0 ? at * (1 - way / half) : at + (Math.PI - at) * Math.min(1, -way / half));
}
function look(angle: number) {
  view = angle;
  s = Math.sin(angle);
  c = Math.cos(angle);
}
/** The side view as good as exactly: exactly, so its still parts can come from a sprite. */
export function snapHead(h: Head): boolean {
  if (Math.abs(view - sideAngle(h)) > 0.03) return false;
  look(sideAngle(h));
  return true;
}
/** Whether a face is to be seen at all. */
export const headSeen = (): boolean => c > -0.25;
/** Across the screen, for a point `f` ahead and `l` to the side. */
export const atHead = (f: number, l = 0): number => f * s + l * c;
/** Toward us. */
const near = (f: number, l = 0): number => f * c - l * s;

const toneOf = (co: Coat, tone: Tone): string => (tone.charCodeAt(0) === 35 ? tone : (co[tone as "body"] as string));

const spot = { x: 0, y: 0, k: 0 };
/** A point on the skull `round` from the front (degrees, its left positive) and `up`: `k` how squarely we see it. */
function onSkull(h: Head, round: number, up: number) {
  const [long, wide, tall] = h.skull;
  const a = round * D;
  const e = up * D;
  const flat = Math.cos(e);
  spot.x = atHead(Math.cos(a) * long * flat, Math.sin(a) * wide * flat);
  spot.y = -Math.sin(e) * tall;
  spot.k = Math.cos(a + view) * flat;
  return spot;
}

function lump(ctx: Ctx, co: Coat, r: number, [f, l, u, long, wide, tall, tone]: Lump, side: number, shaded: boolean) {
  const x = atHead(f, l * side) * r;
  const rx = Math.hypot(long * s, wide * c) * r;
  if (shaded) vol(ctx, x, -u * r, rx, tall * r, toneOf(co, tone));
  else oval(ctx, x, -u * r, rx, tall * r, toneOf(co, tone));
}

/** The skull, muzzle and marks, about 0, 0 at radius `r`, as last turned. */
export function paintStillHead(ctx: Ctx, h: Head, co: Coat, r: number): void {
  const [long, wide, tall] = h.skull;
  const rx = Math.hypot(long * s, wide * c) * r;
  const ry = tall * r;
  const lumps = h.lumps ?? [];
  // What is beyond the skull goes first.
  for (const one of lumps)
    for (const side of SIDES)
      if ((one[1] > 0 || side > 0) && near(one[0], one[1] * side) < -0.12) lump(ctx, co, r, one, side, false);
  const base = toneOf(co, h.tone ?? "body");
  ctx.fillStyle = lite ? base : celShade(base, 0.24);
  skullPath(ctx, 0, 0, rx, ry, (h.tufts ?? 0) * r);
  ctx.fill();
  if (!lite) {
    ctx.fillStyle = base;
    skullPath(ctx, -rx * 0.07, -ry * 0.1, rx * 0.94, ry * 0.92, (h.tufts ?? 0) * r);
    ctx.fill();
  }
  if (h.patches) {
    ctx.save();
    skullPath(ctx, 0, 0, rx, ry, (h.tufts ?? 0) * r);
    ctx.clip();
    for (const [round, up, w, high, tilt, tone] of h.patches)
      for (const side of SIDES) {
        if (round === 0 && side < 0) continue;
        const at = onSkull(h, round * side, up);
        if (at.k > 0.04)
          oval(ctx, at.x * r, at.y * r, w * r * Math.min(1, at.k * 1.15), high * r, toneOf(co, tone), tilt * side * D);
      }
    ctx.restore();
  }
  for (const one of lumps)
    for (const side of SIDES)
      if ((one[1] > 0 || side > 0) && near(one[0], one[1] * side) >= -0.12) lump(ctx, co, r, one, side, !lite);
  if (h.nose && near(h.nose.f) > -0.3) nose(ctx, co, h.nose, r);
}

/** A skull's outline: a broad brow, full cheeks set low, a lighter jaw; three locks a cheek where it has them. */
function skullPath(ctx: Ctx, x: number, y: number, rx: number, ry: number, tuft: number) {
  ctx.beginPath();
  if (lite && tuft === 0) {
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    return;
  }
  ctx.moveTo(x, y - ry);
  ctx.bezierCurveTo(x + rx * 0.62, y - ry, x + rx * 0.98, y - ry * 0.58, x + rx * 1.01, y - ry * 0.02);
  if (tuft > 0) {
    ctx.lineTo(x + rx * 0.96 + tuft, y + ry * 0.24 + tuft * 0.2);
    ctx.lineTo(x + rx * 0.9, y + ry * 0.36);
    ctx.lineTo(x + rx * 0.8 + tuft * 0.86, y + ry * 0.6 + tuft * 0.42);
    ctx.lineTo(x + rx * 0.68, y + ry * 0.7);
  } else ctx.bezierCurveTo(x + rx * 1.03, y + ry * 0.36, x + rx * 0.9, y + ry * 0.6, x + rx * 0.68, y + ry * 0.76);
  ctx.bezierCurveTo(x + rx * 0.46, y + ry * 0.96, x + rx * 0.2, y + ry, x, y + ry);
  ctx.bezierCurveTo(
    x - rx * 0.2,
    y + ry,
    x - rx * 0.46,
    y + ry * 0.96,
    x - rx * 0.68,
    y + ry * (tuft > 0 ? 0.7 : 0.76),
  );
  if (tuft > 0) {
    ctx.lineTo(x - rx * 0.8 - tuft * 0.86, y + ry * 0.6 + tuft * 0.42);
    ctx.lineTo(x - rx * 0.9, y + ry * 0.36);
    ctx.lineTo(x - rx * 0.96 - tuft, y + ry * 0.24 + tuft * 0.2);
    ctx.lineTo(x - rx * 1.01, y - ry * 0.02);
  } else ctx.bezierCurveTo(x - rx * 0.9, y + ry * 0.6, x - rx * 1.03, y + ry * 0.36, x - rx * 1.01, y - ry * 0.02);
  ctx.bezierCurveTo(x - rx * 0.98, y - ry * 0.58, x - rx * 0.62, y - ry, x, y - ry);
  ctx.closePath();
}

function nose(ctx: Ctx, co: Coat, n: NonNullable<Head["nose"]>, r: number) {
  const x = atHead(n.f) * r;
  const y = -n.u * r;
  // Seen from the side it is the tip of the snout, half as wide.
  const w = n.w * r * lerp(0.62, 1, Math.abs(c));
  const high = n.h * r;
  const fill = toneOf(co, n.tone);
  switch (n.kind) {
    case "pad":
      // A leathery nose: broad above, narrow below, a wet light on it.
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - w, y - high * 0.35);
      ctx.quadraticCurveTo(x, y - high * 1.2, x + w, y - high * 0.35);
      ctx.quadraticCurveTo(x + w * 0.8, y + high * 0.75, x, y + high);
      ctx.quadraticCurveTo(x - w * 0.8, y + high * 0.75, x - w, y - high * 0.35);
      ctx.fill();
      if (!lite) oval(ctx, x - w * 0.2, y - high * 0.4, w * 0.34, high * 0.2, "rgba(255,255,255,0.55)");
      break;
    case "button":
      oval(ctx, x, y, w, high, fill);
      if (!lite) oval(ctx, x - w * 0.25, y - high * 0.35, w * 0.3, high * 0.26, "rgba(255,255,255,0.6)");
      break;
    case "split":
      // A rabbit's: a small y.
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - w, y - high * 0.5);
      ctx.quadraticCurveTo(x, y - high, x + w, y - high * 0.5);
      ctx.lineTo(x, y + high * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    case "nostrils":
      for (const side of SIDES)
        if (near(n.f, side * n.w) > 0 || side < 0)
          oval(ctx, atHead(n.f, side * n.w) * r, y, (high * 0.62 * r * 0.5) / (r * 0.5), high, fill, side * 0.4);
      break;
    case "disc": {
      const face = Math.max(0.42, Math.abs(c));
      oval(ctx, x + 0.12 * r * 0.4, y + 0.04 * r, n.w * r * face, high, celShade(fill, 0.22));
      oval(ctx, x, y, n.w * r * face, high * 0.96, fill);
      for (const side of SIDES)
        oval(ctx, x + side * n.w * r * face * 0.4, y - high * 0.02, high * 0.17, high * 0.34, celShade(fill, 0.55));
      break;
    }
  }
}

/** Where its eyes ended up, in the head's own space, for glasses: their middle, half the gap, a lens. */
export const eyesAt = { x: 0, y: 0, gap: 0, lens: 1, one: false, seen: true };

/** What moves: eyes with their lids, brows, mouth, teeth, whiskers. The ears are the caller's. */
export function drawHead(ctx: Ctx, h: Head, p: PetPose, co: Coat, r: number, look: number): void {
  eyesAt.seen = false;
  if (!headSeen()) return;
  const e = h.eye;
  let first = 0;
  let count = 0;
  for (const side of SIDES) {
    const at = onSkull(h, e.round * side, e.up);
    if (at.k < 0.14) continue;
    const x = at.x * r;
    const y = at.y * r;
    const k = clamp01(at.k * 1.25 + 0.1);
    eyeOf(ctx, h, co, x, y, e.r * r, k, side, p, look);
    if (count++ === 0) {
      first = x;
      eyesAt.x = x;
      eyesAt.y = y;
      eyesAt.gap = 0;
    } else {
      eyesAt.x = (first + x) / 2;
      eyesAt.gap = Math.abs(x - first) / 2;
    }
  }
  eyesAt.seen = count > 0;
  eyesAt.one = count < 2;
  eyesAt.lens = Math.max(1.15, e.r * r * 1.7);
  if (h.cheek && !lite)
    for (const side of SIDES) {
      const at = onSkull(h, h.cheek[0] * side, h.cheek[1]);
      if (at.k > 0.12)
        oval(ctx, at.x * r, at.y * r, 0.17 * r * Math.min(1, at.k * 1.2), 0.105 * r, "rgba(255,96,120,0.3)");
    }
  if (h.brow && !lite)
    for (const side of SIDES) {
      const at = onSkull(h, e.round * side, h.brow.up);
      if (at.k < 0.2) continue;
      const w = h.brow.w * r * Math.min(1, at.k * 1.2);
      const tip = ((h.brow.slant ?? 0) - p.wag * 0.05 + p.shut * 0.04) * r * side;
      stroke(ctx, toneOf(co, h.brow.tone), r * 0.13, at.x * r - w, at.y * r - tip, at.x * r + w, at.y * r + tip);
    }
  if (h.whiskers && !lite) whisk(ctx, h, co, r, p);
  if (h.teeth && near(h.teeth[0]) > 0) {
    const x = atHead(h.teeth[0]) * r;
    const w = r * 0.075;
    ctx.fillStyle = "#fffdf4";
    ctx.fillRect(x - w, -h.teeth[1] * r, w * 0.92, r * 0.17);
    ctx.fillRect(x + w * 0.08, -h.teeth[1] * r, w * 0.92, r * 0.17);
  }
  if (h.mouth)
    mouthOf(ctx, h.mouth, co, r, Math.max(p.yawn, p.groom * 0.12 * (p.t ? Math.sin(p.t / 85) + 1 : 0)), p.wag);
}

function eyeOf(
  ctx: Ctx,
  h: Head,
  co: Coat,
  x: number,
  y: number,
  r: number,
  k: number,
  side: -1 | 1,
  p: PetPose,
  look: number,
) {
  const e = h.eye;
  const w = r * k;
  const slant = (e.slant ?? 0) * side;
  // Petted or glad, its eyes narrow from below; tired, from above.
  const glad = p.pat > 0.5 ? 0 : clamp01(p.wag * 1.4 - 0.9) * 0.3;
  const shut = p.shut;
  if (shut > 0.72) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.42, r * 0.36);
    ctx.beginPath();
    // Asleep the lids lie as they would on that eye: tipped like a cat's, or a soft smile.
    ctx.moveTo(x - w * 1.05, y - slant * w * 1.2);
    ctx.quadraticCurveTo(x, y + r * 0.75, x + w * 1.05, y + slant * w * 1.2);
    ctx.stroke();
    if (e.lashes)
      for (const d of [-0.5, 0.2, 0.9])
        stroke(ctx, INK, r * 0.2, x + d * w, y + r * 0.35, x + d * w * 1.35, y + r * 0.85);
    return;
  }
  const open = 1 - shut;
  const iris = toneOf(co, e.iris ?? "#6b4630");
  const lx = look * r * 0.16;
  if (e.rim) oval(ctx, x, y, w * 1.34, r * 1.34 * lerp(0.5, 1, open), toneOf(co, e.rim));
  if (e.kind === "almond") {
    // Nearly round, drawn out to a point at either corner.
    const leaf = (k2: number) => {
      ctx.beginPath();
      ctx.moveTo(x - w * 1.24 * k2, y - slant * w * 1.2 * k2);
      ctx.bezierCurveTo(
        x - w * 0.8 * k2,
        y - r * 1.3 * k2 * open,
        x + w * 0.8 * k2,
        y - r * 1.3 * k2 * open,
        x + w * 1.24 * k2,
        y + slant * w * 1.2 * k2,
      );
      ctx.bezierCurveTo(
        x + w * 0.8 * k2,
        y + r * 1.24 * k2 * open * (1 - glad),
        x - w * 0.8 * k2,
        y + r * 1.24 * k2 * open * (1 - glad),
        x - w * 1.24 * k2,
        y - slant * w * 1.2 * k2,
      );
      ctx.fill();
    };
    ctx.fillStyle = INK;
    leaf(1.1);
    ctx.fillStyle = iris;
    leaf(0.9);
    // Upright, and wide open indoors; wider still when something has its eye.
    const wide = lerp(0.5, 0.74, clamp01(p.look * 0.6 + p.hop + p.ear * 0.5));
    oval(ctx, x + lx, y, w * wide, r * 0.84 * open, INK);
    if (!lite) oval(ctx, x + w * 0.24 + lx, y - r * 0.36 * open, r * 0.27 * k, r * 0.27 * open, "#ffffff");
    return;
  }
  const ry = r * open;
  switch (e.kind) {
    case "bead":
      oval(ctx, x, y, w, ry * 1.04, INK);
      if (!lite) oval(ctx, x + w * 0.27, y - ry * 0.36, w * 0.38, ry * 0.36, "#ffffff");
      break;
    case "dark":
      oval(ctx, x, y, w * 1.08, ry * 1.08, INK);
      if (!lite) {
        // A last ring of colour low in it, and the sky in it above.
        oval(ctx, x, y + ry * 0.4, w * 0.74, ry * 0.5, iris);
        oval(ctx, x + lx * 0.6, y + ry * 0.12, w * 0.7, ry * 0.68, INK);
        oval(ctx, x + w * 0.26, y - ry * 0.42, w * 0.32, ry * 0.3, "#ffffff");
        oval(ctx, x - w * 0.34, y + ry * 0.34, w * 0.14, ry * 0.13, "#ffffff");
      }
      break;
    case "round":
      oval(ctx, x, y, w * 1.12, ry * 1.12, INK);
      oval(ctx, x, y, w * 0.92, ry * 0.92, iris);
      oval(ctx, x + lx, y, w * 0.66, ry * 0.68, INK);
      if (!lite) oval(ctx, x + w * 0.28 + lx, y - ry * 0.34, w * 0.3, ry * 0.3, "#ffffff");
      break;
    case "slit":
      oval(ctx, x, y, w * 1.12, ry * 1.12, INK);
      oval(ctx, x, y, w * 0.94, ry * 0.94, iris);
      oval(ctx, x + lx, y, w * lerp(0.46, 0.7, clamp01(p.hop + p.look * 0.4)), ry * 0.86, INK);
      if (!lite) oval(ctx, x + w * 0.26 + lx, y - ry * 0.38, w * 0.27, ry * 0.27, "#ffffff");
      break;
    case "bar":
      oval(ctx, x, y, w * 1.12, ry * 1.12, INK);
      oval(ctx, x, y, w * 0.94, ry * 0.94, iris);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(x - w * 0.72 + lx, y - ry * 0.36, w * 1.44, ry * 0.74, ry * 0.36);
      ctx.fill();
      if (!lite) oval(ctx, x + w * 0.32, y - ry * 0.48, w * 0.27, ry * 0.25, "#ffffff");
      break;
    case "facets":
      oval(ctx, x, y, w, ry * 1.4, INK);
      if (!lite) {
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4;
          const d = 0.16 + i * 0.1;
          oval(ctx, x + Math.cos(a) * w * d, y + Math.sin(a) * ry * 1.3 * d, w * 0.13, ry * 0.13, iris);
        }
        oval(ctx, x + w * 0.22, y - ry * 0.6, w * 0.26, ry * 0.34, "rgba(255,255,255,0.85)");
      }
      break;
  }
  // Only when it is drowsy: awake, nothing hangs over the iris.
  const lid = (e.lid ?? 0.4) * clamp01(Math.max(p.lie * 0.7, p.yawn, p.nap));
  if (lid > 0 && !lite) {
    // A heavy upper lid, of its own skin.
    ctx.fillStyle = toneOf(co, h.tone ?? "body");
    ctx.beginPath();
    ctx.moveTo(x - w * 1.3, y - r * 1.3);
    ctx.lineTo(x + w * 1.3, y - r * 1.3);
    ctx.lineTo(x + w * 1.24, y - r * lerp(1, 0.1, lid) + slant * w);
    ctx.quadraticCurveTo(x, y - r * lerp(1.3, -0.1, lid), x - w * 1.24, y - r * lerp(1, 0.1, lid) - slant * w);
    ctx.fill();
    arc3(
      ctx,
      celShade(co.dark, 0.3),
      r * 0.2,
      x - w * 1.2,
      y - r * lerp(1, 0.1, lid) - slant * w,
      x,
      y - r * lerp(1.3, -0.1, lid),
      x + w * 1.2,
      y - r * lerp(1, 0.1, lid) + slant * w,
    );
  }
  if (e.lashes && !lite)
    for (const d of SIDES)
      if (e.lashes === true || d === side)
        stroke(ctx, INK, r * 0.2, x + d * w * 0.8, y - r * 0.8, x + d * w * 1.4, y - r * 1.3);
}

function mouthOf(ctx: Ctx, m: NonNullable<Head["mouth"]>, co: Coat, r: number, open: number, glad: number) {
  const { line, gape } = m;
  if (open > 0.08 && near(gape[0]) > -0.1) {
    const x = atHead(gape[0]) * r;
    const y = -gape[1] * r;
    const w = gape[2] * r * lerp(0.7, 1, Math.abs(c));
    oval(ctx, x, y + w * 0.4 * open, w, w * (0.3 + open), "#7a2436");
    oval(ctx, x, y + w * (0.5 + open * 0.6), w * 0.62, w * 0.42 * open, "#f27c92");
    return;
  }
  ctx.strokeStyle = m.tone ? toneOf(co, m.tone) : celShade(co.dark, 0.35);
  ctx.lineWidth = (m.w ?? 0.075) * r;
  ctx.beginPath();
  for (const side of SIDES) {
    let px = 0;
    let py = 0;
    for (let i = 0; i < line.length; i += 3) {
      const f = line[i]!;
      const l = line[i + 1]! * side;
      // Round the far side of the snout it is out of sight.
      if (i > 0 && l * s > 0 && near(f * 0.45, l) < 0.16) break;
      const end = i + 3 >= line.length;
      // The corners turn up, more when it is glad.
      const x = atHead(f, l) * r;
      const y = -(line[i + 2]! + (end ? 0.11 + glad * 0.07 : 0)) * r;
      if (i === 0) ctx.moveTo(x, y);
      else if (i === 3) ctx.lineTo((px + x) / 2, (py + y) / 2);
      else ctx.quadraticCurveTo(px, py, end ? x : (px + x) / 2, end ? y : (py + y) / 2);
      px = x;
      py = y;
    }
  }
  ctx.stroke();
}

function whisk(ctx: Ctx, h: Head, co: Coat, r: number, p: PetPose) {
  const n = h.nose;
  if (!n) return;
  ctx.strokeStyle = toneOf(co, h.whiskers!);
  ctx.lineWidth = 0.2;
  ctx.beginPath();
  for (const side of SIDES) {
    if (near(n.f * 0.6, side * 0.3) < 0) continue;
    for (let i = 0; i < 3; i++) {
      const x = atHead(n.f * 0.82, side * 0.28) * r;
      const y = (-n.u + 0.12 + i * 0.09) * r;
      ctx.moveTo(x, y);
      ctx.lineTo(
        x + (atHead(0.1, side * 0.95) + (side > 0 ? 0.1 : -0.1)) * r * 0.74,
        y + (-0.12 + i * 0.13 - p.sniff * 0.08) * r,
      );
    }
  }
  ctx.stroke();
}

/** A foreshortened number for lengths along the head: 1 side on at its longest. */
export const headSide = (): number => clamp(s, -1, 1);
export const headFront = (): number => c;
