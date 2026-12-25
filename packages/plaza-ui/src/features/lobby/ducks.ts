import { drawAs, pointAlong, poseKey, putFoot, restPose } from "./critter-art";
import { stamp, stamping, steps } from "./critter-stamps";
import { angleDiff, dampTo, follower, followTo, type Follower } from "./ease";
import type { Coat } from "./figure-pets-coats";
import type { Mount } from "./figure-pets-kit";
import { clawOf } from "./figure-pets-shapes";
import { softOval } from "./light-cast";
import { hashSeed, rand } from "./pets";
import { breath, gaze, window01 } from "./pets-rig";
import { clamp, clamp01, easeInOutSine, lerp, smoothstep } from "./procedural";

/**
 * The garden's duck family: a drake leads, his hen follows, two ducklings hurry behind. They go round
 * the pond on one long closed path, stop to dabble, climb out over the rim, shake themselves dry,
 * waddle along the bank, preen, and slip back in.
 *
 * Everything they do by themselves is a function of the clock (`duckInto`), so every browser sees the
 * same family at the same spot: the path is measured once into a table by its length, a timetable
 * says how far along it the leader is, and the rest follow at a distance behind him. What people do
 * is laid on top in the browser (critters.ts): someone close makes them hurry, food draws them over.
 *
 * They are the companions' duck (critter-art.ts) in coats of their own, at any heading. Swimming it glides and leaves a wake along the way it really came;
 * walking, each foot is planted while the body rolls over it and the head waits for the body, then
 * catches up.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FLOOR = 0.6;
const SEED = hashSeed("plaza-ducks");

export const DUCKS = 4;
/** How far each swims behind the leader along the path, and how big it is. */
const GAP = [0, 19, 33, 43] as const;
const SIZE = [1, 0.95, 0.56, 0.54] as const;

/** The pond's water (room-art-world.ts): inside this ellipse they swim, on its rim and beyond they walk. */
const WATER = { cx: 760, cy: 490, rx: 160, ry: 80 };
/** The way round: clear of the lily pads, out over the near rim and back in. */
const WAY: readonly (readonly [number, number])[] = [
  [690, 443],
  [735, 428],
  [788, 433],
  [824, 466],
  [868, 477],
  [886, 503],
  [860, 535],
  [822, 553],
  [797, 577],
  [768, 594],
  [734, 598],
  [703, 591],
  [680, 570],
  [654, 542],
  [632, 515],
  [626, 485],
  [648, 457],
];

const SAMPLES = 256;
type Way = { x: Float64Array; y: Float64Array; land: Float64Array; length: number };
let way: Way | null = null;
/** The path as a table of evenly spaced points (a closed Catmull-Rom curve through `WAY`), made once. */
function wayOf(): Way {
  if (way) return way;
  const n = WAY.length;
  const fine: { x: number; y: number; d: number }[] = [];
  let d = 0;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [WAY[(i + n - 1) % n]!, WAY[i]!, WAY[(i + 1) % n]!, WAY[(i + 2) % n]!];
    for (let j = 0; j < 24; j++) {
      const t = j / 24;
      const on = (a: number, b: number, c: number, e: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t);
      const x = on(p0[0], p1[0], p2[0], p3[0]);
      const y = on(p0[1], p1[1], p2[1], p3[1]);
      const last = fine[fine.length - 1];
      if (last) d += Math.hypot(x - last.x, y - last.y);
      fine.push({ x, y, d });
    }
  }
  const first = fine[0]!;
  const end = fine[fine.length - 1]!;
  const length = d + Math.hypot(first.x - end.x, first.y - end.y);
  fine.push({ x: first.x, y: first.y, d: length });
  const made: Way = {
    x: new Float64Array(SAMPLES),
    y: new Float64Array(SAMPLES),
    land: new Float64Array(SAMPLES),
    length,
  };
  let j = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const at = (i / SAMPLES) * length;
    while (fine[j + 1]!.d < at) j++;
    const a = fine[j]!;
    const b = fine[j + 1]!;
    const k = (at - a.d) / Math.max(1e-9, b.d - a.d);
    made.x[i] = lerp(a.x, b.x, k);
    made.y[i] = lerp(a.y, b.y, k);
    made.land[i] = onLand(made.x[i]!, made.y[i]!);
  }
  way = made;
  return made;
}

