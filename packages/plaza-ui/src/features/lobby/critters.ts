import type { LobbyRoomDef } from "@plaza/contracts";
import { hashSeed, rand } from "./pets";
import { feedLocalTank } from "./aquarium-feeds";
import { birdGoal, createBirdPose, drawBird, flight, type BirdPose } from "./birds";
import { celOval, celShade, celShadow } from "./cel";
import { createDuck, drawDuck, drawWake, DUCKS, stepDuck, type Duck } from "./ducks";
import { dampTo } from "./ease";
import { drawKoi } from "./fish";
import { window01 } from "./pets-rig";
import { easeInOutSine } from "./procedural";
import { createSquirrel, drawSquirrel, SQUIRRELS, stepSquirrel, type Squirrel } from "./squirrels";
import { critterShelter, currentWeather } from "./weather";

/**
 * Ambient critters for the garden: birds, butterflies, bees, squirrels, pond fish, frogs and
 * ducks (the cafe's fish tank is an aquarium now: aquarium.ts and fish.ts). They are decoration:
 * nobody syncs them and nothing
 * collides with them.
 *
 * Like the resident pets (pets.ts), the resting behaviour is a pure function of the clock, so
 * every browser shows roughly the same garden without any traffic: a koi's place at `t` is a
 * closed loop evaluated at `t`, a squirrel's run starts at a time drawn from a PRNG seeded with
 * (squirrel, segment), a bird's perch for the next 25 s is drawn the same way. Only the reactions
 * are local: spooked birds, hiding squirrels, frogs that hop into the pond, ducks that hurry
 * away, and everything that swarms to food. Each reaction is a 0..1 value that eases over about
 * 0.4 s and recovers over seconds, or a short timed move from where the critter is now, so a
 * person walking past never makes anything teleport.
 *
 * The ducks (ducks.ts), birds (birds.ts) and squirrels (squirrels.ts) have files of their own; fish,
 * frogs, butterflies and bees are here.
 *
 * `stepCritters` moves everything and stores the result; the draw functions only paint what was
 * stored (and prime the state with a zero-length step if nobody stepped this frame). Every
 * position is a lobby unit; one drawn pixel is one unit. With reduced motion the critters are
 * drawn at their rest spots (the clock frozen at 0, no reactions, no flapping).
 */

type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number };

export type CritterFrame = {
  room: LobbyRoomDef;
  /** Date.now() in ms. */
  now: number;
  dtMs: number;
  /** Everyone drawn this frame, the local player included. */
  people: readonly { x: number; y: number }[];
  reducedMotion: boolean;
  /** The room rectangle on screen: what is well outside it is not drawn. Absent, all of it is. */
  view?: { x0: number; y0: number; x1: number; y1: number };
};

const SEED = hashSeed("plaza-critters");
const TAU = Math.PI * 2;
/** A tab that slept for minutes must not make every reaction jump to its end. */
const MAX_DT = 250;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
/** A number in [0, 1) for critter `i`, time slot `k` and a salt. */
const rnd = (i: number, k: number, salt: number) => rand(SEED + i * 7919, k, salt);

// ---------------------------------------------------------------------------------------------
// People

const near = { dx: 0, dy: -1 };
/**
 * Distance from (x, y) to the closest person, leaving the unit vector from that person towards the
 * point in `near` (straight up when nobody is around). Reused scratch so the hot loops never allocate.
 */
function nearestPerson(people: CritterFrame["people"], x: number, y: number): number {
  let best = Infinity;
  let bx = 0;
  let by = 0;
  for (let i = 0; i < people.length; i++) {
    const p = people[i]!;
    const dx = x - p.x;
    const dy = y - p.y;
    const d = dx * dx + dy * dy;
    if (d < best) {
      best = d;
      bx = dx;
      by = dy;
    }
  }
  if (best === Infinity || best < 1e-6) {
    near.dx = 0;
    near.dy = -1;
    return best === Infinity ? Infinity : 0;
  }
  const d = Math.sqrt(best);
  near.dx = bx / d;
  near.dy = by / d;
  return d;
}

/** Eases `v` towards 1 while `active`, back to 0 otherwise: `up` ms to rise, `down` ms to recover. */
const ease = (v: number, active: boolean, dt: number, up: number, down: number) =>
  clamp(v + (active ? dt / up : -dt / down), 0, 1);

// ---------------------------------------------------------------------------------------------
// Garden geometry (room-art-world.ts draws the pond, beds and trees; these numbers mirror it)

const POND = { cx: 760, cy: 490, minX: 616, maxX: 904, minY: 426, maxY: 554 };
/** Lily pads are 22x14 with their top-left at these points. */
const PADS: readonly Pt[] = [
  { x: 660, y: 470 },
  { x: 840, y: 440 },
  { x: 760, y: 500 },
];
/** A pad's keep-out ellipse: wide enough to cover its corners. */
const PAD_RX = 18;
const PAD_RY = 12;

const BIRD_COUNT = 6;
const BIRD_SPOOK_R = 70;
const FEED_BIRDS_MS = 20_000;
const FEED_POND_MS = 8000;
const FROG_SPOOK_R = 60;
const FLOWERS: readonly Pt[] = [
  { x: 440, y: 806 },
  { x: 500, y: 810 },
  { x: 570, y: 804 },
  { x: 660, y: 806 },
  { x: 730, y: 812 },
  { x: 800, y: 806 },
  { x: 900, y: 806 },
  { x: 960, y: 810 },
  { x: 1020, y: 806 },
];

// ---------------------------------------------------------------------------------------------
// Closed paths for fish

