import { celShade, lite, TAU } from "./figure-pets-kit";
import { clamp01, lerp } from "./procedural";

/**
 * Soft shapes with a growth to them, for what a circle or a stick would say badly: limbs that are thick at
 * the thigh and thin at the ankle and bend where the animal's do, feet of every kind, a trunk with a back, a
 * chest and a belly line, a tail that is one smooth ribbon, ears with a rim. Each is one path; none allocate.
 */

type Ctx = CanvasRenderingContext2D;

/** What an animal stands on. */
export type Foot = "paw" | "hoof" | "cloven" | "nails" | "claws" | "hand" | "pads";

// ---------------------------------------------------------------------------------------------
// Limbs

const px = new Float32Array(4);
const py = new Float32Array(4);
const nx = new Float32Array(4);
const ny = new Float32Array(4);

/** A limb over four joints, `w` half as wide as given at each: one smooth outline, round at the top. */
function limb(c: Ctx, fill: string, w0: number, w1: number, w2: number, w3: number) {
  for (let i = 0; i < 4; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(3, i + 1);
    const dx = px[b]! - px[a]!;
    const dy = py[b]! - py[a]!;
    const d = Math.hypot(dx, dy) || 1;
    const w = i === 0 ? w0 : i === 1 ? w1 : i === 2 ? w2 : w3;
    nx[i] = (dy / d) * w;
    ny[i] = (-dx / d) * w;
  }
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(px[0]! + nx[0]!, py[0]! + ny[0]!);
  c.quadraticCurveTo(
    px[1]! + nx[1]! * 1.15,
    py[1]! + ny[1]! * 1.15,
    (px[1]! + px[2]! + nx[1]! + nx[2]!) / 2,
    (py[1]! + py[2]! + ny[1]! + ny[2]!) / 2,
  );
  c.quadraticCurveTo(px[2]! + nx[2]!, py[2]! + ny[2]!, px[3]! + nx[3]!, py[3]! + ny[3]!);
  c.lineTo(px[3]! - nx[3]!, py[3]! - ny[3]!);
  c.quadraticCurveTo(
    px[2]! - nx[2]!,
    py[2]! - ny[2]!,
    (px[1]! + px[2]! - nx[1]! - nx[2]!) / 2,
    (py[1]! + py[2]! - ny[1]! - ny[2]!) / 2,
  );
  c.quadraticCurveTo(px[1]! - nx[1]! * 1.15, py[1]! - ny[1]! * 1.15, px[0]! - nx[0]!, py[0]! - ny[0]!);
  // Over the top in an arc, away from the paw.
  const a = Math.atan2(-ny[0]!, -nx[0]!);
  c.arc(px[0]!, py[0]!, w0, a, a + Math.PI);
  c.fill();
}

/**
 * A leg from its joint at the body (x, y) to its foot on the floor (fx, fy). A foreleg's elbow points back,
 * its wrist forward; a hind leg's knee points forward and its hock back, more the higher the foot comes.
 */
