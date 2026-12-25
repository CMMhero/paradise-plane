import { arc3, celShade, lite, stroke } from "./figure-pets-kit";
import { clamp01, lerp } from "./procedural";

/**
 * Wings. Every one hangs on the same three bones, shoulder to elbow to wrist to tip, as real ones do.
 * Folded, the elbow points back and the wrist comes forward to the breast, so the wing shuts in a z and its
 * long feathers lie back along the body. As it opens the z straightens, and the feathers, rooted along the
 * bones, spread one after another like a fan. `feathered` is a bird's, `skinned` a bat's or a dragon's on
 * long fingers, `veined` an insect's.
 *
 * In the wing's own space back is -x and up is -y; an angle is from straight back, up positive.
 */

type Ctx = CanvasRenderingContext2D;

export type Wing = {
  /** Bones: shoulder to elbow, to wrist, to the root of the last feather. */
  arm: number;
  fore: number;
  hand: number;
  /** Flight feathers, on the hand and on the forearm: how many, how long, half how wide. */
  prim: readonly [n: number, long: number, wide: number];
  sec: readonly [n: number, long: number, wide: number];
  /** How far the last feathers stand apart open: 0 one round edge .. 1 a hand of loose fingers. */
  slots?: number;
  /** Each last feather drawn out to a point. */
  flames?: boolean;
  /** The angle it lies at folded, and how high it is held open. */
  rest?: number;
  high?: number;
  /** Half the thickness of the feathered arm. */
  thick: number;
};
/** Where a wing is in its stroke: open 0..1, up (1) or down (-1), and on its way up (1) or not. */
export type Beat = { open: number; up: number; rising: number };
const beatNow: Beat = { open: 0, up: 0, rising: 0 };
export function beating(open: number, flap: number, strength: number): Beat {
  beatNow.open = clamp01(open);
  beatNow.up = Math.sin(flap) * strength;
  beatNow.rising = Math.max(0, Math.cos(flap)) * Math.min(1, strength);
  return beatNow;
}

const D = Math.PI / 180;
/** The joints, worked out by `pose`: elbow, wrist, tip, and the angles of forearm and hand. */
let ex = 0;
let ey = 0;
let wx = 0;
let wy = 0;
let tx = 0;
let ty = 0;
let a1 = 0;
let a2 = 0;
let handOpen = 0;

function pose(w: { arm: number; fore: number; hand: number; rest?: number; high?: number }, b: Beat) {
  const { open, up, rising } = b;
  const rest = w.rest ?? 0;
  const lift = (w.high ?? 0.9) + up * 0.72;
  const a0 = lerp(rest - 36 * D, lift - 0.16, open);
  a1 = lerp(rest + 163 * D, lift + 0.22 - up * 0.1, open);
  // On the way up the hand folds in and lets the air by; on the way down it is spread.
  handOpen = open * (1 - rising * 0.42);
  a2 = lerp(rest - 7 * D, lift - 0.1 - rising * 0.5 + up * 0.12, open);
  ex = -Math.cos(a0) * w.arm;
  ey = -Math.sin(a0) * w.arm;
  wx = ex - Math.cos(a1) * w.fore;
  wy = ey - Math.sin(a1) * w.fore;
  tx = wx - Math.cos(a2) * w.hand;
  ty = wy - Math.sin(a2) * w.hand;
}

/** One feather, root at (x, y): broad to its end and rounded there, or drawn out to a point like a flame. */
function feather(c: Ctx, x: number, y: number, a: number, l: number, w: number, point = false) {
  const dx = -Math.cos(a);
  const dy = -Math.sin(a);
  const nx = -dy * w;
  const ny = dx * w;
  const e = point ? 0.74 : 0.86;
  const t = point ? 0.7 : 0.86;
  c.moveTo(x + nx * 0.7, y + ny * 0.7);
  c.quadraticCurveTo(
    x + dx * l * 0.5 + nx * 1.12,
    y + dy * l * 0.5 + ny * 1.12,
    x + dx * l * e + nx * t,
    y + dy * l * e + ny * t,
  );
  c.quadraticCurveTo(x + dx * l * 1.06, y + dy * l * 1.06, x + dx * l * e - nx * t, y + dy * l * e - ny * t);
  c.quadraticCurveTo(x + dx * l * 0.5 - nx * 1.12, y + dy * l * 0.5 - ny * 1.12, x - nx * 0.7, y - ny * 0.7);
}