/** x = cx + ax sin(wt + p), y = cy + ay sin(fy wt + q): fy 2 swims a figure eight, 1 an ellipse. */
type Loop = { cx: number; cy: number; ax: number; ay: number; w: number; p: number; q: number; fy: number };

const FISH_LOOPS: readonly Loop[] = Array.from({ length: 5 }, (_, i) => ({
  cx: 760 + (rnd(i, 0, 1) - 0.5) * 30,
  cy: 490 + (rnd(i, 0, 2) - 0.5) * 16,
  ax: 80 + rnd(i, 0, 3) * 45,
  ay: 28 + rnd(i, 0, 4) * 22,
  // Alternate directions so the school does not swim in lockstep.
  w: (i % 2 === 0 ? 1 : -1) * (TAU / (26_000 + rnd(i, 0, 5) * 18_000)),
  p: rnd(i, 0, 6) * TAU,
  q: rnd(i, 0, 7) * TAU,
  fy: 2,
}));

const out: Pt = { x: 0, y: 0 };

function loopAt(l: Loop, t: number, to: Pt) {
  to.x = l.cx + l.ax * Math.sin(l.w * t + l.p);
  to.y = l.cy + l.ay * Math.sin(l.fy * l.w * t + l.q);
}

/** How much of a fish at (x, y) shows: it slips under the lily pads and out again. */
export function clearOfPads(x: number, y: number): number {
  let shown = 1;
  for (let i = 0; i < PADS.length; i++) {
    const ux = (x - PADS[i]!.x - 11) / PAD_RX;
    const uy = (y - PADS[i]!.y - 7) / PAD_RY;
    shown = Math.min(shown, smooth((Math.sqrt(ux * ux + uy * uy) - 0.45) / 0.5));
  }
  return shown;
}

/** Pushes a point out of every lily pad, so nothing on the water sits on a leaf. */
function avoidPads(p: Pt) {
  for (let i = 0; i < PADS.length; i++) {
    const cx = PADS[i]!.x + 11;
    const cy = PADS[i]!.y + 7;
    const ux = (p.x - cx) / PAD_RX;
    const uy = (p.y - cy) / PAD_RY;
    const d = ux * ux + uy * uy;
    if (d >= 1) continue;
    if (d < 1e-6) {
      p.y = cy - PAD_RY;
      continue;
    }
    const s = 1 / Math.sqrt(d);
    p.x = cx + (p.x - cx) * s;
    p.y = cy + (p.y - cy) * s;
  }
}

const clampPond = (p: Pt, inset = 0) => {
  p.x = clamp(p.x, POND.minX + inset, POND.maxX - inset);
  p.y = clamp(p.y, POND.minY + inset, POND.maxY - inset);
};

// ---------------------------------------------------------------------------------------------
// State

type Swimmer = { x: number; y: number; hx: number; hy: number };
type Ripple = { x: number; y: number; born: number };
const RIPPLE_MS = 1300;
const RIPPLES = 12;

/** On its own day (birds.ts), or: startled off, out of sight, coming back. */
const BIRD_DAY = 0;
const BIRD_FLEE = 1;
const BIRD_AWAY = 2;
const BIRD_BACK = 3;
type Bird = {
  mode: number;
  pose: BirdPose;
  /** At the feeder rather than on its perch. */
  fed: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t0: number;
  dur: number;
  returnAt: number;
  spook: number;
};

const FROG_PAD = 0;
const FROG_LEAP = 1;
const FROG_UNDER = 2;
const FROG_BACK = 3;
/** A frog's hop: a crouch, the arc through the air, the landing. */
const CROUCH_MS = 170;
const LEAP_MS = 400;
const LAND_MS = 240;
type Frog = {
  mode: number;
  t0: number;
  until: number;
  sx: number;
  sy: number;
  x: number;
  y: number;
  /** Off the pad (or water), units. */
  z: number;
  /** Pressed down (1) or drawn out long (-1). */
  squash: number;
  /** Legs trailing, 0..1, and the slope it flies along, radians. */
  stretch: number;
  tilt: number;
  /** Which way it looks, -1..1. */
  face: number;
  /** Throat blown up, 0..1. */
  throat: number;
};

type Flyer = { x: number; y: number; vx: number; vy: number; rest: number };

type Garden = {
  stamp: number;
  still: boolean;
  fish: Swimmer[];
  ducks: Duck[];
  frogs: Frog[];
  squirrels: Squirrel[];
  birds: Bird[];
  butterflies: Flyer[];
  bees: Flyer[];
  ripples: Ripple[];
  ripHead: number;
  nextRipple: number;
  pondFeedAt: number;
  pellets: Pt[];
  feederUntil: number;
  /** How far the flyers have taken cover from the rain, 0..1. */
  sheltered: number;
};

const NEVER = -1e15;
let garden: Garden | null = null;

const swimmers = (n: number): Swimmer[] => Array.from({ length: n }, () => ({ x: 0, y: 0, hx: 1, hy: 0 }));

