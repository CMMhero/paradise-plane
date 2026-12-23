import { celShade } from "./cel";
import { angleDiff, dampTo } from "./ease";
import { hashSeed, rand } from "./pets";
import { breath, gaze, window01 } from "./pets-rig";
import { clamp01, lerp, smoothstep } from "./procedural";

/**
 * The garden's two squirrels. By themselves they are a function of the clock: each slot one runs from
 * its tree to the next in a few dashes with a frozen look round between, bounding with the back
 * arching and the brush of a tail streaming in a wave behind, then sits up to nibble. Someone too
 * close (this browser only) sends it up the nearest trunk; it peeks out and climbs down once the
 * way is clear.
 */

type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number };
const TAU = Math.PI * 2;
const FLOOR = 0.6;
const SEED = hashSeed("plaza-squirrels");

export const SPOOK_R = 80;
/** Average speed on a run, pauses included, units per second. */
const SPEED = 108;
/** Speed of a dash for the tree. */
const BOLT = 300;
/** How fast it makes up ground on its own day after coming down. */
const CATCH_UP = 220;
/** Ground covered by one bound. */
const BOUND = 33;
/** How long the coast must be clear before it comes down, and the climb itself, ms. */
const WAIT_MS = 3_200;
const CLIMB_MS = 520;
const TRUNK_UP = 44;

export const SQUIRRELS: readonly { trunks: readonly Pt[]; seg: number }[] = [
  {
    trunks: [
      { x: 237, y: 234 },
      { x: 421, y: 234 },
      { x: 157, y: 778 },
    ],
    seg: 11_000,
  },
  {
    trunks: [
      { x: 1017, y: 144 },
      { x: 1297, y: 478 },
    ],
    seg: 12_000,
  },
];

export type Squirrel = {
  x: number;
  y: number;
  /** Which way it points, radians on the floor plan. */
  heading: number;
  /** Bounds so far, and how much it is running (0..1). */
  bounds: number;
  run: number;
  /** Sitting up on its haunches, 0..1. */
  sit: number;
  /** 0 out in the open .. 1 up the tree and out of sight. */
  hide: number;
  /** Climbing: how far round it has gone to point up (or down) the trunk, 0..1. */
  climb: number;
  shown: number;
  /** Where it fled from and to. */
  fromX: number;
  fromY: number;
  tree: number;
  /** Down again and running after its own day, and how far behind that is. */
  homing: boolean;
  offX: number;
  offY: number;
  clear: number;
  /** ms the dash to the tree takes. */
  boltMs: number;
  turn: number;
};
export const createSquirrel = (): Squirrel => ({
  x: 0,
  y: 0,
  heading: 0,
  bounds: 0,
  run: 0,
  sit: 1,
  hide: 0,
  climb: 0,
  shown: 1,
  fromX: 0,
  fromY: 0,
  tree: 0,
  homing: false,
  offX: 0,
  offY: 0,
  clear: 0,
  boltMs: 1,
  turn: 0,
});

/** Where squirrel `i` is at `now` left to itself. */
export function squirrelInto(i: number, now: number, s: Squirrel): Squirrel {
  const def = SQUIRRELS[i]!;
  const n = def.trunks.length;
  const k = Math.floor(now / def.seg);
  const from = def.trunks[k % n]!;
  const to = def.trunks[(k + 1) % n]!;
  const into = now - k * def.seg;
  const delay = 700 + rand(SEED + i, k, 14) * 2_300;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const ms = (dist / SPEED) * 1000;
  const u = clamp01((into - delay) / ms);
  // Dashes: each starts and ends at a stand, with a freeze before the next.
  const dashes = Math.max(1, Math.round(dist / 130));
  const at = u * dashes;
  const n0 = Math.min(dashes - 1, Math.floor(at));
  const go = (at - n0) / 0.76;
  const share = (n0 + smoothstep(go)) / dashes;
  s.x = lerp(from.x, to.x, share);
  s.y = lerp(from.y, to.y, share);
  s.bounds = (share * dist) / BOUND;
  s.run = now <= 0 ? 0 : u <= 0 || u >= 1 ? 0 : smoothstep(go / 0.12) * smoothstep((1 - go) / 0.14);
  // It turns to the next tree before it sets off, and round to the lawn once there.
  const heading = Math.atan2(dy, dx);
  const rest = restAt(i, k - 1);
  const settled = restAt(i, k);
  s.heading =
    u <= 0
      ? rest + angleDiff(rest, heading) * smoothstep((into - delay + 420) / 380)
      : heading + angleDiff(heading, settled) * smoothstep((into - delay - ms - 250) / 420);
  const resting =
    u >= 1 ? smoothstep((into - delay - ms - 350) / 420) : u <= 0 ? 1 - smoothstep((into - delay + 460) / 300) : 0;
  s.sit = now <= 0 ? 1 : resting;
  return s;
}
const restAt = (i: number, k: number) => (rand(SEED + i, k, 5) < 0.5 ? 0.45 : 2.7);