/** Every second feather a tone darker, so each edge shows: the odd ones first, or all at once when small. */
function row(c: Ctx, fill: string, n: number, one: (i: number) => void) {
  for (let turn = lite ? 1 : 0; turn < 2; turn++) {
    c.fillStyle = turn === 0 ? celShade(fill, 0.13) : fill;
    c.beginPath();
    for (let i = turn; i < n; i += lite ? 1 : 2) one(lite ? i - 1 : i);
    if (lite) one(n - 1);
    c.fill();
  }
}

/** Along the arm from near the shoulder (0) by the elbow (`BEND`) to the wrist (1): where a feather is rooted. */
let rootX = 0;
let rootY = 0;
const BEND = 0.3;
function rootAt(k: number) {
  const u = k < BEND ? 0.25 + (k / BEND) * 0.75 : (k - BEND) / (1 - BEND);
  rootX = k < BEND ? ex * u : lerp(ex, wx, u);
  rootY = k < BEND ? ey * u : lerp(ey, wy, u);
}

/**
 * A bird's wing from the shoulder at the origin: flight feathers of hand and forearm, the row over them, the
 * arm. The feathers lie over one another into one surface; only the last few part, and only at their tips.
 */
export function feathered(c: Ctx, w: Wing, b: Beat, prim: string, sec: string, over: string, arm: string): void {
  pose(w, b);
  const [pn, pl, pw] = w.prim;
  const [sn, sl, sw] = w.sec;
  const slots = w.slots ?? 0.4;
  row(c, prim, pn, (i) => {
    // Out from the wrist: the inner ones trail, the last one carries the bone on.
    const k = i / (pn - 1);
    const a = a2 - lerp((1 - k) * 7 * D, lerp(82, 6, k ** 0.9) * D, handOpen);
    const l = pl * lerp(0.7 + 0.3 * k, 0.76 + 0.24 * Math.sin((0.2 + k * 0.55) * Math.PI), handOpen);
    feather(c, lerp(wx, tx, k), lerp(wy, ty, k), a, l, pw * lerp(1, 1 - slots * 0.3, handOpen * k * k), w.flames);
  });
  row(c, sec, sn, (i) => {
    const k = i / (sn - 1);
    rootAt(k);
    const a = lerp(a2 - (2 + (1 - k) * 10) * D, a1 - lerp(112, 80, k) * D, b.open);
    feather(c, rootX, rootY, a, sl * lerp(0.78, 1, k), sw);
  });
  if (!lite)
    row(c, over, sn, (i) => {
      const k = (i + 0.3) / sn;
      rootAt(k);
      const a = lerp(a2 - (2 + (1 - k) * 12) * D, a1 - lerp(108, 76, k) * D, b.open);
      feather(c, rootX, rootY, a, sl * 0.55, sw);
    });
  // The arm in its small soft feathers: as wide as the shoulder where it leaves it, fine at the wrist.
  c.fillStyle = arm;
  c.beginPath();
  const t = w.thick;
  c.ellipse(ex * 0.24, ey * 0.24, t * 1.7, t * 1.45, Math.atan2(ey, ex), 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = arm;
  c.lineWidth = t * 2;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(ex * 0.9, ey * 0.9, lerp(ex, wx, 0.5), lerp(ey, wy, 0.5));
  c.quadraticCurveTo(wx, wy, lerp(wx, tx, 0.4), lerp(wy, ty, 0.4));
  c.stroke();
}

export type Skin = {
  arm: number;
  fore: number;
  hand: number;
  /** The fingers' lengths, first to last, from the wrist. */
  fingers: readonly number[];
  rest?: number;
  high?: number;
  /** Where the skin meets the body, back and down from the shoulder. */
  root: readonly [number, number];
};

const fx = new Float32Array(6);
const fy = new Float32Array(6);
/** A wing of skin stretched on fingers: it sags between them, and hangs in folds shut. */
export function skinned(c: Ctx, w: Skin, b: Beat, fill: string, bone: string): void {
  pose(w, b);
  const n = w.fingers.length;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    // Bones bend back a little under the air.
    const a = a2 - lerp(k * 9 * D, (k * 96 - 6) * D, lerp(b.open, handOpen, 0.6)) - b.up * k * 0.1;
    fx[i] = wx - Math.cos(a) * w.fingers[i]!;
    fy[i] = wy - Math.sin(a) * w.fingers[i]!;
  }
  const [rx, ry] = w.root;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0.6, 0.2);
  c.quadraticCurveTo(lerp(0, ex, 0.8), lerp(0, ey, 0.8) - 0.4, wx, wy);
  c.quadraticCurveTo(lerp(wx, fx[0]!, 0.5) - (wy - fy[0]!) * 0.1, lerp(wy, fy[0]!, 0.5) - 0.5, fx[0]!, fy[0]!);
  for (let i = 1; i <= n; i++) {
    const x1 = i < n ? fx[i]! : -rx;
    const y1 = i < n ? fy[i]! : ry;
    // Scalloped: pulled in toward the wrist between one tip and the next.
    const sag = 0.3 + 0.12 * b.open;
    c.quadraticCurveTo(
      lerp((fx[i - 1]! + x1) / 2, i < n ? wx : ex, sag),
      lerp((fy[i - 1]! + y1) / 2, i < n ? wy : ey, sag),
      x1,
      y1,
    );
  }
  c.closePath();
  c.fill();
  if (!lite) {
    c.strokeStyle = celShade(fill, 0.18);
    c.lineWidth = 0.5;
    c.beginPath();
    for (let i = 1; i < n; i++) {
      c.moveTo(wx, wy);
      c.quadraticCurveTo((wx + fx[i]!) / 2 + (fy[i]! - wy) * 0.08, (wy + fy[i]!) / 2, fx[i]!, fy[i]!);
    }
    c.stroke();
  }
  c.strokeStyle = bone;
  c.lineWidth = 0.95;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(ex, ey, wx, wy);
  c.quadraticCurveTo(lerp(wx, fx[0]!, 0.5) - (wy - fy[0]!) * 0.1, lerp(wy, fy[0]!, 0.5) - 0.5, fx[0]!, fy[0]!);
  c.stroke();
  // The thumb, a small claw at the wrist.
  if (!lite) stroke(c, bone, 0.6, wx, wy, wx + 0.9, wy - 1.1);
}