function newGarden(): Garden {
  return {
    stamp: NEVER,
    still: false,
    fish: swimmers(FISH_LOOPS.length),
    ducks: Array.from({ length: DUCKS }, createDuck),
    frogs: [0, 1].map(() => ({
      mode: FROG_PAD,
      t0: NEVER,
      until: 0,
      sx: 0,
      sy: 0,
      x: 0,
      y: 0,
      z: 0,
      squash: 0,
      stretch: 0,
      tilt: 0,
      face: 0,
      throat: 0,
    })),
    squirrels: SQUIRRELS.map(createSquirrel),
    birds: Array.from({ length: BIRD_COUNT }, () => ({
      mode: BIRD_DAY,
      pose: createBirdPose(),
      fed: false,
      fromX: 0,
      fromY: 0,
      toX: 0,
      toY: 0,
      t0: 0,
      dur: 1,
      returnAt: 0,
      spook: 0,
    })),
    butterflies: Array.from({ length: 4 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, rest: 0 })),
    bees: Array.from({ length: 5 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, rest: 0 })),
    ripples: Array.from({ length: RIPPLES }, () => ({ x: 0, y: 0, born: NEVER })),
    ripHead: 0,
    nextRipple: 0,
    pondFeedAt: NEVER,
    pellets: [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
    feederUntil: NEVER,
    sheltered: critterShelter(currentWeather()) ? 1 : 0,
  };
}

/** For tests: drops all state. */
export function resetCritters(): void {
  garden = null;
}

function addRipple(g: Garden, x: number, y: number, now: number) {
  const r = g.ripples[g.ripHead]!;
  g.ripHead = (g.ripHead + 1) % RIPPLES;
  r.x = x;
  r.y = y;
  r.born = now;
}

// ---------------------------------------------------------------------------------------------
// Feeding

/** Pellets drop at `at` in the pond; fish swarm to them for ~8 s with ripples. */
export function feedPond(at: { x: number; y: number }, now: number): void {
  const g = (garden ??= newGarden());
  g.pondFeedAt = now;
  g.nextRipple = now + 650;
  const offsets: readonly [number, number][] = [
    [-6, 0],
    [5, 3],
    [0, -5],
  ];
  for (let i = 0; i < 3; i++) {
    const p = g.pellets[i]!;
    // Keep every pellet in open water so the fish never have to swim over the rim.
    p.x = clamp(at.x + offsets[i]![0], POND.minX + 10, POND.maxX - 10);
    p.y = clamp(at.y + offsets[i]![1], POND.minY + 10, POND.maxY - 10);
    addRipple(g, p.x, p.y, now + i * 120);
  }
}

/** Flakes on the cafe tank's water (drawn by aquarium.ts; this browser only). */
export function feedTank(now: number): void {
  feedLocalTank("cafe", "fishtank", now);
}

/** Seed on the bird feeder: birds fly in and perch/peck around it for ~20 s. */
export function feedBirds(now: number): void {
  (garden ??= newGarden()).feederUntil = now + FEED_BIRDS_MS;
}

// ---------------------------------------------------------------------------------------------
// Garden step

function stepBird(g: Garden, b: Bird, i: number, frame: CritterFrame, dt: number) {
  const { now, people } = frame;
  const p = b.pose;
  if (frame.reducedMotion) {
    b.mode = BIRD_DAY;
    b.spook = 0;
    b.fed = false;
    birdGoal(i, 0, false, p);
    return;
  }
  const seed = now < g.feederUntil && i < 4;
  if (g.stamp === NEVER) b.fed = seed;
  if (b.mode === BIRD_DAY) {
    if (seed !== b.fed && p.fly === 0 && b.spook < 0.05) {
      // Seed on the feeder (or the last of it gone): off to where it wants to be now.
      b.fed = seed;
      b.fromX = p.x;
      b.fromY = p.y;
      b.t0 = now;
      b.mode = BIRD_BACK;
      b.dur = 1_500 + i * 260;
    } else {
      birdGoal(i, now, b.fed, p);
      const d = p.fly > 0 ? Infinity : nearestPerson(people, p.x, p.y);
      b.spook = ease(b.spook, d < BIRD_SPOOK_R, dt, 400, 4000);
      p.alert = smooth(b.spook * 1.6);
      if (b.spook >= 1) {
        // Take off away from whoever scared it, up and out; come back after a while.
        b.mode = BIRD_FLEE;
        b.fromX = p.x;
        b.fromY = p.y;
        b.toX = p.x + near.dx * 240;
        b.toY = p.y + near.dy * 80 - 170;
        b.t0 = now;
        b.dur = 1100;
        b.returnAt = now + 6000 + rnd(i, Math.floor(now / 1000), 12) * 5000;
        b.spook = 0;
      }
      return;
    }
  }
  if (b.mode === BIRD_AWAY) {
    p.shown = 0;
    p.x = b.toX;
    p.y = b.toY;
    if (now < b.returnAt) return;
    // Not while someone still stands there.
    birdGoal(i, now, seed, goalPose);
    if (nearestPerson(people, goalPose.x, goalPose.y) < BIRD_SPOOK_R + 20) {
      b.returnAt = now + 1_500;
      return;
    }
    b.fed = seed;
    b.fromX = b.toX;
    b.fromY = b.toY;
    b.t0 = now;
    b.dur = 1_900;
    b.mode = BIRD_BACK;
  }
  const k = clamp((now - b.t0) / b.dur, 0, 1);
  const turned = p.face;
  const wasX = p.x;
  const from = p.shown;
  if (b.mode === BIRD_FLEE) {
    flight(p, b.fromX, b.fromY, b.toX, b.toY, k, 18, now, i);
    // Startled: no gliding, and it grows faint as it clears the trees.
    p.shown = 1 - smooth((k - 0.72) / 0.28);
    if (k >= 1) b.mode = BIRD_AWAY;
  } else {
    birdGoal(i, now, b.fed, goalPose);
    flight(p, b.fromX, b.fromY, goalPose.x, goalPose.y, k, 26, now, i);
    p.shown = Math.min(1, Math.max(from, k * 5));
    if (k >= 1) {
      b.mode = BIRD_DAY;
      birdGoal(i, now, b.fed, p);
    }
  }
  // Round to the way it flies by turning, not flipping.
  const want = p.x - wasX > 0.02 ? 1 : p.x - wasX < -0.02 ? -1 : turned;
  if (k < 1) p.face = clamp(turned + clamp(want - turned, -dt / 110, dt / 110), -1, 1);
}
const goalPose = createBirdPose();