export function legOf(
  c: Ctx,
  fore: boolean,
  x: number,
  y: number,
  fx: number,
  fy: number,
  long: number,
  w: number,
  f: number,
  fill: string,
  paw: string,
  foot: Foot,
  sock?: string,
  far = false,
): void {
  const hoofed = foot === "hoof" || foot === "cloven";
  const ankle = hoofed ? 0.31 : foot === "nails" ? 0.52 : 0.4;
  const ay = fy - w * (hoofed ? 0.62 : 0.42);
  const d = Math.hypot(fx - x, ay - y);
  // What the leg is too long for shows as bend.
  const bend = (Math.sqrt(Math.max(0, long * long - d * d)) * 0.5 + w * 0.22) * f;
  px[0] = x;
  py[0] = y;
  px[3] = fx - w * 0.06 * f;
  py[3] = ay;
  if (fore) {
    px[1] = lerp(x, fx, 0.36) - bend * 0.8;
    py[1] = lerp(y, ay, 0.4);
    px[2] = lerp(x, fx, 0.74) + bend * 0.34;
    py[2] = lerp(y, ay, 0.76);
  } else {
    px[1] = lerp(x, fx, 0.3) + bend * 0.95;
    py[1] = lerp(y, ay, 0.38);
    px[2] = lerp(x, fx, 0.72) - bend * 0.95;
    py[2] = lerp(y, ay, 0.7);
  }
  limb(c, fill, w * (fore ? 0.72 : 0.86), w * (fore ? 0.6 : 0.7), w * (ankle + 0.05), w * ankle);
  if (sock) {
    // From the joint down, in the colour of the foot.
    const mx = (px[1]! + px[2]!) / 2;
    const my = (py[1]! + py[2]!) / 2;
    c.strokeStyle = sock;
    c.lineWidth = w * 1.02;
    c.beginPath();
    c.moveTo(lerp(mx, px[2]!, 0.3), lerp(my, py[2]!, 0.3));
    c.quadraticCurveTo(px[2]!, py[2]!, px[3]!, py[3]!);
    c.stroke();
  }
  footOf(c, foot, fx, fy, w, f, paw, far);
}

/** A foot flat on the floor at (x, y), pointing the way its body does. */
export function footOf(c: Ctx, foot: Foot, x: number, y: number, w: number, f: number, paw: string, far = false): void {
  const long = w * lerp(0.62, 0.86, f);
  c.fillStyle = paw;
  c.beginPath();
  if (lite) {
    c.ellipse(x + w * 0.2 * f, y - w * 0.3, long * 0.9, w * 0.4, 0, 0, TAU);
    c.fill();
    return;
  }
  if (foot === "hoof" || foot === "cloven") {
    // A hard slanted wall, broader below, a tuft of the leg's own hair over it.
    const h = w * 0.62;
    const s = w * 0.42;
    c.moveTo(x - s * 0.8 + w * 0.02 * f, y - h);
    c.lineTo(x + s * 0.86, y - h);
    c.quadraticCurveTo(x + s * (1 + 0.5 * f), y - h * 0.3, x + s * (1.05 + 0.5 * f), y);
    c.lineTo(x - s * 1.08, y);
    c.quadraticCurveTo(x - s * 1.06, y - h * 0.5, x - s * 0.8, y - h);
    c.fill();
    if (far) return;
    if (foot === "cloven") line(c, celShade(paw, 0.4), w * 0.12, x + s * 0.25 * f, y - h * 0.75, x + s * 0.34 * f, y);
    return;
  }
  // Heel, instep, then the toes in a row of soft bumps.
  const h = w * (foot === "nails" ? 0.66 : foot === "hand" ? 0.44 : 0.58);
  c.moveTo(x - long * 0.62, y);
  c.quadraticCurveTo(x - long * 0.86, y - h * 0.9, x - long * 0.2, y - h * 1.12);
  c.quadraticCurveTo(x + long * 0.42, y - h * 1.2, x + long * (0.62 + 0.3 * f), y - h * 0.72);
  c.quadraticCurveTo(x + long * (0.8 + 0.42 * f), y - h * 0.2, x + long * (0.62 + 0.4 * f), y);
  c.closePath();
  c.fill();
  if (far) return;
  if (foot === "pads") {
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const t = x + (i - 0.6) * w * 0.62 + w * 0.3 * f;
      c.moveTo(t + w * 0.32, y - w * 0.12);
      c.arc(t, y - w * 0.12, w * 0.32, 0, TAU);
    }
    c.fill();
    return;
  }
  if (foot === "nails" || foot === "claws") {
    c.fillStyle = "#fff3da";
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const t = x + long * lerp((i - 1) * 0.42, 0.3 + i * 0.3, f);
      const u = y - w * (i === 2 ? 0.1 : 0.06);
      if (foot === "nails") c.ellipse(t, u - w * 0.08, w * 0.13, w * 0.15, 0, 0, TAU);
      else {
        c.moveTo(t - w * 0.1, u - w * 0.2);
        c.quadraticCurveTo(t + w * 0.3 * f, u - w * 0.16, t + w * (0.34 * f + 0.02), u + w * 0.1);
        c.lineTo(t - w * 0.08, u);
      }
      c.closePath();
    }
    c.fill();
    return;
  }
  // Two lines between three toes.
  c.strokeStyle = celShade(paw, 0.26);
  c.lineWidth = w * 0.13;
  c.beginPath();
  for (let i = 0; i < 2; i++) {
    const t = x + long * lerp((i - 0.5) * 0.56, 0.46 + i * 0.3, f);
    c.moveTo(t, y - w * 0.36);
    c.quadraticCurveTo(t + w * 0.1 * f, y - w * 0.18, t + w * 0.05 * f, y - w * 0.04);
  }
  c.stroke();
}
function line(c: Ctx, colour: string, w: number, x0: number, y0: number, x1: number, y1: number) {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
}

