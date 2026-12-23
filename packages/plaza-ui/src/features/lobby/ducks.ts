import { celShade } from "./cel";
import { angleDiff, dampTo, follower, followTo, type Follower } from "./ease";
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
 * A duck is a small skeleton drawn at any heading, like the pets: breast, back, tail, neck and head
 * are points with a height. Swimming it glides and leaves a wake along the way it really came;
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

type Plumage = {
  body: string;
  dark: string;
  breast: string;
  breastDark: string;
  wing: string;
  head: string;
  headDark: string;
  bill: string;
  ring: string | null;
};
const plumage = (
  body: string,
  breast: string,
  wing: string,
  head: string,
  bill: string,
  ring: string | null,
): Plumage => ({
  body,
  dark: celShade(body),
  breast,
  breastDark: celShade(breast),
  wing,
  head,
  headDark: celShade(head),
  bill,
  ring,
});
const COATS: readonly Plumage[] = [
  plumage("#b8ab98", "#7a5038", "#8f8172", "#2e7d4f", "#f0b63a", "#f4f1ea"),
  plumage("#ad865a", "#98714a", "#86613d", "#a07a50", "#e2903a", null),
  plumage("#f4d35a", "#f7dd7a", "#e0b63f", "#f4d35a", "#ea9440", null),
  plumage("#f1cd50", "#f7dd7a", "#d9ad3a", "#f1cd50", "#ea9440", null),
];
const EYE = "#1d1a1c";
const SIDES = [-1, 1] as const;
const LEG = "#e8892e";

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
  for (const side of SIDES) {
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
  const c = COATS[i]!;
  const k = SIZE[i]!;
  const { t, land } = p;
  const swim = 1 - land;
  const cos = Math.cos(p.heading);
  const sin = Math.sin(p.heading);
  const cycle = p.s / (STRIDE * (0.6 + 0.4 * k));
  const walk = land * Math.min(1, p.pace * 1.6);
  const step = Math.sin(cycle * TAU);
  // Waddling, the body rolls over the standing foot; shaking, it rolls fast and dies away.
  const shiver = p.shake > 0 ? Math.sin(t / 21) * p.shake : 0;
  const roll = step * 0.75 * walk + shiver * 0.9;
  const bob = t > 0 ? Math.sin(t / 620) * 0.45 * swim + Math.sin(p.s * 0.8) * 0.25 * swim * Math.min(1, p.pace) : 0;
  const air = breath(t, "awake") * 0.12;
  const pitch = -p.upend * 1.2 + (p.shake + p.alert * 0.5) * 0.14 - p.peck * 0.1;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const z = lerp(2.3, 5.1, land) + bob + p.upend * 2.4 + Math.abs(step) * walk * 0.5;
  const half = 3.6;
  const r = 3.1 + air;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(k, k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const mx = -sin * roll;
  const my = cos * roll * FLOOR;
  // Rear and breast, on screen.
  const rx = mx - cos * half * cp;
  const ry = my - sin * half * cp * FLOOR - z + half * sp;
  const bx = mx + cos * half * cp;
  const by = my + sin * half * cp * FLOOR - z - half * sp;

  if (land > 0.15) {
    oval(ctx, 0, 0.4, 6 * (0.55 + 0.45 * Math.abs(cos)), 2.6, "rgba(24,20,52,0.2)");
    webs(ctx, p, cycle, walk, land, k);
  }
  const waterline = swim * (p.upend > 0.3 ? 1 : 0.65);
  const behind = sin < -0.35 && p.preen < 0.5 && p.doze < 0.5;
  if (behind) neckAndHead(ctx, p, c, bx, by, walk, cycle, shiver);

  // Kicking feet show when it stands on its head.
  if (p.upend > 0.4) {
    ctx.strokeStyle = LEG;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const side of SIDES) {
      const kick = Math.sin(t / 95 + side) * 1.2;
      const fx = mx - cos * 1.2 - sin * side * 1.5;
      ctx.moveTo(fx, ry + 3.6);
      ctx.lineTo(fx + cos * (2.4 + kick * 0.5), ry + 2.6 - kick);
    }
    ctx.stroke();
  }
  // The tail: a perky wedge that wags after a shake or a dip.
  const wag = Math.sin(t / 70) * Math.max(p.shake, p.upend * 0.5, window01(t % 6_100, 200, 1_000, 200) * 0.8);
  const tx = rx - cos * 5.6 * cp - sin * wag * 1.5;
  const ty = ry - sin * 5.6 * cp * FLOOR + 5.6 * sp + cos * wag * 0.9 - 2.3 * cp;
  ctx.fillStyle = c.wing;
  ctx.beginPath();
  // Its root spans the rump, across the line it points along.
  const nx = ((ty - ry) / 6) * 2.5;
  const ny = ((rx - tx) / 6) * 2.5;
  ctx.moveTo(rx + nx, ry + ny);
  ctx.quadraticCurveTo((rx + tx) / 2 + nx * 0.7, (ry + ty) / 2 + ny * 0.7, tx, ty);
  ctx.quadraticCurveTo((rx + tx) / 2 - nx * 0.7, (ry + ty) / 2 - ny * 0.7, rx - nx, ry - ny);
  ctx.fill();
  // The hull: shade side, then lit side.
  ctx.lineWidth = r * 2;
  ctx.strokeStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.lineWidth = r * 1.68;
  ctx.strokeStyle = c.body;
  ctx.beginPath();
  ctx.moveTo(rx - 0.2, ry - 0.5);
  ctx.lineTo(bx - 0.2, by - 0.5);
  ctx.stroke();
  if (p.upend < 0.75) {
    if (k > 0.7) oval(ctx, bx, by, r, r, c.breastDark);
    oval(ctx, bx - 0.2, by - 0.45, r * 0.9, r * 0.84, c.breast);
  }
  // Folded wings on the sides you can see; they open for a shake.
  const open = p.shake * 0.8 + p.alert * 0.12;
  const tilt = Math.atan2(sin * cp * FLOOR - sp, cos * cp);
  const spread = 3.7 * (0.5 + 0.5 * Math.abs(cos)) + open;
  ctx.fillStyle = c.wing;
  ctx.beginPath();
  for (const side of SIDES) {
    if (cos * side < -0.45) continue;
    const wx = (rx + bx) / 2 - cos * 0.7 - sin * side * (1.7 + open * 2.2);
    const wy = (ry + by) / 2 + cos * side * (1 + open) - 0.7 - open * 2.4;
    const turn = tilt - 0.1 * Math.sign(cos || 1);
    ctx.moveTo(wx + spread * Math.cos(turn), wy + spread * Math.sin(turn));
    ctx.ellipse(wx, wy, spread, 1.85 + 0.6 * Math.abs(sin), turn, 0, TAU);
  }
  ctx.fill();
  // Where the water closes over it.
  if (waterline > 0.05) {
    const dip = p.upend;
    ctx.globalAlpha = waterline;
    oval(ctx, lerp(0, bx, dip * 0.9), lerp(1.7, by + 2.6, dip), 6.2 - dip * 2, 1.35 + dip * 0.9, "#4590c4");
  }
  // Under way it leaves a wake; still, or diving, rings run out from it.
  const rings = waterline * Math.max(p.upend, 1 - p.pace * 1.6);
  if (rings > 0.05) {
    const dip = p.upend;
    ctx.strokeStyle = "#dceefa";
    ctx.lineWidth = 0.6;
    const ring = t > 0 ? (t / 1_100) % 1 : 0.2;
    ctx.globalAlpha = rings * (1 - ring) * (0.45 + 0.4 * dip);
    ctx.beginPath();
    ctx.ellipse(bx * dip * 0.8, 1.2, 5.4 + ring * 4.5, 2 + ring * 2, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (!behind) neckAndHead(ctx, p, c, bx, by, walk, cycle, shiver);
  // Drops flung off in a shake.
  if (p.shake > 0.1) {
    ctx.fillStyle = "#e6f4fc";
    for (let n = 0; n < 8; n++) {
      const f = (t / 420 + n * 0.37) % 1;
      const a = n * 2.4 + Math.floor(t / 420 + n * 0.37);
      const d = 4 + f * 9;
      ctx.globalAlpha = p.shake * (1 - f);
      ctx.fillRect(Math.cos(a) * d, -5 - Math.abs(Math.sin(a)) * d * 0.7 + f * f * 10, 0.9, 0.9);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Both feet: each planted while the body passes over, then swung on to the next print. */
function webs(ctx: Ctx, p: DuckPose, cycle: number, walk: number, land: number, k: number) {
  const cos = Math.cos(p.heading);
  const sin = Math.sin(p.heading);
  ctx.strokeStyle = LEG;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = land;
  ctx.beginPath();
  for (const side of SIDES) {
    const q = cycle - (side < 0 ? 0 : 0.5);
    const f = q - Math.floor(q);
    const swing = clamp01((f - DOWN) / (1 - DOWN));
    const at = (swing <= 0 ? DOWN / 2 - f : lerp(-DOWN / 2, DOWN / 2, easeInOutSine(swing))) * STRIDE * (0.6 + 0.4 * k);
    const reach = (at * walk) / k;
    const x = cos * reach - sin * side * 1.7;
    const y = sin * reach + cos * side * 1.7 * FLOOR - Math.sin(swing * Math.PI) * 1.6 * walk;
    ctx.moveTo(-sin * side * 1.3, -2.6);
    ctx.lineTo(x, y);
    // The web, flat on the ground ahead of the heel.
    ctx.lineTo(x + cos * 2.2 - sin * 0.8, y + sin * 0.9 + cos * 0.35);
    ctx.lineTo(x + cos * 2.2 + sin * 0.8, y + sin * 0.9 - cos * 0.35);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function neckAndHead(
  ctx: Ctx,
  p: DuckPose,
  c: Plumage,
  bx: number,
  by: number,
  walk: number,
  cycle: number,
  shiver: number,
) {
  const { t } = p;
  const cos = Math.cos(p.heading);
  const sin = Math.sin(p.heading);
  // Walking, the head waits in place for the body, then darts ahead: twice a stride.
  const f = (cycle * 2) % 1;
  const lag = (f < 0.68 ? lerp(1, -1, f / 0.68) : lerp(-1, 1, easeInOutSine((f - 0.68) / 0.32))) * 1.3 * walk;
  const dip = p.peck * (0.55 + 0.45 * Math.sin(t / 130));
  const back = Math.max(p.preen, p.doze);
  const nibble = p.preen * Math.sin(t / 62);
  const forward = 2 + lag + p.peck * 1.6 + (t > 0 ? Math.sin(p.s * 0.8) * 0.4 * (1 - walk) * Math.min(1, p.pace) : 0);
  const up = 4.7 + p.alert * 1.7 - dip * 5.2 - p.shake * 0.8 - p.upend * 7;
  let yaw = p.heading + p.look + shiver * 0.5;
  // Preening, it reaches back over one side, a new spot every second or so.
  const side = cos >= 0 ? 1 : -1;
  const work = p.preen * Math.sin(t / 900) * 1.2;
  const hx0 = bx + cos * forward;
  const hy0 = by + sin * forward * FLOOR - up;
  const hx1 = bx - cos * (4.2 + work + nibble * 0.3) - sin * side * 1.9;
  const hy1 = by - sin * (4.2 + work) * FLOOR + cos * side * 1.2 - 2.4 + nibble * 0.35;
  const hx = lerp(hx0, hx1, back);
  const hy = lerp(hy0, hy1, back) - Math.sin(back * Math.PI) * 2.4;
  yaw += angleDiff(yaw, p.heading + side * 2.5) * back;
  const fx = Math.cos(yaw);
  const fy = Math.sin(yaw);
  const sunk = clamp01(p.upend * 1.7 - 0.45);
  if (sunk >= 1) return;
  ctx.globalAlpha = 1 - sunk;
  ctx.strokeStyle = c.ring ? c.head : c.breast;
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  ctx.moveTo(bx, by - 1);
  ctx.quadraticCurveTo(bx + cos * 1.9 * (1 - back * 0.4), lerp(by, hy, 0.62), hx, hy);
  ctx.stroke();
  if (c.ring) oval(ctx, lerp(bx + cos * 0.9, hx, 0.3), lerp(by - 1, hy, 0.34), 1.6, 0.7, c.ring);
  const bill = () => {
    const nose = lerp(2.5, 2.9, Math.abs(fx));
    const drop = 0.5 + dip * 1.1 + p.preen * 0.9;
    oval(
      ctx,
      hx + fx * nose,
      hy + fy * nose * FLOOR + drop,
      1 + 0.75 * Math.abs(fx),
      0.75,
      c.bill,
      fx * (0.12 + dip * 0.7),
    );
  };
  if (fy < -0.2) bill();
  if (c.ring) oval(ctx, hx, hy, 2.4, 2.3, c.headDark);
  oval(ctx, hx - 0.1, hy - 0.2, 2.25, 2.1, c.head);
  if (fy >= -0.2) bill();
  const shut = p.doze > 0.5 || (t > 0 && t % 3_700 < 130);
  ctx.fillStyle = EYE;
  ctx.beginPath();
  for (const s of SIDES) {
    const ey = fy + fx * s * 1.4;
    if (ey < -0.35) continue;
    const ex = hx + fx - fy * s * 1.4;
    ctx.moveTo(ex + 0.5, hy + ey * 0.42 - 0.5);
    ctx.ellipse(ex, hy + ey * 0.42 - 0.5, 0.5, shut ? 0.14 : 0.55, 0, 0, TAU);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}