/** Moves a swimmer to `path` mixed with `target` by `w`, then points it along its motion. */
function placeSwimmer(s: Swimmer, path: Pt, ahead: Pt, target: Pt | null, w: number) {
  let x = path.x;
  let y = path.y;
  let hx = ahead.x - path.x;
  let hy = ahead.y - path.y;
  if (target && w > 0) {
    x = lerp(x, target.x, w);
    y = lerp(y, target.y, w);
    const dx = target.x - s.x;
    const dy = target.y - s.y;
    // Face the food while closing in; near it the nibbling wiggle keeps the old heading.
    if (w > 0.2 && dx * dx + dy * dy > 2.25) {
      hx = dx;
      hy = dy;
    } else if (w > 0.2) {
      hx = s.hx;
      hy = s.hy;
    }
  }
  s.x = x;
  s.y = y;
  const len = Math.hypot(hx, hy) || 1;
  s.hx = hx / len;
  s.hy = hy / len;
}

const pathA: Pt = { x: 0, y: 0 };
const pathB: Pt = { x: 0, y: 0 };
const tgt: Pt = { x: 0, y: 0 };

function stepGarden(g: Garden, frame: CritterFrame, dt: number) {
  const { now, people } = frame;
  const still = frame.reducedMotion;
  const t = still ? 0 : now;
  g.still = still;
  const first = g.stamp === NEVER;
  const cover = critterShelter(currentWeather());
  g.sheltered = first || still ? (cover ? 1 : 0) : ease(g.sheltered, cover, dt, 1_400, 2_600);

  // Pond fish: closed loops, drawn to the pellets while the food lasts.
  const feedAge = now - g.pondFeedAt;
  const feeding = !still && feedAge >= 0 && feedAge <= FEED_POND_MS;
  const swarm = feeding ? Math.min(smooth(feedAge / 700), smooth((FEED_POND_MS - feedAge) / 1500)) : 0;
  for (let i = 0; i < g.fish.length; i++) {
    loopAt(FISH_LOOPS[i]!, t, pathA);
    loopAt(FISH_LOOPS[i]!, t + 120, pathB);
    let target: Pt | null = null;
    if (swarm > 0) {
      const pellet = g.pellets[i % g.pellets.length]!;
      tgt.x = pellet.x + 5 * Math.cos(now / 210 + i * 1.7);
      tgt.y = pellet.y + 3 * Math.sin(now / 170 + i * 2.3);
      target = tgt;
    }
    const s = g.fish[i]!;
    placeSwimmer(s, pathA, pathB, target, swarm);
    out.x = s.x;
    out.y = s.y;
    clampPond(out, 0);
    s.x = out.x;
    s.y = out.y;
  }
  if (feeding && now >= g.nextRipple) {
    const p = g.pellets[Math.floor(now / 650) % g.pellets.length]!;
    addRipple(g, p.x + (rnd(0, Math.floor(now / 650), 15) - 0.5) * 8, p.y, now);
    g.nextRipple = now + 650;
  }

  // Ducks: the family's round (ducks.ts), hurried by people, drawn over by food.
  for (let i = 0; i < g.ducks.length; i++) {
    const d = g.ducks[i]!;
    toPerson.d = still ? Infinity : nearestPerson(people, d.pose.x, d.pose.y);
    toPerson.dx = near.dx;
    toPerson.dy = near.dy;
    const food = swarm > 0.1 && feedAge < FEED_POND_MS - 900 ? g.pellets[i % g.pellets.length]! : null;
    stepDuck(d, i, now, dt, toPerson, food, still);
    if (d.pose.land < 0.1 && (d.off.x !== 0 || d.off.y !== 0)) {
      out.x = d.pose.x;
      out.y = d.pose.y;
      avoidPads(out);
      // Nudged round a leaf, not thrown to its other side.
      d.pushX = dampTo(d.pushX, out.x - d.pose.x, 9, dt);
      d.pushY = dampTo(d.pushY, out.y - d.pose.y, 9, dt);
      d.pose.x += d.pushX;
      d.pose.y += d.pushY;
    } else {
      d.pushX = 0;
      d.pushY = 0;
    }
  }

  for (let i = 0; i < g.frogs.length; i++) stepFrog(g, g.frogs[i]!, i, now, people, still);
  for (let i = 0; i < g.squirrels.length; i++) {
    const s = g.squirrels[i]!;
    stepSquirrel(s, i, t, dt, still ? Infinity : nearestPerson(people, s.x, s.y), still);
  }
  for (let i = 0; i < g.birds.length; i++) stepBird(g, g.birds[i]!, i, frame, dt);
  for (let i = 0; i < g.butterflies.length; i++) stepButterfly(g.butterflies[i]!, i, t, still);
  for (let i = 0; i < g.bees.length; i++) stepBee(g.bees[i]!, i, t, still);
  g.stamp = now;
}
const toPerson = { d: Infinity, dx: 0, dy: -1 };