/** 0 in the water, 1 on the bank, eased over the rim. */
export const onLand = (x: number, y: number): number =>
  smoothstep((((x - WATER.cx) / WATER.rx) ** 2 + ((y - WATER.cy) / WATER.ry) ** 2 - 0.92) / 0.2);

const spot = { x: 0, y: 0, heading: 0, land: 0 };
/** The point `s` units along the path. */
function placeAt(s: number, out: typeof spot = spot) {
  const w = wayOf();
  const at = (((s % w.length) + w.length) % w.length) * (SAMPLES / w.length);
  const i = Math.floor(at) % SAMPLES;
  const j = (i + 1) % SAMPLES;
  const h = (i + SAMPLES - 1) % SAMPLES;
  const l = (j + 1) % SAMPLES;
  const k = at - Math.floor(at);
  out.x = lerp(w.x[i]!, w.x[j]!, k);
  out.y = lerp(w.y[i]!, w.y[j]!, k);
  // The slope, blended between samples so the heading turns smoothly too.
  const ax = w.x[j]! - w.x[h]!;
  const ay = w.y[j]! - w.y[h]!;
  const bx = w.x[l]! - w.x[i]!;
  const by = w.y[l]! - w.y[i]!;
  out.heading = Math.atan2(lerp(ay, by, k), lerp(ax, bx, k));
  out.land = lerp(w.land[i]!, w.land[j]!, k);
  return out;
}

// ---------------------------------------------------------------------------------------------
// The timetable

/** The stops of one lap: where on the way (index into `WAY`) and for how long, ms. */
const STOPS = [
  { at: 2, ms: 7_500 },
  { at: 5, ms: 7_000 },
  { at: 10, ms: 9_500 },
  { at: 15, ms: 6_000 },
] as const;
/** Paddling pace, units per second, and how long getting going (and stopping) takes. */
const PACE = 15;
const RAMP_S = 1.5;

type Part = { from: number; to: number; s0: number; stop: number };
type Lap = { parts: Part[]; ms: number };
let lap: Lap | null = null;
function lapOf(): Lap {
  if (lap) return lap;
  const w = wayOf();
  const dist = (index: number) => {
    // Where on the measured path that waypoint is.
    const [x, y] = WAY[index]!;
    let best = 0;
    let near = Infinity;
    for (let i = 0; i < SAMPLES; i++) {
      const d = Math.hypot(w.x[i]! - x, w.y[i]! - y);
      if (d < near) {
        near = d;
        best = (i / SAMPLES) * w.length;
      }
    }
    return best;
  };
  const parts: Part[] = [];
  let t = 0;
  let s = 0;
  // A lap runs on into the next: only the stops have a ramp, half of each lost against full pace.
  const go = (to: number, ramps: number) => {
    const ms = ((to - s) / PACE + (ramps * RAMP_S) / 2) * 1000;
    parts.push({ from: t, to: t + ms, s0: s, stop: -1 });
    t += ms;
    s = to;
  };
  STOPS.forEach((stop, i) => {
    go(dist(stop.at), i === 0 ? 1 : 2);
    parts.push({ from: t, to: t + stop.ms, s0: s, stop: i });
    t += stop.ms;
  });
  go(w.length, 1);
  lap = { parts, ms: t };
  return lap;
}

/** Distance covered `t` s into a move of `duration` s: ramps up, holds its pace, ramps down (or not). */
function travelled(t: number, up: boolean, down: boolean, duration: number): number {
  const v = PACE;
  let d = v * t;
  // Velocity eased by a smoothstep over the ramp: what is lost against full pace is its integral.
  const lost = (x: number) => {
    const k = clamp01(x);
    return v * RAMP_S * (k - (k * k * k - (k * k * k * k) / 2));
  };
  if (up) d -= lost(t / RAMP_S);
  if (down) d -= v * RAMP_S * 0.5 - lost((duration - t) / RAMP_S);
  return d;
}