// ---------------------------------------------------------------------------------------------
// The trunk

/**
 * The outline of a body from hip to shoulder: a rounded rump, a back that dips between the two, withers, a deep
 * chest and a belly drawn up toward the hind legs by `tuck`. `f` how much of its side shows: end on it is round.
 */
export function trunk(
  c: Ctx,
  hx: number,
  hy: number,
  rh: number,
  sx: number,
  sy: number,
  rs: number,
  tuck: number,
  f: number,
): void {
  const dx = sx - hx;
  const dy = sy - hy;
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const ux = dx / d;
  const uy = dy / d;
  // Up off the spine, whichever way it runs.
  const vx = uy;
  const vy = -ux;
  const k = Math.min(1, d / (rh + rs)) * f;
  const mid = (rh + rs) / 2;
  const mx = (hx + sx) / 2;
  const my = (hy + sy) / 2;
  const back = mid * (1 - 0.1 * k);
  const belly = mid * (1 - tuck * k);
  const q = 0.56;
  c.beginPath();
  c.moveTo(hx - ux * rh, hy - uy * rh);
  c.bezierCurveTo(
    hx - ux * rh + vx * rh * q,
    hy - uy * rh + vy * rh * q,
    hx - ux * rh * q + vx * rh,
    hy - uy * rh * q + vy * rh,
    hx + vx * rh,
    hy + vy * rh,
  );
  c.bezierCurveTo(
    lerp(hx, mx, 0.6) + vx * rh,
    lerp(hy, my, 0.6) + vy * rh,
    mx - ux * d * 0.14 + vx * back,
    my - uy * d * 0.14 + vy * back,
    mx + vx * back,
    my + vy * back,
  );
  c.bezierCurveTo(
    mx + ux * d * 0.16 + vx * back,
    my + uy * d * 0.16 + vy * back,
    lerp(sx, mx, 0.42) + vx * rs,
    lerp(sy, my, 0.42) + vy * rs,
    sx + vx * rs,
    sy + vy * rs,
  );
  const chest = rs * (1 + 0.1 * k);
  c.bezierCurveTo(
    sx + ux * rs * q + vx * rs,
    sy + uy * rs * q + vy * rs,
    sx + ux * chest + vx * rs * q,
    sy + uy * chest + vy * rs * q,
    sx + ux * chest - vx * rs * 0.2 * k,
    sy + uy * chest - vy * rs * 0.2 * k,
  );
  c.bezierCurveTo(
    sx + ux * chest - vx * rs * (q + 0.2 * k),
    sy + uy * chest - vy * rs * (q + 0.2 * k),
    sx + ux * rs * q - vx * chest,
    sy + uy * rs * q - vy * chest,
    sx - vx * chest,
    sy - vy * chest,
  );
  c.bezierCurveTo(
    lerp(sx, mx, 0.5) - vx * chest,
    lerp(sy, my, 0.5) - vy * chest,
    mx + ux * d * 0.1 - vx * belly,
    my + uy * d * 0.1 - vy * belly,
    mx - ux * d * 0.14 * k - vx * belly,
    my - uy * d * 0.14 * k - vy * belly,
  );
  const loin = rh * (1 - tuck * 0.5 * k);
  c.bezierCurveTo(
    lerp(hx, mx, 0.4) - vx * belly,
    lerp(hy, my, 0.4) - vy * belly,
    hx + ux * rh * 0.3 - vx * loin,
    hy + uy * rh * 0.3 - vy * loin,
    hx - vx * loin,
    hy - vy * loin,
  );
  c.bezierCurveTo(
    hx - ux * rh * q - vx * loin,
    hy - uy * rh * q - vy * loin,
    hx - ux * rh - vx * loin * q,
    hy - uy * rh - vy * loin * q,
    hx - ux * rh,
    hy - uy * rh,
  );
  c.closePath();
}