/** Frogs: sit on a pad until someone comes close, hop in, stay under ~10 s, hop back. */
function stepFrog(g: Garden, f: Frog, i: number, now: number, people: CritterFrame["people"], still: boolean) {
  const pad = PADS[i]!;
  const px = pad.x + 11;
  const py = pad.y + 6;
  const rest = i === 0 ? 0.7 : -0.7;
  if (still) f.mode = FROG_PAD;
  const d = nearestPerson(people, px, py);
  if (f.mode === FROG_PAD) {
    f.x = px;
    f.y = py;
    f.z = 0;
    f.stretch = 0;
    f.tilt = 0;
    // The last of the landing, then slow breaths; now and then a croak swells the throat.
    const landed = now - f.t0;
    f.squash =
      still || landed > LAND_MS
        ? still
          ? 0
          : Math.sin(now / 760 + i) * 0.08
        : Math.sin((landed / LAND_MS) * Math.PI) * 0.7;
    f.face = rest;
    const croak = (now + i * 1_700) % 5_600;
    f.throat = still ? 0 : window01(croak, 300, 2_100, 260) * (0.55 + 0.45 * Math.sin(croak / 95));
    if (!still && d < FROG_SPOOK_R) {
      f.mode = FROG_LEAP;
      f.t0 = now;
      // Hop away from whoever came close, into open water beside the pad.
      f.sx = clamp(px + near.dx * 22, POND.minX + 6, POND.maxX - 6);
      f.sy = clamp(py + near.dy * 16, POND.minY + 6, POND.maxY - 6);
    }
    return;
  }
  const age = now - f.t0;
  if (f.mode === FROG_UNDER) {
    f.x = f.sx;
    f.y = f.sy;
    // Only surface once the coast is clear of the pad.
    if (now >= f.until && d >= FROG_SPOOK_R + 20) {
      f.mode = FROG_BACK;
      f.t0 = now;
      addRipple(g, f.sx, f.sy, now);
    }
    return;
  }
  const out0 = f.mode === FROG_LEAP;
  const p = clamp((age - CROUCH_MS) / LEAP_MS, 0, 1);
  const [ax, ay, bx, by] = out0 ? [px, py, f.sx, f.sy] : [f.sx, f.sy, px, py];
  // It sinks down, then goes up on a ballistic arc: even ground speed, height a parabola.
  const crouch = window01(age, 0, CROUCH_MS + 60, 90);
  f.x = lerp(ax, bx, p);
  f.y = lerp(ay, by, p);
  f.z = 4 * p * (1 - p) * 13 - (out0 ? smooth((p - 0.9) / 0.1) * 3 : (1 - smooth(p / 0.12)) * 3);
  f.throat = 0;
  f.squash = crouch * 0.9 - Math.sin(p * Math.PI) * 0.7;
  f.stretch = smooth(p / 0.12) * smooth((1 - p) / 0.3);
  const dir = bx >= ax ? 1 : -1;
  f.face = lerp(out0 ? rest : dir, dir, smooth(age / CROUCH_MS));
  f.tilt = p > 0 && p < 1 ? Math.atan2(52 * (2 * p - 1), Math.max(10, Math.abs(bx - ax))) * f.stretch : 0;
  if (p < 1) return;
  if (out0) {
    addRipple(g, f.sx, f.sy, now);
    addRipple(g, f.sx, f.sy, now + 160);
    addRipple(g, f.sx, f.sy, now + 360);
    f.mode = FROG_UNDER;
    f.until = now + 8000 + rnd(i, Math.floor(now / 1000), 9) * 4000;
  } else {
    addRipple(g, px, py + 4, now);
    f.mode = FROG_PAD;
    f.t0 = now;
    f.squash = 0;
  }
}

/** One hop between flowers takes this long for a butterfly; it sits for the rest of its slot. */
const FLIT_MS = 12_000;
const FLIT_FLY = 0.72;

/** Butterflies: a wandering flight from flower to flower, then a rest with the wings opening and closing. */
function stepButterfly(b: Flyer, i: number, t: number, still: boolean) {
  butterflyAt(i, t, b);
  if (still) {
    b.vx = 0;
    b.vy = 0;
    return;
  }
  const { x, y, rest } = b;
  butterflyAt(i, t + 40, b);
  b.vx = (b.x - x) * 25;
  b.vy = (b.y - y) * 25;
  b.x = x;
  b.y = y;
  b.rest = rest;
}
function butterflyAt(i: number, t: number, to: Flyer) {
  const at = t + i * 4_300;
  const k = Math.floor(at / FLIT_MS);
  const u = (at - k * FLIT_MS) / FLIT_MS / FLIT_FLY;
  const a = FLOWERS[Math.floor(rnd(i, k - 1, 21) * FLOWERS.length)]!;
  const c = FLOWERS[Math.floor(rnd(i, k, 21) * FLOWERS.length)]!;
  const e = smooth(u);
  const air = window01(u, 0, 1, 0.16);
  to.x = lerp(a.x, c.x, e) + air * (Math.sin(at / 1_350 + i * 2) * 26 + Math.sin(at / 610 + i) * 9);
  to.y =
    lerp(a.y, c.y, e) -
    9 -
    air * (26 + Math.sin(at / 890 + i * 1.3) * 13 + Math.sin(at / 430 + i) * 5) +
    // It never quite holds its height: each beat lifts it, then it drops.
    air * Math.sin(at / 82 + i) * 1.1;
  to.rest = 1 - air;
}