/** Where the leader is in the timetable: distance, speed (0..1 of its pace), and the stop it is at. */
const run = { s: 0, pace: 0, stop: -1, into: 0, ms: 0, lap: 0 };
function leaderAt(now: number) {
  const { parts, ms } = lapOf();
  const n = Math.floor(now / ms);
  const t = now - n * ms;
  let i = 0;
  while (i < parts.length - 1 && t >= parts[i]!.to) i++;
  const p = parts[i]!;
  run.lap = n;
  run.stop = p.stop;
  run.into = t - p.from;
  run.ms = p.to - p.from;
  if (p.stop >= 0) {
    run.s = p.s0;
    run.pace = 0;
  } else {
    const up = i > 0;
    const down = i < parts.length - 1;
    const sec = run.into / 1000;
    const whole = run.ms / 1000;
    run.s = p.s0 + travelled(sec, up, down, whole);
    run.pace = (up ? smoothstep(sec / RAMP_S) : 1) * (down ? smoothstep((whole - sec) / RAMP_S) : 1);
  }
  run.s += n * wayOf().length;
  return run;
}

// ---------------------------------------------------------------------------------------------
// One duck at an instant

export type DuckPose = {
  x: number;
  y: number;
  heading: number;
  /** Units along the path (feet and wake are planted from it). */
  s: number;
  pace: number;
  land: number;
  /** Tail up, head under, 0..1. */
  upend: number;
  /** Head turned back into the feathers, 0..1, and tucked there asleep. */
  preen: number;
  doze: number;
  shake: number;
  /** Bill dipped at food, 0..1. */
  peck: number;
  /** Stretched up and wary, 0..1. */
  alert: number;
  /** Head turned, radians from the body's heading. */
  look: number;
  t: number;
};
export const createDuckPose = (): DuckPose => ({
  x: 0,
  y: 0,
  heading: 0,
  s: 0,
  pace: 0,
  land: 0,
  upend: 0,
  preen: 0,
  doze: 0,
  shake: 0,
  peck: 0,
  alert: 0,
  look: 0,
  t: 0,
});

/** Duck `i` at `now` (ms on the clock), as it is when nobody bothers it. `now` 0 is the still picture. */
export function duckInto(i: number, now: number, out: DuckPose): DuckPose {
  const still = now <= 0;
  const r = leaderAt(still ? 14_000 : now);
  const small = i >= 2;
  // The file is loose: gaps stretch and close, ducklings weave.
  const gap = GAP[i]! * (1 + (still || i === 0 ? 0 : 0.1 * Math.sin(now / 5_300 + i * 2)));
  out.s = r.s - gap;
  placeAt(out.s);
  const weave = i === 0 ? 0 : Math.sin(out.s / (small ? 17 : 29) + i * 2.1) * (small ? 3 : 2);
  out.x = spot.x - Math.sin(spot.heading) * weave;
  out.y = spot.y + Math.cos(spot.heading) * weave;
  out.heading = spot.heading + (i === 0 ? 0 : Math.cos(out.s / (small ? 17 : 29) + i * 2.1) * (small ? 0.17 : 0.07));
  out.land = spot.land;
  out.pace = r.pace;
  out.upend = 0;
  out.preen = 0;
  out.doze = 0;
  out.shake = 0;
  out.peck = 0;
  out.alert = 0;
  out.t = still ? 0 : now + i * 777;
  out.look = still ? 0 : gaze(now + i * 1_300, SEED + i, 1_700, 260) * 0.7;
  if (still || r.stop < 0) return out;

  // At a stop each does something of its own, a moment after the leader.
  const into = r.into - 350 - i * 420;
  const left = r.ms - r.into - 300;
  const amount = (from: number, to: number, ramp: number) => window01(into, from, Math.min(to, into + left), ramp);
  const pick = rand(SEED + i * 31, r.lap * 8 + r.stop, 3);
  if (out.land > 0.5) {
    out.shake = amount(0, 1_350, 260);
    if (pick < 0.6) out.preen = amount(1_500, 7_600, 420);
    else out.doze = amount(1_500, 9_000, 600);
  } else if (pick < 0.62) {
    // Up-ends once or twice.
    out.upend = Math.max(amount(100, 2_700, 520), pick < 0.3 ? amount(3_400, 5_700, 520) : 0);
  } else if (pick < 0.85) out.preen = amount(200, 5_000, 420);
  else out.doze = amount(200, 6_000, 600);
  out.look *= 1 - Math.max(out.preen, out.doze, out.upend);
  return out;
}