/**
 * A woolly outline round the hull of two circles, as one path: `n` rounded locks standing `deep` off it, those behind
 * dragged by `lag`, all of them by `drop`. End on, or for a head or a pompom, the two circles are one.
 */
export function fleece(
  c: Ctx,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
  deep: number,
  n: number,
  lag = 0,
  drop = 0,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy);
  // Two round ends and two straight sides, walked at one pace.
  const at = Math.atan2(dy, dx);
  const side = d;
  const total = Math.PI * (r0 + r1) + side * 2;
  const count = lite ? Math.ceil(n * 0.6) : n;
  c.beginPath();
  for (let i = 0; i <= count * 2; i++) {
    let s = ((i / 2 / count) * total) % total;
    let x: number;
    let y: number;
    let a: number;
    const q0 = Math.PI * r0;
    const q1 = Math.PI * r1;
    if (s < q0) {
      a = at + Math.PI / 2 + s / r0;
      x = x0 + Math.cos(a) * r0;
      y = y0 + Math.sin(a) * r0;
    } else if ((s -= q0) < side) {
      a = at - Math.PI / 2;
      const r = lerp(r0, r1, s / side);
      x = lerp(x0, x1, s / side) + Math.cos(a) * r;
      y = lerp(y0, y1, s / side) + Math.sin(a) * r;
    } else if ((s -= side) < q1) {
      a = at - Math.PI / 2 + s / r1;
      x = x1 + Math.cos(a) * r1;
      y = y1 + Math.sin(a) * r1;
    } else {
      s -= q1;
      a = at + Math.PI / 2;
      const r = lerp(r1, r0, s / side);
      x = lerp(x1, x0, s / side) + Math.cos(a) * r;
      y = lerp(y1, y0, s / side) + Math.sin(a) * r;
    }
    if (i === 0) c.moveTo(x, y);
    else if (i % 2 === 1) {
      // The swell of a lock, heavier toward the floor.
      const k = deep * 2 * (1 + 0.18 * Math.sin(i * 2.7));
      mx = x + Math.cos(a) * k - lag * 0.5;
      my = y + Math.sin(a) * k - drop * 0.5 + deep * 0.3;
    } else c.quadraticCurveTo(mx, my, x, y);
  }
  c.closePath();
}
let mx = 0;
let my = 0;

/** Its coat in a few strokes along the flank: locks of fur, or rows of scales. */
export function coatMarks(
  c: Ctx,
  kind: "fur" | "scales",
  tone: string,
  hx: number,
  hy: number,
  rh: number,
  sx: number,
  sy: number,
  f: number,
): void {
  c.strokeStyle = celShade(tone, 0.12);
  c.lineWidth = 0.42;
  c.beginPath();
  for (let i = 0; i < MARKS.length; i++) {
    const [k, up] = MARKS[i]!;
    const x = lerp(hx, sx, k);
    const y = lerp(hy, sy, k) + up * rh;
    if (kind === "fur") {
      c.moveTo(x + 0.8 * f, y - 0.35);
      c.quadraticCurveTo(x, y + 0.35, x - 0.9 * f, y + 0.3);
    } else {
      c.moveTo(x - 0.65, y - 0.3);
      c.quadraticCurveTo(x, y + 0.65, x + 0.65, y - 0.3);
    }
  }
  c.stroke();
}
const MARKS = [
  [-0.24, 0.12],
  [0.06, -0.34],
  [0.3, 0.24],
  [0.46, -0.3],
  [0.72, 0.08],
  [0.94, -0.36],
] as const;