/** Moves squirrel `i` one frame; `near` is how far the closest person is. */
export function stepSquirrel(s: Squirrel, i: number, now: number, dtMs: number, near: number, still: boolean): void {
  const px = s.x;
  const py = s.y;
  const wasBounds = s.bounds;
  if (still || (s.hide === 0 && near >= SPOOK_R)) {
    squirrelInto(i, still ? 0 : now, s);
    s.hide = 0;
    s.homing = false;
    s.climb = 0;
    s.shown = 1;
    if (still) s.turn = 0;
    else if (s.turn !== 0) {
      s.turn = dampTo(angleDiff(0, s.turn), 0, 9, dtMs);
      if (Math.abs(s.turn) < 0.01) s.turn = 0;
    }
    s.heading += s.turn;
    return;
  }
  const { trunks } = SQUIRRELS[i]!;
  const headed = s.heading;
  const scared = near < SPOOK_R + 30;
  // Startled again on its way back: a new dash, from here.
  if (s.homing && scared) {
    s.homing = false;
    s.hide = 0;
  }
  if (s.hide === 0) {
    // Off to the closest tree, from right where it is.
    let best = Infinity;
    for (let j = 0; j < trunks.length; j++) {
      const d = Math.hypot(trunks[j]!.x - s.x, trunks[j]!.y - s.y);
      if (d < best) {
        best = d;
        s.tree = j;
      }
    }
    s.fromX = s.x;
    s.fromY = s.y;
    s.boltMs = (best / BOLT) * 1000 + 160;
    s.clear = 0;
    s.hide = 1e-4;
  }
  s.clear = scared ? 0 : s.clear + dtMs;
  const whole = s.boltMs + CLIMB_MS;
  const down = s.clear > WAIT_MS;
  const tree = trunks[s.tree]!;
  const fx = tree.x - 3;
  const split = s.boltMs / whole;
  if (!s.homing) s.hide = clamp01(s.hide + (down ? -dtMs / (whole * 1.6) : dtMs / whole));
  const { bounds, run, sit } = s;
  squirrelInto(i, now, s);
  if (down && !s.homing && s.hide <= split) {
    // Down at the foot of the tree. Its own day went on meanwhile, and it runs after that.
    s.homing = true;
    s.hide = 1e-4;
    s.offX = fx - s.x;
    s.offY = tree.y - s.y;
  }
  const up = clamp01((s.hide - split) / (1 - split));
  if (s.homing) {
    // Easing in at the end, and never faster than it can run.
    const left = Math.hypot(s.offX, s.offY);
    const keep = left > 0 ? 1 - Math.min(1, (Math.min(left * 2.6 + 4, CATCH_UP) * dtMs) / 1000 / left) : 0;
    s.offX *= keep;
    s.offY *= keep;
    s.x += s.offX;
    s.y += s.offY;
  } else {
    const over = smoothstep(s.hide / split);
    s.x = lerp(s.fromX, fx, over);
    s.y = lerp(s.fromY, tree.y, over) - TRUNK_UP * smoothstep(up);
  }
  s.bounds = bounds;
  s.run = run;
  s.sit = sit;
  const moved = Math.hypot(s.x - px, s.y - py);
  s.bounds = wasBounds + moved / BOUND;
  s.run = dampTo(s.run, moved > 0.05 ? 1 : 0, 14, dtMs);
  s.sit = dampTo(s.sit, 0, 14, dtMs);
  s.climb = s.homing ? dampTo(s.climb, 0, 12, dtMs) : smoothstep((s.hide - split * 0.86) / (split * 0.2 + 0.05));
  // Round the back of the trunk at the top.
  s.shown = 1 - smoothstep((up - 0.72) / 0.28);
  const way = moved > 0.05 ? Math.atan2(s.y - py, s.x - px) : headed;
  s.heading = headed + angleDiff(headed, way) * (1 - Math.exp((-14 * dtMs) / 1000));
  if (s.homing && Math.abs(s.offX) + Math.abs(s.offY) < 0.6) {
    s.homing = false;
    s.hide = 0;
    s.climb = 0;
    s.shown = 1;
    const from = s.heading;
    squirrelInto(i, now, s);
    s.turn = angleDiff(s.heading, from);
    s.heading = from;
  }
}