// ---------------------------------------------------------------------------------------------
// People and food (this browser)

export type Duck = {
  pose: DuckPose;
  spook: number;
  ahead: number;
  off: Follower;
  turn: number;
  look: number;
  pushX: number;
  pushY: number;
};
export const createDuck = (): Duck => ({
  pose: createDuckPose(),
  spook: 0,
  ahead: 0,
  off: follower(),
  turn: 0,
  look: 0,
  pushX: 0,
  pushY: 0,
});

/** Someone this close puts a duck on the alert; it hurries on. */
const SPOOK_R = 78;
/** A hurried duck gets this far ahead of the timetable at most, ms, then dawdles until it is back on it. */
const AHEAD_MAX = 6_000;

/**
 * Moves duck `i` one frame. `person` is the way to the nearest person ({ d: Infinity } for nobody) and
 * `food` where a pellet floats, or null.
 */
export function stepDuck(
  duck: Duck,
  i: number,
  now: number,
  dtMs: number,
  person: { d: number; dx: number; dy: number },
  food: { x: number; y: number } | null,
  still: boolean,
): void {
  const p = duck.pose;
  if (still) {
    duckInto(i, 0, p);
    duck.spook = 0;
    duck.ahead = 0;
    duck.turn = 0;
    duck.look = 0;
    duck.off = follower();
    return;
  }
  const scared = person.d < SPOOK_R;
  duck.spook = clamp01(duck.spook + (scared ? dtMs / 500 : -dtMs / 2_500));
  const wary = smoothstep(duck.spook);
  // Hurrying runs its clock ahead; calm again, the clock runs a little slow until it is right.
  if (scared) duck.ahead = Math.min(AHEAD_MAX, duck.ahead + dtMs * 1.1 * wary);
  else if (duck.ahead > 0) duck.ahead = Math.max(0, duck.ahead - dtMs * 0.35 * smoothstep(duck.ahead / 500 + 0.1));
  duckInto(i, now + duck.ahead, p);
  const calm = 1 - wary;
  p.upend *= calm;
  p.preen *= calm;
  p.doze *= calm;
  p.alert = wary;

  // Pellets in the water: paddle over and dabble at them, then back to the file.
  const hungry = food !== null && p.land < 0.2;
  const tx = hungry ? food.x + Math.cos(i * 2.2) * 13 - p.x : 0;
  const ty = hungry ? food.y + Math.sin(i * 2.2) * 8 - p.y : 0;
  const off = duck.off;
  if (hungry || off.x !== 0 || off.y !== 0) {
    followTo(off, tx, ty, 0.7, dtMs, 46);
    const speed = Math.hypot(off.vx, off.vy);
    if (!hungry && Math.hypot(off.x, off.y) < 0.05 && speed < 0.2) duck.off = follower();
    const vx = Math.cos(p.heading) * p.pace * PACE + off.vx;
    const vy = Math.sin(p.heading) * p.pace * PACE + off.vy;
    const there = hungry ? clamp01(1 - (Math.hypot(tx - off.x, ty - off.y) - 3) / 10) : 0;
    const to =
      there > 0.4 && food
        ? Math.atan2(food.y - p.y - off.y, food.x - p.x - off.x)
        : Math.hypot(vx, vy) > 2
          ? Math.atan2(vy, vx)
          : p.heading;
    duck.turn = dampTo(duck.turn, duck.turn + angleDiff(p.heading + duck.turn, to), 5, dtMs);
    p.x += off.x;
    p.y += off.y;
    p.pace = Math.min(1.6, Math.hypot(vx, vy) / PACE);
    p.peck = there;
    p.upend *= 1 - there;
    p.preen *= 1 - there;
    p.doze *= 1 - there;
  } else if (duck.turn !== 0) {
    duck.turn = dampTo(angleDiff(0, duck.turn), 0, 5, dtMs);
    if (Math.abs(duck.turn) < 0.002) duck.turn = 0;
  }
  p.heading += duck.turn;

  // Wary, it keeps an eye on whoever it is.
  const eyeOn = scared ? clamp(angleDiff(p.heading, Math.atan2(-person.dy, -person.dx)), -1.9, 1.9) : 0;
  duck.look = dampTo(duck.look, eyeOn, 7, dtMs);
  p.look = lerp(p.look, duck.look, wary);
}