/** An insect's wing: clear, blunt at the end, with veins from the root. Root at the origin, out along `a`. */
export function veined(c: Ctx, a: number, l: number, w: number, fill: string, vein: string): void {
  c.save();
  c.rotate(a);
  c.scale(-1, 1);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(l * 0.3, -w * 0.5, l * 0.72, -w * 0.95, l * 0.96, -w * 0.5);
  c.bezierCurveTo(l * 1.1, -w * 0.12, l * 0.92, w * 0.62, l * 0.62, w * 0.72);
  c.bezierCurveTo(l * 0.36, w * 0.76, l * 0.12, w * 0.34, 0, 0);
  c.fill();
  if (!lite) {
    c.strokeStyle = vein;
    c.lineWidth = 0.28;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(l * 0.5, -w * 0.44, l * 0.94, -w * 0.34);
    c.moveTo(l * 0.2, -w * 0.08);
    c.quadraticCurveTo(l * 0.6, -w * 0.06, l * 0.94, w * 0.2);
    c.moveTo(l * 0.24, w * 0.02);
    c.quadraticCurveTo(l * 0.46, w * 0.24, l * 0.64, w * 0.62);
    c.moveTo(l * 0.6, -w * 0.38);
    c.lineTo(l * 0.62, w * 0.02);
    c.stroke();
    arc3(c, "rgba(255,255,255,0.8)", 0.4, l * 0.5, -w * 0.52, l * 0.76, -w * 0.72, l * 0.92, -w * 0.46);
  }
  c.restore();
}

/**
 * Puts a wing on a body turned `f` to the side: the near one (`s` -1) laid along the flank, the far one coming
 * out from behind as the body comes round. End on, a shut wing (`open` 0) hangs close at its side, and an open
 * one reaches out more than up, clear of the face.
 */
export function onFlank(
  c: Ctx,
  s: -1 | 1,
  f: number,
  open: number,
  x: number,
  y: number,
  size: number,
  draw: () => void,
): void {
  const k = clamp01(open);
  const away = 1 - f;
  c.save();
  c.translate(x, y);
  c.scale((s < 0 ? 1 : lerp(-1, 1, f)) * size * lerp(1, lerp(0.44, 1, k), away), size * lerp(1, lerp(0.8, 1, k), away));
  c.rotate(-away * lerp(0.86, 0.5, k));
  draw();
  c.restore();
}
/** The same on a bird that sits upright, whose shut wings hang down its sides whichever way it is turned. */
export function perchedWing(
  c: Ctx,
  s: -1 | 1,
  f: number,
  open: number,
  x: number,
  y: number,
  size: number,
  draw: () => void,
): void {
  c.save();
  c.translate(x, y);
  c.scale((s < 0 ? 1 : lerp(-1, 1, f * clamp01(open))) * size, size);
  draw();
  c.restore();
}