// ---------------------------------------------------------------------------------------------
// Drawing

const COAT = "#a8683a";
const COAT_DARK = celShade(COAT);
const TAIL = "#c98a52";
const TAIL_TIP = "#e8b98a";
const BELLY = "#ecd2ad";
const INK = "#1d1a1c";

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.05, rx), Math.max(0.05, ry), rot, 0, TAU);
  ctx.fill();
};

const TX = new Float64Array(6);
const TY = new Float64Array(6);

export function drawSquirrel(ctx: Ctx, s: Squirrel, i: number, t: number) {
  if (s.shown <= 0.02) return;
  const cos = Math.cos(s.heading);
  const sin = Math.sin(s.heading);
  const { run, sit } = s;
  // On the trunk there is no floor to foreshorten: it lies along the bark.
  const floor = lerp(FLOOR, 1, s.climb);
  const a = s.bounds * TAU;
  const rock = Math.sin(a) * run;
  const hop = Math.max(0, Math.sin(a - 0.7)) * run * 3.4 * (1 - s.climb * 0.8);
  const open = 1 + Math.cos(a) * 0.24 * run;
  const flat = 1 - sit * 0.55;
  const air = breath(t, "awake") * 0.12;
  // Hips and shoulders: level on the run, rocking; sitting, the chest stands over the haunches.
  const half = 2.5 * open * flat;
  const hx = -cos * half;
  const hy = -sin * half * floor - (2.3 + hop - rock * 0.9);
  const sx = cos * half;
  const sy = sin * half * floor - (2.4 + hop + rock * 0.9 + sit * 3.2 + air);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.globalAlpha = s.shown;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (s.climb < 0.9) oval(ctx, 0, 0.8, 4.6 - hop * 0.4, 1.5, `rgba(10,10,22,${0.2 * (1 - s.climb)})`);

  const tail = () => {
    // The brush: a chain of joints, each a beat behind; up over the back at rest, streaming on the run.
    const flick = window01(t % 2_300, 300, 1_000, 150) * Math.sin(t / 48) * (1 - run);
    let x = hx - cos * 1.4;
    let y = hy - sin * 1.4 * floor;
    let pitch = lerp(1.25, 0.25, run) - s.climb * 0.2;
    TX[0] = x;
    TY[0] = y;
    for (let j = 1; j < 6; j++) {
      const curl = lerp(j < 3 ? 0.1 : -0.75, 0, run);
      pitch += curl + Math.sin(a - j * 0.85) * 0.34 * run + flick * 0.16 * j * 0.6;
      const c = Math.cos(pitch) * 2.35;
      x -= cos * c;
      y -= sin * c * floor + Math.sin(pitch) * 2.35;
      TX[j] = x;
      TY[j] = y;
    }
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? TAIL_TIP : TAIL;
      ctx.lineWidth = pass ? 1.4 : 4;
      ctx.beginPath();
      const first = pass ? 2 : 0;
      ctx.moveTo(TX[first]!, TY[first]!);
      for (let j = first + 1; j < 6; j++) ctx.lineTo(TX[j]!, TY[j]!);
      ctx.stroke();
    }
  };
  const toward = sin >= -0.1;
  if (toward) tail();

  // Legs: hind pair and front pair, gathered and flung out in turn.
  ctx.strokeStyle = COAT_DARK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const ox = -sin * side * 1.2;
    const oy = cos * side * 1.2 * floor;
    const hind = -Math.cos(a) * 2.6 * run + sit * 1.6;
    ctx.moveTo(hx + ox, hy + oy + 0.8);
    ctx.lineTo(hx + ox + cos * hind, sin * (hind - half) * floor + oy - Math.max(0, hop - 1.2) * 0.8 - 0.2);
    if (sit < 0.6) {
      const fore = Math.cos(a) * 2.8 * run + 0.4;
      ctx.moveTo(sx + ox, sy + oy + 0.8);
      ctx.lineTo(sx + ox + cos * fore, sin * (fore + half) * floor + oy - Math.max(0, hop - 1.2) * 0.8 - 0.2);
    }
  }
  ctx.stroke();

  // The body: shade, then the lit side, the back arched while it gathers.
  const arch = (1 - open) * 6 - sit * 0.6;
  const mx = (hx + sx) / 2 - cos * sit * 0.8;
  const my = (hy + sy) / 2 - arch;
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? COAT : COAT_DARK;
    ctx.lineWidth = pass ? 3.9 : 4.7;
    const up = pass ? 0.35 : 0;
    ctx.beginPath();
    ctx.moveTo(hx, hy - up);
    ctx.quadraticCurveTo(mx, my - up, sx, sy - up);
    ctx.stroke();
  }
  if (sit > 0.05 && toward) oval(ctx, sx - cos * 0.1 + cos * 0.6, (sy + hy) / 2 + 0.6, 1.5 * sit, 2.3 * sit, BELLY);
  if (sit > 0.05) oval(ctx, hx + cos * 0.8, hy + 0.5, 2.3 * sit, 2.1 * sit, COAT);

  // The head: quick looks round; sitting, the paws turn a nut at its mouth.
  const nibble = sit * window01(t % 5_300, 700, 3_900, 200);
  const look = gaze(t + i * 700, SEED + i, 1_100, 90) * (1 - run) * (1 - nibble * 0.8);
  const yaw = s.heading + look * 0.9 + cos * 0.3;
  const fx = Math.cos(yaw);
  const fy = Math.sin(yaw);
  const nx = sx + cos * 2.2 * (1 - sit * 0.6);
  const ny =
    sy + sin * 2.2 * floor * (1 - sit * 0.6) - 1.9 + s.climb * 1.6 + Math.sin(t / 52) * 0.18 * nibble - rock * 0.3;
  for (const side of [-1, 1]) {
    const ex = nx - fx * 0.6 - fy * side * 1.25;
    const ey = ny - 1.9 + fx * side * 0.45;
    oval(ctx, ex, ey, 0.75, 1.25, side * fx > 0 ? COAT_DARK : "#7a4a28", -fy * side * 0.25);
  }
  oval(ctx, nx, ny, 2.15, 1.95, COAT_DARK);
  oval(ctx, nx - 0.15, ny - 0.25, 1.95, 1.65, COAT);
  if (fy > -0.35) {
    oval(ctx, nx + fx * 1.5, ny + 0.5 + fy * 0.3, 0.95, 0.75, BELLY);
    oval(ctx, nx + fx * 2.35, ny + 0.2 + fy * 0.4, 0.35, 0.3, INK);
    for (const side of [-1, 1]) {
      const ey = fy * 0.9 + fx * side * 1.05;
      if (ey < -0.35) continue;
      oval(
        ctx,
        nx + fx * 0.95 - fy * side * 1.05,
        ny - 0.35 + ey * 0.25,
        0.42,
        t > 0 && (t + i * 1_100) % 2_700 < 110 ? 0.1 : 0.5,
        INK,
      );
    }
  }
  if (sit > 0.3) {
    ctx.strokeStyle = COAT_DARK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    const hold = nibble * 1;
    for (const side of [-1, 1]) {
      ctx.moveTo(sx - sin * side * 1.4, sy + 0.9 + cos * side * 0.5);
      ctx.lineTo(nx + fx * 1.7 - fy * side * 0.6, lerp(sy + 2, ny + 1.5, hold) + fx * side * 0.3);
    }
    ctx.stroke();
    if (hold > 0.3) oval(ctx, nx + fx * 2.1, ny + 1.35 + Math.sin(t / 52) * 0.15, 0.95, 0.8, "#6b4526");
  }
  if (!toward) tail();
  ctx.restore();
}