/** Bees: hover over one flower, then buzz to the next on a bow, as far as it is. */
function stepBee(b: Flyer, i: number, t: number, still: boolean) {
  beeAt(i, t, b);
  if (still) {
    b.vx = 0;
    b.vy = 0;
    return;
  }
  const { x, y, rest } = b;
  beeAt(i, t + 30, b);
  b.vx = (b.x - x) * 33;
  b.vy = (b.y - y) * 33;
  b.x = x;
  b.y = y;
  b.rest = rest;
}
function beeAt(i: number, t: number, to: Flyer) {
  const seg = 6_500 + i * 500;
  const k = Math.floor(t / seg);
  const a = FLOWERS[Math.floor(rnd(i, k - 1, 16) * FLOWERS.length)]!;
  const c = FLOWERS[Math.floor(rnd(i, k, 16) * FLOWERS.length)]!;
  const dist = Math.abs(c.x - a.x);
  const p = clamp((t - k * seg) / (500 + dist * 8), 0, 1);
  const e = easeInOutSine(p);
  const air = Math.sin(p * Math.PI);
  const jit = t === 0 ? 0 : 1;
  // Over a flower it drifts in a small figure of eight.
  to.x = lerp(a.x, c.x, e) + jit * (Math.sin(t / 430 + i * 2.1) * 4 + Math.sin(t / 130 + i) * 0.6);
  to.y =
    lerp(a.y, c.y, e) -
    7 -
    air * (10 + dist * 0.05) +
    jit * (Math.sin(t / 215 + i * 1.3) * 2.4 + Math.sin(t / 97 + i * 2) * 0.5 + air * Math.sin(t / 260 + i) * 5);
  to.rest = 1 - air;
}

/** Steps the critters of `frame.room` (spooking, feeding) and keeps per-room state. Cheap no-op for rooms without critters. */
export function stepCritters(frame: CritterFrame): void {
  const id = frame.room.id;
  const dt = clamp(frame.dtMs, 0, MAX_DT);
  if (id === "garden") stepGarden((garden ??= newGarden()), frame, dt);
}

/** Draw before anyone stepped this frame (or stepped another time): paint from a zero-length step. */
function primed(frame: CritterFrame): Garden | null {
  const id = frame.room.id;
  if (id === "garden") {
    const g = (garden ??= newGarden());
    if (g.stamp !== frame.now || g.still !== frame.reducedMotion) stepGarden(g, frame, 0);
    return g;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Drawing

/** A soft dot, for pellets and bubbles. */
const dot = (ctx: Ctx, x: number, y: number, r: number, colour: string) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, colour: string, rot = 0) => {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
};

/** A hard contact shadow under a critter on the ground. */
const shadow = (ctx: Ctx, x: number, y: number, rx: number) => celShadow(ctx, x, y, rx, rx * 0.32, 0.2);

const KOI: readonly (readonly [string, string])[] = [
  ["#f08a24", "#fff4e0"],
  ["#f4efe6", "#e0592a"],
  ["#f08a24", "#f4efe6"],
  ["#fff4e0", "#f08a24"],
  ["#e0592a", "#f4efe6"],
];

/**
 * The tail's swing for fish `i` at `now`, in radians: a sinuous beat, quicker for small tank fish.
 * Zero with reduced motion. Exported for tests.
 */
export const finBeat = (i: number, now: number, koi: boolean, still: boolean): number =>
  still ? 0 : Math.sin(now / (koi ? 210 : 150) + i * 1.3) * 0.45;

/**
 * A fish pointing along (hx, hy): a tapered body that bends with the beat, a patch, a fanned tail
 * and fins. Koi sit under the water, so they are drawn a little faded.
 */
function drawFish(ctx: Ctx, s: Swimmer, colours: readonly [string, string], phase: number, still: boolean) {
  const shown = clearOfPads(s.x, s.y);
  if (shown <= 0.02) return;
  // Seen from above: the procedural spine body of fish.ts, the wave running down it at the beat.
  drawKoi(ctx, s.x, s.y, Math.atan2(s.hy, s.hx), 9, phase, still, colours, 0.9 * shown);
}

const FROG = "#4caf50";
const FROG_DARK = celShade(FROG);

function drawFrog(ctx: Ctx, f: Frog) {
  const { x, stretch, face } = f;
  const side = face >= 0 ? 1 : -1;
  const w = 3.7 * (1 + f.squash * 0.16) + stretch * 0.9;
  const h = 2.5 * (1 - f.squash * 0.3);
  if (f.z < 11) shadow(ctx, x, f.y + 0.6, 4 * (1 - Math.max(0, f.z) * 0.05));
  ctx.save();
  ctx.translate(x, f.y - f.z);
  if (f.tilt !== 0) ctx.rotate(f.tilt * side);
  ctx.lineCap = "round";
  // Hind legs: folded at its sides, trailing in the air.
  ctx.strokeStyle = FROG_DARK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    const hx = -side * w * 0.55 * stretch + s * w * 0.72 * (1 - stretch);
    const hy = -h * 0.55;
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(
      lerp(hx + s * 2.4, hx - side * 3, stretch),
      lerp(hy - 1.6 + f.squash, hy + s * 0.7, stretch),
      lerp(s * (w + 0.9), hx - side * 7, stretch),
      lerp(0.3, hy + 1.2 + s * 1.1, stretch),
    );
    // Front legs: propped under the chin, reaching ahead as it comes down.
    ctx.moveTo(side * w * 0.3 + s * 1.1 * (1 - stretch), -h * 0.4);
    ctx.lineTo(lerp(s * 1.7 + face, side * (w + 1.6), stretch), lerp(0.4, -h * 0.2 + s * 0.6, stretch));
  }
  ctx.stroke();
  celOval(ctx, 0, -h * 0.72, w, h, FROG);
  oval(ctx, face * 0.5, -h * 0.28, w * 0.66, h * 0.36, "#b6e3a0");
  if (f.throat > 0.02) oval(ctx, face * 1.2, 0.1, 1 + f.throat * 1.4, 0.7 + f.throat * 1, "#e8f6c8");
  // Eyes ride up on the head and look where it does.
  const lift = -h * 1.45;
  const shut = (f.x * 13 + clock) % 4_300 < 140;
  for (const s of [-1, 1]) {
    const ex = s * 2 + face * 0.9;
    dot(ctx, ex, lift, 1.15, "#5cc060");
    if (!shut) dot(ctx, ex + face * 0.25, lift - 0.1, 0.55, "#1d1a1c");
  }
  ctx.restore();
}
/** The clock of the frame being drawn, ms; 0 with reduced motion. */
let clock = 0;