// ---------------------------------------------------------------------------------------------
// Ribbons

const BEND = 14;
export const ribX = new Float32Array(BEND);
export const ribY = new Float32Array(BEND);
const ribN = new Float32Array(BEND * 2);

/**
 * The ribbon through the first `n` points of `ribX`, `ribY`, half as wide as `wide(k)` at each part `k` of its length,
 * from `from` to `to`: a tail, a neck, a band across one. It ends in a point where it is given no width.
 */
export function ribbon(
  c: Ctx,
  fill: string,
  n: number,
  wide: (k: number) => number,
  from = 0,
  to = 1,
  shift = 0,
): void {
  const last = n - 1;
  const i0 = Math.max(0, Math.floor(from * last + 1e-3));
  const i1 = Math.min(last, Math.ceil(to * last - 1e-3));
  if (i1 <= i0) return;
  for (let i = i0; i <= i1; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(last, i + 1);
    const dx = ribX[b]! - ribX[a]!;
    const dy = ribY[b]! - ribY[a]!;
    const d = Math.hypot(dx, dy) || 1;
    const w = Math.max(0.05, wide(i / last));
    ribN[i * 2] = (dy / d) * w;
    ribN[i * 2 + 1] = (-dx / d) * w;
  }
  const sx = shift * 0.6;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(ribX[i0]! + ribN[i0 * 2]! + sx, ribY[i0]! + ribN[i0 * 2 + 1]! + shift);
  side(c, i0, i1, 1, 1, sx, shift);
  // Round the end.
  const ex = ribX[i1]!;
  const ey = ribY[i1]!;
  const ox = ribN[i1 * 2]!;
  const oy = ribN[i1 * 2 + 1]!;
  if (to >= 1)
    c.quadraticCurveTo(ex + ox - oy * 1.3 + sx, ey + oy + ox * 1.3 + shift, ex - oy * 1.3 + sx, ey + ox * 1.3 + shift);
  if (to >= 1) c.quadraticCurveTo(ex - ox - oy * 1.3 + sx, ey - oy + ox * 1.3 + shift, ex - ox + sx, ey - oy + shift);
  else c.lineTo(ex - ox + sx, ey - oy + shift);
  side(c, i1, i0, -1, -1, sx, shift);
  c.closePath();
  c.fill();
}
function side(c: Ctx, from: number, to: number, step: 1 | -1, e: 1 | -1, sx: number, sy: number) {
  for (let i = from + step; i !== to; i += step) {
    const x = ribX[i]! + ribN[i * 2]! * e;
    const y = ribY[i]! + ribN[i * 2 + 1]! * e;
    const x1 = ribX[i + step]! + ribN[(i + step) * 2]! * e;
    const y1 = ribY[i + step]! + ribN[(i + step) * 2 + 1]! * e;
    c.quadraticCurveTo(
      x + sx,
      y + sy,
      (i + step === to ? x1 : (x + x1) / 2) + sx,
      (i + step === to ? y1 : (y + y1) / 2) + sy,
    );
  }
  if (Math.abs(to - from) === 1) c.lineTo(ribX[to]! + ribN[to * 2]! * e + sx, ribY[to]! + ribN[to * 2 + 1]! * e + sy);
}

// ---------------------------------------------------------------------------------------------
// Smaller things