// ---------------------------------------------------------------------------------------------
// Drawing

/** A mallard, his brown hen, and two of this spring's. */
const COATS: readonly Coat[] = [
  { body: "#b5aa9a", belly: "#e4ddd0", dark: "#2f8a5b", accent: "#f2b72e", stars: false },
  { body: "#a9825a", belly: "#d3b48c", dark: "#6d4d32", accent: "#e2903a", stars: false },
  { body: "#fbd84a", belly: "#fff0a8", dark: "#e0ad1c", accent: "#f58b2a", stars: false },
  { body: "#f3cf5c", belly: "#fff0a8", dark: "#b98d33", accent: "#ea9440", stars: false },
];
/** The size of each of them against the companion's drawing. */
const DRAWN = [0.88, 0.84, 0.52, 0.5] as const;
const LEG = "#e8892e";
/** How deep it sits in the water, own units. */
const DRAUGHT = 2.5;
const pose = restPose();
const DUCK_BOX = { x: -13, y: -17, w: 26, h: 20 } as const;

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
  if (rx <= 0.05 || ry <= 0.05) return;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
};

/** Ground one waddling stride covers, and how long a foot stays down. */
const STRIDE = 10;
const DOWN = 0.6;

/** The wake: two lines spreading behind a duck along the way it came. Drawn under all of them. */
export function drawWake(ctx: Ctx, p: DuckPose, i: number) {
  const strength = clamp01(p.pace) * (1 - p.land);
  if (strength < 0.05) return;
  const size = SIZE[i]!;
  const [ox, oy] = [p.x, p.y];
  placeAt(p.s);
  const sx = ox - spot.x;
  const sy = oy - spot.y;
  ctx.strokeStyle = "#dceefa";
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = 0.6 * strength;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      placeAt(p.s - (2 + j * 4.5) * size);
      if (spot.land > 0.4) break;
      const w = (2.2 + j * 1.9 + Math.sin(p.t / 260 - j * 1.1) * 0.35 * j * 0.5) * size * side;
      const fade = 1 - j * 0.1;
      const x = spot.x + sx * fade - Math.sin(spot.heading) * w;
      const y = spot.y + sy * fade + Math.cos(spot.heading) * w * FLOOR + 0.6;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** One duck. */
export function drawDuck(ctx: Ctx, p: DuckPose, i: number) {
  const k = DRAWN[i]!;
  const { land } = p;
  const t = p.t;
  const stamped = stamping(ctx);
  // As a picture: its turns in 24, a step in ten, the rest by eye.
  const r = (v: number, n: number) => (stamped ? steps(v, n) : v);
  const swim = 1 - land;
  const walk = r(land * Math.min(1, p.pace * 1.6), 4);
  const cycle = walk > 0 ? r(p.s / (STRIDE * (0.6 + 0.4 * SIZE[i]!)), 10) : 0;
  const paddle = swim * Math.min(1, p.pace);
  const heading = r(p.heading, 12 / Math.PI);
  const m = pointAlong(pose, heading, r(p.look, 5));
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  pose.seed = i * 13;
  pose.walk = walk;
  pose.run = r(p.alert, 2) * walk;
  pose.phase = (cycle - Math.floor(cycle)) * TAU;
  pose.groom = r(p.preen, 4);
  pose.nap = r(p.doze, 4);
  pose.shake = r(p.shake, 3);
  pose.stretch = pose.shake * 0.55;
  pose.sniff = r(p.peck, 4);
  pose.look = r(p.alert * 0.7 + (t > 0 ? Math.sin(t / 2_100 + i) * 0.15 : 0), 5);
  pose.breath = r(breath(t, p.doze > 0.5 ? "sleep" : "awake"), 1);
  pose.shut = Math.max(t > 0 && (t + i * 700) % 3_700 < 130 ? 1 : 0, pose.nap, pose.shake * 0.9, pose.groom * 0.6);
  // The tail wags after a dip or a shake, and now and then for no reason.
  pose.ear = r(Math.max(p.shake, p.upend, window01(t % 6_100, 200, 1_000, 200) * 0.8) * 1.6, 2);
  pose.drag = r(p.pace * 0.5, 2);
  // Its own clock only turns while something on it moves by the clock.
  const busy = pose.ear > 0 || pose.groom > 0 || pose.shake > 0 || pose.sniff > 0;
  pose.t = !stamped ? t : t > 0 && busy ? 1_000 + (Math.floor(t / 45) % 14) * 45 : t > 0 ? 1_000 : 0;
  // On an unhurried waddle the wings stay shut (they would open on the run).
  pose.scratch = -walk * (1 - r(p.alert, 2));
  // Feet: each planted while the body passes over, then swung on to the next print.
  for (const side of [0, 1]) {
    const q = cycle - side * 0.5;
    const f = q - Math.floor(q);
    const swing = clamp01((f - DOWN) / (1 - DOWN));
    const at = (swing <= 0 ? DOWN / 2 - f : lerp(-DOWN / 2, DOWN / 2, easeInOutSine(swing))) * STRIDE * k * walk;
    const apart = (side === 0 ? -1.7 : 1.7) * k;
    putFoot(
      pose,
      side,
      m,
      k,
      cos * at - sin * apart,
      (sin * at + cos * apart) * FLOOR,
      Math.sin(swing * Math.PI) * 1.7 * walk * k,
    );
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  if (land > 0.15) softOval(ctx, 0, 0.4, 6 * k * (0.55 + 0.45 * Math.abs(cos)), 2.4 * k, 0.24 * land);
  const bob = t > 0 ? (Math.sin(t / 620 + i) * 0.45 + Math.sin(p.s * 0.8) * 0.3 * paddle) * swim : 0;
  const deep = swim * DRAUGHT * k;
  ctx.save();
  if (swim > 0.4) {
    // Below the water line nothing shows; that line bellies toward us as its breast does.
    // Upended, only the end that is up counts: its head is under, ahead of it.
    const near = p.upend > 0.55 ? 3.4 * k : 26;
    const left = m > 0 ? -26 : -near;
    const right = m > 0 ? near : 26;
    ctx.beginPath();
    ctx.moveTo(left, -40);
    ctx.lineTo(right, -40);
    ctx.lineTo(right, 0);
    ctx.lineTo(7 * k, 0);
    ctx.quadraticCurveTo(0, 2.6 * k, -7 * k, 0);
    ctx.lineTo(left, 0);
    ctx.closePath();
    ctx.clip();
  }
  const shiver = p.shake > 0 ? Math.sin(t / 21) * p.shake : 0;
  ctx.translate(0, deep + bob * k);
  if (p.upend > 0.02) {
    // Over on its head: the tail points at the sky and the feet kick to keep it there.
    const over = smoothstep(p.upend);
    if (over > 0.6) kicks(ctx, t, m, k);
    const side = Math.min(1, Math.abs(cos) * 1.7);
    ctx.translate(0, lerp(6, 1.2, side) * over * k - 4.6 * k);
    ctx.rotate(m * 1.5 * over * side);
    ctx.translate(0, 4.6 * k);
  }
  if (shiver !== 0) ctx.transform(1, 0, shiver * 0.16, 1, 0, 0);
  const ring = i === 0 && p.upend < 0.5 && pose.nap < 0.5 && pose.groom < 0.6;
  const body = (c: Ctx) => {
    const at = drawAs(c, "duck", COATS[i]!, pose, m, k);
    if (at && ring) collar(c, at, m, k);
  };
  if (stamped) stamp(ctx, `duck ${i} ${m} ${ring} ${poseKey(pose)}`, DUCK_BOX, body);
  else body(ctx);
  ctx.restore();

  if (swim > 0.05) {
    // The water closes round it, a light line where it does; still, or diving, rings run out.
    ctx.globalAlpha = swim * 0.55;
    ctx.strokeStyle = "#cfe6f4";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-6.4 * k, 0.1);
    ctx.quadraticCurveTo(0, 2.9 * k, 6.4 * k, 0.1);
    ctx.stroke();
    const rings = swim * Math.max(p.upend, 1 - p.pace * 1.6);
    if (rings > 0.05) {
      const ring = t > 0 ? ((t + i * 400) / 1_300) % 1 : 0.2;
      ctx.globalAlpha = rings * (1 - ring) * (0.45 + 0.4 * p.upend);
      ctx.beginPath();
      ctx.ellipse(0, 0.7, (6.6 + ring * 5) * k, (2.5 + ring * 2.2) * k, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Drops flung off in a shake.
  if (p.shake > 0.1) {
    ctx.fillStyle = "#e6f4fc";
    for (let n = 0; n < 9; n++) {
      const f = (t / 420 + n * 0.37) % 1;
      const a = n * 2.4 + Math.floor(t / 420 + n * 0.37);
      const d = (4 + f * 10) * k;
      ctx.globalAlpha = p.shake * (1 - f);
      oval(
        ctx,
        Math.cos(a) * d,
        (-6 - Math.abs(Math.sin(a)) * d * 0.7) * k + f * f * 10,
        0.5,
        0.75 - f * 0.25,
        "#e6f4fc",
      );
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** The white ring where a drake's green head meets his chestnut breast. */
function collar(ctx: Ctx, at: Mount, m: 1 | -1, k: number) {
  const r = at.hr * 0.66;
  ctx.save();
  ctx.scale(m * k, k);
  ctx.translate(at.hx * 0.86, at.hy + at.hr * 0.98);
  ctx.rotate(-0.34 * pose.f);
  ctx.strokeStyle = "#f7f4ec";
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  if (pose.e < -0.4) ctx.ellipse(0, 0.2, r, r * 0.3, 0, Math.PI, TAU);
  else ctx.ellipse(0, -0.5, r, r * 0.42, 0, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.restore();
}

/** Two webbed feet paddling in the air behind an upended duck. */
function kicks(ctx: Ctx, t: number, m: number, k: number) {
  for (const side of [-1, 1]) {
    const kick = Math.sin(t / 95 + side * 1.6);
    const x = m * (-1.2 + side * 1.5) * k;
    const y = -5.4 * k;
    ctx.strokeStyle = LEG;
    ctx.lineWidth = 1.1 * k;
    ctx.beginPath();
    ctx.moveTo(x, y + 3 * k);
    ctx.lineTo(x - m * (0.8 + kick * 0.5) * k, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(x - m * (0.8 + kick * 0.5) * k, y);
    ctx.rotate(-m * (1.9 + kick * 0.4));
    clawOf(ctx, LEG, 0, 0, 1.7 * k, 1, 0, true);
    ctx.restore();
  }
}