const WING_COLOURS = ["#f29a2e", "#e879a8", "#6fa8ff", "#f4e04d"];

/**
 * A butterfly's flutter on top of the path it follows: a looping bob and drift (dx, dy) and how
 * open its wings are (0 shut, 1 flat). Deterministic in (i, now); still with reduced motion.
 */
export function flutter(i: number, now: number, still: boolean, out: { dx: number; dy: number; open: number }) {
  if (still) {
    out.dx = 0;
    out.dy = 0;
    out.open = 1;
    return out;
  }
  // Bursts of beats with a short sail between: the body rises on the downstroke and sinks after.
  const beat = now / 74 + i * 1.1 + Math.sin(now / 900 + i) * 1.6;
  const sail = smooth(Math.sin(now / 520 + i * 2.7) * 2 - 0.9);
  out.dx = Math.sin(now / 260 + i * 1.7) * 1.8 + Math.sin(now / 97 + i) * 0.5;
  out.dy = Math.sin(now / 190 + i * 2.3) * 1.4 + Math.sin(beat - 0.9) * 0.9 * (1 - sail);
  out.open = lerp(0.575 + 0.425 * Math.cos(beat), 0.86, sail);
  return out;
}
const flut = { dx: 0, dy: 0, open: 1 };

function drawButterfly(ctx: Ctx, b: Flyer, i: number, anim: number, still: boolean) {
  const colour = WING_COLOURS[i % WING_COLOURS.length]!;
  flutter(i, anim, still, flut);
  const air = 1 - b.rest;
  // Settled, the wings fold up and spread again, slowly.
  const settled = still ? 1 : 0.55 + 0.4 * Math.sin(anim / 620 + i);
  const o = lerp(settled, flut.open, air);
  const tilt = still ? 0 : clamp(b.vx / 70, -1, 1) * 0.55 * (0.3 + 0.7 * air);
  ctx.save();
  ctx.translate(b.x + flut.dx * air, b.y + flut.dy * air);
  ctx.rotate(tilt);
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(0, 0);
    ctx.ellipse(s * 2 * o, -1.2 - (1 - o) * 0.8, 2.2 * o + 0.3, 2, s * 0.4, 0, TAU);
    ctx.ellipse(s * 1.4 * o, 1, 1.4 * o + 0.3, 1.2, -s * 0.3, 0, TAU);
  }
  ctx.fill();
  if (o > 0.4) {
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (const s of [-1, 1]) ctx.fillRect(s * 2.7 * o - 0.4, -1.9, 0.8, 0.8);
  }
  oval(ctx, 0, 0, 0.5, 1.9, "#3a2a20");
  ctx.strokeStyle = "#3a2a20";
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-0.2, -1.6);
  ctx.lineTo(-1, -3.2);
  ctx.moveTo(0.2, -1.6);
  ctx.lineTo(1, -3.2);
  ctx.stroke();
  ctx.restore();
}

function drawBee(ctx: Ctx, b: Flyer, i: number, anim: number, still: boolean) {
  const f = clamp(b.vx / 24, -1, 1);
  const dir = Math.abs(f) < 0.25 ? 0.25 * (f < 0 ? -1 : 1) : f;
  ctx.save();
  ctx.translate(b.x, b.y);
  // It leans into the way it goes, like a helicopter.
  ctx.rotate(f * 0.35);
  // Wings beat far faster than frames come: a blur that shimmers.
  ctx.fillStyle = "rgba(232,244,255,0.75)";
  ctx.beginPath();
  const blur = still ? 0 : Math.sin(anim / 17 + i) * 0.35;
  ctx.ellipse(-1.1, -2.2, 1.6, 1 + blur, -0.5, 0, TAU);
  ctx.ellipse(0.9, -2.3, 1.6, 1 - blur, 0.4, 0, TAU);
  ctx.fill();
  celOval(ctx, 0, 0, 2.3, 1.6, "#f2c230");
  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(-0.4 - dir * 0.5, -1.4, 0.8, 2.8);
  ctx.fillRect(-0.4 - dir * 1.7, -1, 0.6, 2);
  dot(ctx, dir * 2, 0, 0.75, "#2a2a2a");
  ctx.restore();
}

