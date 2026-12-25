import { forFeet, planPath, roomById } from "@plaza/contracts";
import { drawAs, pointAlong, poseKey, putFoot, restPose } from "./critter-art";
import { stamp, stamping, steps } from "./critter-stamps";
import { petArt } from "./figure-pets-all";
import { angleDiff, dampTo } from "./ease";
import type { Coat } from "./figure-pets-coats";
import { softOval } from "./light-cast";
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

/** A run from tree to tree: its corners, how far along each is, and the whole length. */
type Run = { points: readonly Pt[]; upTo: readonly number[]; length: number };
const runs = new Map<string, Run>();
/** Round the furniture, worked out the first time it is run. */
function runOf(i: number, from: number): Run {
  const key = `${i}:${from}`;
  let run = runs.get(key);
  if (!run) {
    const { trunks } = SQUIRRELS[i]!;
    const a = trunks[from]!;
    const points = [a, ...planPath(forFeet(roomById("garden")), a, trunks[(from + 1) % trunks.length]!)];
    let length = 0;
    const upTo = points.map(
      (p, j) => (length += j === 0 ? 0 : Math.hypot(p.x - points[j - 1]!.x, p.y - points[j - 1]!.y)),
    );
    runs.set(key, (run = { points, upTo, length }));
  }
  return run;
}
/** It turns this far before and after a corner. */
const TURN_IN = 16;
const spot = { x: 0, y: 0, heading: 0 };
/** `far` along `run`, and which way it runs there. */
function alongRun({ points, upTo }: Run, far: number): typeof spot {
  let j = 1;
  while (j < points.length - 1 && far > upTo[j]!) j += 1;
  const a = points[j - 1]!;
  const b = points[j]!;
  const k = clamp01((far - upTo[j - 1]!) / Math.max(1, upTo[j]! - upTo[j - 1]!));
  spot.x = lerp(a.x, b.x, k);
  spot.y = lerp(a.y, b.y, k);
  const way = (n: number) => Math.atan2(points[n]!.y - points[n - 1]!.y, points[n]!.x - points[n - 1]!.x);
  spot.heading = way(j);
  const past = far - upTo[j - 1]!;
  const ahead = upTo[j]! - far;
  if (j > 1 && past < TURN_IN) spot.heading += angleDiff(spot.heading, way(j - 1)) * (0.5 - past / TURN_IN / 2);
  else if (j < points.length - 1 && ahead < TURN_IN)
    spot.heading += angleDiff(spot.heading, way(j + 1)) * (0.5 - ahead / TURN_IN / 2);
  return spot;
}