/** A closed soft shape through `pts` (x, y in turn, in units of `sx`, `sy`) about (x, y). */
export function soft(c: Ctx, fill: string, pts: readonly number[], x: number, y: number, sx: number, sy = sx): void {
  const n = pts.length / 2;
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i % n) * 2;
    const b = ((i + 1) % n) * 2;
    const mx = x + ((pts[a]! + pts[b]!) / 2) * sx;
    const my = y + ((pts[a + 1]! + pts[b + 1]!) / 2) * sy;
    if (i === 0) c.moveTo(mx, my);
    else c.quadraticCurveTo(x + pts[a]! * sx, y + pts[a + 1]! * sy, mx, my);
  }
  c.closePath();
  c.fill();
}

/** Locks of fur hanging in points from (x0, y0) to (x1, y1), `long` at their longest. */
export function locks(
  c: Ctx,
  fill: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  long: number,
  n: number,
  lag: number,
): void {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x0, y0);
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const l = long * (0.72 + 0.28 * Math.sin((a + b) * 0.5 * Math.PI));
    const mx = lerp(x0, x1, (a + b) / 2) - lag;
    const my = lerp(y0, y1, (a + b) / 2) + l;
    c.quadraticCurveTo(lerp(x0, x1, a) - lag * 0.3, lerp(y0, y1, a) + l * 0.6, mx, my);
    c.quadraticCurveTo(lerp(x0, x1, b) - lag * 0.1, lerp(y0, y1, b) + l * 0.5, lerp(x0, x1, b), lerp(y0, y1, b));
  }
  c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - long * 0.7, x0, y0);
  c.fill();
}

/** A bird's foot: three toes before, one behind, with claws, or webbed between. Its ankle over (x, y) by `up`. */
export function clawOf(
  c: Ctx,
  fill: string,
  x: number,
  y: number,
  w: number,
  f: number,
  droop: number,
  web: boolean,
): void {
  if (web) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x - w * 0.36, y - w * 0.26);
    c.quadraticCurveTo(x + w * 0.4 * f, y - w * 0.62, x + w * lerp(0.76, 1.2, f), y - w * 0.12 + droop);
    c.quadraticCurveTo(
      x + w * lerp(0.42, 0.86, f),
      y + w * 0.02 + droop,
      x + w * lerp(0.3, 0.78, f),
      y + w * 0.16 + droop,
    );
    c.quadraticCurveTo(x + w * lerp(0, 0.5, f), y + w * 0.02, x - w * lerp(0.3, -0.24, f), y + w * 0.16);
    c.quadraticCurveTo(x - w * lerp(0.5, 0.06, f), y + w * 0.02, x - w * lerp(0.76, 0.42, f), y - w * 0.04);
    c.closePath();
    c.fill();
    return;
  }
  c.strokeStyle = fill;
  c.lineWidth = w * 0.34;
  c.beginPath();
  for (let i = -1; i < 2; i++) {
    c.moveTo(x, y - w * 0.3);
    c.quadraticCurveTo(
      x + w * (0.5 * f + i * 0.4 * (1 - f)),
      y - w * 0.34 + i * 0.1 * w,
      x + w * (1.04 * f + i * lerp(0.86, 0.16, f)),
      y + w * (0.02 + i * 0.1 * f) + droop * clamp01(1 - i * 0.3),
    );
  }
  c.moveTo(x, y - w * 0.3);
  c.lineTo(x - w * 0.62 * f, y - w * 0.02);
  c.stroke();
}

/** A shape from a thick root to a fine tip, bent by (cx, cy). */
export function taper(
  c: Ctx,
  fill: string,
  x0: number,
  y0: number,
  w: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
) {
  const a = Math.atan2(cy - y0, cx - x0) + Math.PI / 2;
  const dx = Math.cos(a) * w;
  const dy = Math.sin(a) * w;
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(x0 + dx, y0 + dy);
  c.quadraticCurveTo(cx + dx * 0.7, cy + dy * 0.7, x1, y1);
  c.quadraticCurveTo(cx - dx * 0.7, cy - dy * 0.7, x0 - dx, y0 - dy);
  c.arc(x0, y0, w, a + Math.PI, a + TAU);
  c.fill();
}