function drawRipples(ctx: Ctx, g: Garden, now: number) {
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "#d7eefa";
  for (let i = 0; i < g.ripples.length; i++) {
    const r = g.ripples[i]!;
    const age = now - r.born;
    if (age < 0 || age > RIPPLE_MS) continue;
    const p = age / RIPPLE_MS;
    ctx.globalAlpha = (1 - p) * 0.75;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 2 + p * 12, 1 + p * 6, 0, 0, TAU);
    ctx.stroke();
    if (p > 0.25) {
      ctx.globalAlpha = (1 - p) * 0.4;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, (p - 0.25) * 12, (p - 0.25) * 6, 0, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

const order = new Int8Array(DUCKS);
/** Room left round the view for what sticks out of an animal's spot (a wake, a splash). */
const VIEW_MARGIN = 34;
const seen = ({ view }: CritterFrame, x: number, y: number): boolean =>
  !view ||
  (x > view.x0 - VIEW_MARGIN && x < view.x1 + VIEW_MARGIN && y > view.y0 - VIEW_MARGIN && y < view.y1 + VIEW_MARGIN);

/** Ground and water critters (pond fish, ripples, pellets, frogs, ducks, squirrels, tank fish): drawn before people. */
export function drawCrittersBelow(ctx: Ctx, frame: CritterFrame): void {
  const s = primed(frame);
  if (!s) return;
  const { now } = frame;
  if (frame.room.id === "garden") {
    const g = s as Garden;
    const anim = g.still ? 0 : now;
    for (let i = 0; i < g.fish.length; i++)
      if (seen(frame, g.fish[i]!.x, g.fish[i]!.y))
        drawFish(ctx, g.fish[i]!, KOI[i % KOI.length]!, now / 210 + i * 1.3, g.still);
    const feedAge = now - g.pondFeedAt;
    if (!g.still && feedAge >= 0 && feedAge <= FEED_POND_MS) {
      // Pellets float, shrink as the koi nibble them, and are gone when the food runs out.
      const size = feedAge > FEED_POND_MS * 0.7 ? 0.6 : 1.1;
      for (let i = 0; i < g.pellets.length; i++) dot(ctx, g.pellets[i]!.x, g.pellets[i]!.y, size, "#d9b36a");
    }
    if (!g.still) drawRipples(ctx, g, now);
    clock = anim;
    for (let i = 0; i < g.ducks.length; i++) {
      const { pose } = g.ducks[i]!;
      if (seen(frame, pose.x, pose.y)) drawWake(ctx, pose, i);
    }
    // The ducklings bring up the rear: far ones first, by how low they are on screen.
    for (let i = 0; i < g.ducks.length; i++) order[i] = i;
    for (let i = 1; i < order.length; i++)
      for (let j = i; j > 0 && g.ducks[order[j]!]!.pose.y < g.ducks[order[j - 1]!]!.pose.y; j--) {
        const swap = order[j]!;
        order[j] = order[j - 1]!;
        order[j - 1] = swap;
      }
    for (const i of order) {
      const { pose } = g.ducks[i]!;
      if (seen(frame, pose.x, pose.y)) drawDuck(ctx, pose, i);
    }
    for (let i = 0; i < g.frogs.length; i++) {
      const f = g.frogs[i]!;
      if (f.mode !== FROG_UNDER && seen(frame, f.x, f.y)) drawFrog(ctx, f);
    }
    for (let i = 0; i < g.squirrels.length; i++) {
      const s = g.squirrels[i]!;
      if (seen(frame, s.x, s.y)) drawSquirrel(ctx, s, i, anim);
    }
    return;
  }
}

/**
 * Airborne critters (birds, butterflies, bees): drawn after people. In rain they shelter out of
 * sight (drawing only: their schedule keeps running, so they are back where expected after).
 */
export function drawCrittersAbove(ctx: Ctx, frame: CritterFrame): void {
  const s = primed(frame);
  if (!s || frame.room.id !== "garden") return;
  const g = s as Garden;
  if (g.sheltered >= 1) return;
  const anim = g.still ? 0 : frame.now;
  ctx.globalAlpha = 1 - g.sheltered;
  for (let i = 0; i < g.birds.length; i++) {
    const { pose } = g.birds[i]!;
    if (seen(frame, pose.x, pose.y)) drawBird(ctx, pose, i, anim, 1 - g.sheltered);
  }
  for (let i = 0; i < g.butterflies.length; i++)
    if (seen(frame, g.butterflies[i]!.x, g.butterflies[i]!.y)) drawButterfly(ctx, g.butterflies[i]!, i, anim, g.still);
  for (let i = 0; i < g.bees.length; i++)
    if (seen(frame, g.bees[i]!.x, g.bees[i]!.y)) drawBee(ctx, g.bees[i]!, i, anim, g.still);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------------------------
// Test probe

export type CritterProbe = { kind: string; id: number; x: number; y: number; state: string };

const BIRD_STATES = ["perched", "fleeing", "away", "flying"];
const FROG_STATES = ["pad", "leaping", "submerged", "returning"];

/** For tests: where every critter is right now and what it is doing. */
export function critterSnapshot(): CritterProbe[] {
  const rows: CritterProbe[] = [];
  const add = (kind: string, id: number, p: Pt, state = "ok") => rows.push({ kind, id, x: p.x, y: p.y, state });
  if (garden) {
    garden.fish.forEach((f, i) => add("fish", i, f));
    garden.ducks.forEach((d, i) => add("duck", i, d.pose, d.pose.land > 0.5 ? "ashore" : "afloat"));
    garden.frogs.forEach((f, i) => add("frog", i, f, FROG_STATES[f.mode]));
    garden.squirrels.forEach((s, i) => add("squirrel", i, s, s.hide > 0.92 ? "hidden" : "ok"));
    garden.birds.forEach((b, i) =>
      add("bird", i, b.pose, b.mode === BIRD_DAY && b.pose.fly > 0 ? "flying" : BIRD_STATES[b.mode]),
    );
    garden.butterflies.forEach((b, i) => add("butterfly", i, b));
    garden.bees.forEach((b, i) => add("bee", i, b));
  }
  return rows;
}