/** Where squirrel `i` is at `now` left to itself. */
export function squirrelInto(i: number, now: number, s: Squirrel): Squirrel {
  const def = SQUIRRELS[i]!;
  const n = def.trunks.length;
  const k = Math.floor(now / def.seg);
  const way = runOf(i, k % n);
  const into = now - k * def.seg;
  const delay = 700 + rand(SEED + i, k, 14) * 2_300;
  const dist = way.length;
  const ms = (dist / SPEED) * 1000;
  const u = clamp01((into - delay) / ms);
  // Dashes: each starts and ends at a stand, with a freeze before the next.
  const dashes = Math.max(1, Math.round(dist / 130));
  const at = u * dashes;
  const n0 = Math.min(dashes - 1, Math.floor(at));
  const go = (at - n0) / 0.76;
  const share = (n0 + smoothstep(go)) / dashes;
  const { x, y, heading } = alongRun(way, share * dist);
  s.x = x;
  s.y = y;
  s.bounds = (share * dist) / BOUND;
  s.run = now <= 0 ? 0 : u <= 0 || u >= 1 ? 0 : smoothstep(go / 0.12) * smoothstep((1 - go) / 0.14);
  // It turns to the next tree before it sets off, and round to the lawn once there.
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

/** The two of them: a red one and a browner one. */
const COATS: readonly Coat[] = [
  { body: "#c46a33", belly: "#fbead0", dark: "#7d3d1c", accent: "#f2a3b3", stars: false },
  { body: "#a5714a", belly: "#f6e6cf", dark: "#6a4529", accent: "#f2a3b3", stars: false },
];
/** Its size against the companion's drawing. */
const DRAWN = 0.68;
/** Half its body and half its stance, the drawing's units; how far a foot reaches in a bound. */
const HALF = 2.4;
const APART = 1.2;
const REACH = 4.4;
/** When in a bound each foot lands (fore pair, hind pair), and how much of it a foot bears the weight. */
const LANDS = [0.46, 0.56, 0, 0.08] as const;
const BEARS = 0.34;
const pose = restPose();
const SQUIRREL_BOX = { x: -17, y: -20, w: 34, h: 24 } as const;

export function drawSquirrel(ctx: Ctx, s: Squirrel, i: number, t: number) {
  if (s.shown <= 0.02) return;
  const { climb } = s;
  const stamped = stamping(ctx);
  // As a picture: its turns in 24, a bound in twelve, the rest by eye.
  const r = (v: number, n: number) => (stamped ? steps(v, n) : v);
  const run = r(s.run, 3);
  const sit = r(s.sit, 4);
  // On the trunk it lies along the bark, seen from the side: nose up going up, nose down coming back.
  const up = climb > 0 ? smoothstep(climb) : 0;
  const nose = Math.sin(s.heading) > 0.2 ? 1 : -1;
  const side = Math.cos(s.heading) < 0 ? Math.PI : 0;
  const heading = r(s.heading + angleDiff(s.heading, side) * up, 12 / Math.PI);
  const nibble = r(sit * window01((t + i * 1_900) % 5_300, 700, 3_900, 200), 3);
  const look = gaze(t + i * 700, SEED + i, 1_100, 90) * (1 - run) * (1 - nibble * 0.8);
  const m = pointAlong(pose, heading, r(look * 0.7, 5));
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const bound = run > 0 ? r(s.bounds - Math.floor(s.bounds), 12) % 1 : 0;
  pose.t = !stamped ? t : t > 0 && nibble > 0 ? 1_000 + (Math.floor(t / 60) % 16) * 60 : t > 0 ? 1_000 : 0;
  pose.seed = i * 31;
  pose.walk = run;
  pose.run = run;
  pose.phase = bound * TAU;
  pose.sit = sit;
  // An acorn, turned round and round in its paws.
  pose.groom = nibble;
  pose.look = r(look * 0.6, 4);
  pose.breath = r(breath(t, "awake"), 1);
  pose.shut = t > 0 && (t + i * 1_100) % 2_700 < 110 ? 1 : 0;
  pose.ear = r(window01(t % 2_300, 300, 700, 110), 2);
  pose.drag = run * 0.7;
  pose.bounce = t > 0 ? r(Math.sin(t / 48) * window01(t % 2_300, 300, 1_000, 150) * (1 - run), 2) : 0;
  for (let n = 0; n < 4; n++) {
    const q = bound - LANDS[n]!;
    const f = q - Math.floor(q);
    const swing = clamp01((f - BEARS) / (1 - BEARS));
    const at = (swing <= 0 ? 0.5 - f / BEARS : swing * swing * (3 - 2 * swing) - 0.5) * REACH * run;
    const along = (n < 2 ? HALF : -HALF) + at;
    const apart = n % 2 === 0 ? -APART : APART;
    putFoot(
      pose,
      n,
      m,
      1,
      cos * along - sin * apart,
      (sin * along + cos * apart) * FLOOR,
      Math.sin(swing * Math.PI) * 1.5 * run,
    );
  }
  const air = Math.max(0, Math.sin(s.bounds * TAU - 0.7)) * run * (1 - up);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.globalAlpha = s.shown;
  if (up < 0.9) softOval(ctx, 0, 0.6, 5.4 - air * 0.8, 1.8, 0.24 * (1 - up));
  ctx.translate(0, -air * 2.2);
  if (up > 0) {
    // Its feet are on the bark, its back to the open.
    ctx.translate(-m * nose * -3 * up * 0.5, 0);
    ctx.rotate(m * nose * (Math.PI / 2) * up);
  }
  const body = (c: Ctx) => void drawAs(c, "squirrel", COATS[i % COATS.length]!, pose, m, DRAWN);
  // Its drawing comes a moment after the room: no picture of nothing is kept.
  if (stamped && petArt("squirrel")) stamp(ctx, `squirrel ${i} ${m} ${poseKey(pose)}`, SQUIRREL_BOX, body);
  else body(ctx);
  ctx.restore();
}
