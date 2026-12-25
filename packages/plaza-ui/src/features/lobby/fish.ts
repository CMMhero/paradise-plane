import { STOCK_COUNTS, type AquariumSpecies, type AquariumStock } from "@plaza/contracts";
import { CEL_OVERLAY } from "./cel";
import { hashSeed, rand } from "./pets";
import { lerp } from "./procedural";

/**
 * Procedural fish for the lobby's aquariums (aquarium.ts draws the tank around them).
 *
 * Each tank holds a small `School`: neon tetras that school like boids, a pair of angelfish, a
 * betta, corydoras and a shrimp on the gravel, and a snail on the glass. Every fish is a steering
 * agent: it seeks a wander goal drawn from seeded smooth noise, keeps clear of the walls, the
 * decor and the others, schools with its own kind, comes to the glass when someone stands at it,
 * and rushes food. Its body is a spine of six points with a travelling wave whose beat follows
 * its speed; fins flutter, it pitches up and down, foreshortens as it turns round, and its eye
 * follows what it is after.
 *
 * Determinism: the simulation runs in fixed steps of `STEP_MS` on step indices taken from the
 * clock (`floor(now / STEP_MS)`), and every input (the goals, the feed times, the spawn spots of
 * the flakes) is a function of the step index and the tank's seed. A browser that opens the tank
 * late warms up from a few seconds back (further when food is in the water), and because the
 * steering pulls every fish towards a clock-driven goal, it lands where the other screens show
 * the fish. Nothing is sent. People near the glass are the one local input, and everyone sees
 * the same people.
 *
 * Cheap: at most sixteen fish and twenty-four flakes a tank, all state preallocated, no
 * allocation per step or per frame. With reduced motion the school is drawn at its rest pose and
 * never stepped.
 */

type Ctx = CanvasRenderingContext2D;

/** One fixed simulation step, in ms. */
export const STEP_MS = 1000 / 30;
const DT = STEP_MS / 1000;
/** The step a time (ms) falls in. The epsilon keeps a time made as `n * STEP_MS` in step `n`. */
export const stepOf = (ms: number): number => Math.floor(ms / STEP_MS + 1e-6);
const TAU = Math.PI * 2;
/** A fresh school (or one left alone for a while) simulates this many steps first. */
const WARM_STEPS = 180;
/** Food in the water stretches the warm-up back to its feed, up to this many steps (60 s). */
const MAX_WARM_STEPS = 1800;
/** More than this many steps behind (2 s): start over from a warm-up instead of catching up. */
const MAX_CATCH_UP = 60;
const MAX_FISH = 16;
export const MAX_FOOD = 24;
/** Flakes per feed. */
export const FLAKES = 10;
/** Flakes float this long before they sink. */
const FLOAT_S = 1.2;
/** Food nobody ate dissolves after this long on the gravel. */
const SETTLED_LIFE_S = 150;
/** How fast fullness fades: a fish fed twice is satisfied for a few minutes. */
const FULL_DECAY_S = 600;
/** Fish stop chasing food once the school is this full. */
const SATED = 0.85;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

export type SwimMode = "swim" | "bottom" | "crawl";

type SpeciesDef = {
  /** Body length at scale 1, in tank units (one lobby unit). */
  len: number;
  /** Half height of the body at the six spine points, as a share of the length. */
  profile: readonly number[];
  cruise: number;
  max: number;
  force: number;
  /** Where in the water column it swims, as shares of the swimmable height (0 = surface). */
  band: readonly [number, number];
  mode: SwimMode;
  /** Tail beats per second when cruising. */
  beat: number;
  school: boolean;
  /** How readily it comes to the glass (0..1). */
  bold: number;
  /** Hovers now and then (angelfish, betta): the wander noise slows it nearly to a stop. */
  hover: boolean;
};

export const SPECIES: Record<AquariumSpecies, SpeciesDef> = {
  tetra: {
    len: 5,
    profile: [0.07, 0.15, 0.16, 0.12, 0.07, 0.035],
    cruise: 15,
    max: 30,
    force: 70,
    band: [0.2, 0.75],
    mode: "swim",
    beat: 3.2,
    school: true,
    bold: 0.7,
    hover: false,
  },
  angelfish: {
    len: 9,
    profile: [0.12, 0.3, 0.36, 0.28, 0.14, 0.05],
    cruise: 7,
    max: 16,
    force: 26,
    band: [0.15, 0.6],
    mode: "swim",
    beat: 1.4,
    school: false,
    bold: 0.9,
    hover: true,
  },
  betta: {
    len: 7.5,
    profile: [0.08, 0.15, 0.15, 0.12, 0.08, 0.05],
    cruise: 5,
    max: 13,
    force: 20,
    band: [0.05, 0.4],
    mode: "swim",
    beat: 1.6,
    school: false,
    bold: 1,
    hover: true,
  },
  corydoras: {
    len: 5.5,
    profile: [0.13, 0.2, 0.2, 0.15, 0.09, 0.05],
    cruise: 6,
    max: 20,
    force: 50,
    band: [1, 1],
    mode: "bottom",
    beat: 2.4,
    school: false,
    bold: 0.3,
    hover: true,
  },
  shrimp: {
    len: 3.6,
    profile: [0.1, 0.13, 0.13, 0.11, 0.08, 0.06],
    cruise: 2.5,
    max: 9,
    force: 30,
    band: [1, 1],
    mode: "bottom",
    beat: 5,
    school: false,
    bold: 0.2,
    hover: true,
  },
  snail: {
    len: 3.6,
    profile: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
    cruise: 0.5,
    max: 0.8,
    force: 1,
    band: [0, 1],
    mode: "crawl",
    beat: 0,
    school: false,
    bold: 0,
    hover: false,
  },
};

/** Something to swim round (a rock, the castle, a piece of driftwood), in tank units. */
export type Obstacle = { x: number; y: number; r: number };

/** The water a school lives in. Tank units: x right, y down from the water line, (0, 0) top left. */
export type TankBox = {
  w: number;
  h: number;
  /** The gravel's top at the front, from the water line; it rises `slope` towards the back corners. */
  bedY: number;
  slope: number;
  obstacles: readonly Obstacle[];
  /** Fish lengths are multiplied by this (a desk tank holds smaller fish). */
  scale: number;
};

/** The gravel's top at `x`: a gentle bank, higher at the sides. */
export const bedAt = (box: TankBox, x: number): number => {
  const u = (x / box.w) * 2 - 1;
  return box.bedY - box.slope * u * u;
};

export type Fish = {
  species: AquariumSpecies;
  def: SpeciesDef;
  len: number;
  x: number;
  y: number;
  /** Where it was one step ago, to draw between steps. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** -1 facing left .. 1 facing right; near 0 while it turns round. */
  turn: number;
  /** Nose up (negative) or down, in radians, in the drawn frame. */
  pitch: number;
  /** Tail-beat phase, radians. */
  phase: number;
  /** Tail swing, 0..1 (grows with speed and excitement). */
  amp: number;
  excite: number;
  /** Depth behind the front glass, 0 (front) .. 1 (back): draw order, size and haze. */
  z: number;
  /** Where the eye looks, a unit vector in the room. */
  gx: number;
  gy: number;
  /** Seeded constants: noise frequencies and phases (9), boldness, a personal offset. */
  noise: Float64Array;
  bold: number;
  ox: number;
  oy: number;
  /** Index of the flake it is after, or -1. */
  food: number;
  /** Seconds it has been nibbling (head down, mouth working). */
  nibble: number;
};

const FREE = 0;
const FLOATING = 1;
const SINKING = 2;
const SETTLED = 3;

export type Flake = { state: number; x: number; y: number; vy: number; mass: number; age: number; spin: number };

export type School = {
  seed: number;
  stock: AquariumStock;
  box: TankBox;
  fish: Fish[];
  food: Flake[];
  /** The last step simulated, or -1 before the first. */
  n: number;
  /** How satisfied the fish are, 0..1: eating fills it, time drains it. */
  full: number;
  /** Draw order (indexes into `fish`, back to front), kept sorted in place. */
  order: Int8Array;
};

/** What a step needs from outside: the tank's feeds and the person nearest the glass. */
export type SchoolInput = {
  /** Feed times on this browser's clock (ms), oldest first, with the server's time as each one's key. */
  feeds: readonly { at: number; key: number }[];
  /** The nearest person at the glass, in tank units across, and how close (0 none .. 1 nose on the glass). */
  curiousX: number;
  curious: number;
};

export const NO_INPUT: SchoolInput = { feeds: [], curiousX: 0, curious: 0 };

function newFish(species: AquariumSpecies, seed: number, i: number, scale: number): Fish {
  const r = (salt: number) => rand(seed, i, salt);
  const noise = new Float64Array(9);
  for (let k = 0; k < 3; k++) {
    // Periods of roughly 9 to 40 s: slow enough to read as wandering, quick enough to stay lively.
    noise[k] = TAU / (9 + r(10 + k) * 31);
    noise[3 + k] = TAU / (9 + r(20 + k) * 31);
    noise[6 + k] = r(30 + k) * TAU;
  }
  const def = SPECIES[species];
  return {
    species,
    def,
    len: def.len * scale * (0.9 + r(1) * 0.2),
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    turn: r(2) < 0.5 ? -1 : 1,
    pitch: 0,
    phase: r(3) * TAU,
    amp: 0.4,
    excite: 0,
    z: r(4),
    gx: 1,
    gy: 0,
    noise,
    bold: def.bold * (0.5 + r(5) * 0.5),
    ox: (r(6) - 0.5) * 2,
    oy: (r(7) - 0.5) * 2,
    food: -1,
    nibble: 0,
  };
}

/** A school for `stock` in `box`, seeded by the tank (its room and id). Not yet stepped. */
export function createSchool(seedText: string, stock: AquariumStock, box: TankBox): School {
  const seed = hashSeed(`plaza-fish:${seedText}`);
  const fish: Fish[] = [];
  const counts = STOCK_COUNTS[stock];
  for (const species of Object.keys(SPECIES) as AquariumSpecies[]) {
    const count = counts[species] ?? 0;
    for (let k = 0; k < count && fish.length < MAX_FISH; k++) fish.push(newFish(species, seed, fish.length, box.scale));
  }
  const food: Flake[] = Array.from({ length: MAX_FOOD }, () => ({
    state: FREE,
    x: 0,
    y: 0,
    vy: 0,
    mass: 0,
    age: 0,
    spin: 0,
  }));
  const order = new Int8Array(fish.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  const school: School = { seed, stock, box, fish, food, n: -1, full: 0, order };
  restAll(school, 0);
  return school;
}

// ---------------------------------------------------------------------------------------------
// Noise and goals

/** Smooth seeded noise in -1..1 for one axis of fish `f` at time `t` (s). */
const wave = (f: Fish, axis: 0 | 1, t: number): number => {
  const o = axis * 3;
  const p = f.noise;
  return (
    Math.sin(t * p[o]! + p[6]! * (axis + 1)) * 0.5 +
    Math.sin(t * p[o + 1]! * 1.7 + p[7]! + axis) * 0.3 +
    Math.sin(t * p[o + 2]! * 2.9 + p[8]! - axis) * 0.2
  );
};

/** Top and bottom of where a swimmer may be (its band within the water, clear of the surface and gravel). */
function band(box: TankBox, f: Fish, x: number, out: { top: number; bottom: number }) {
  const top = 2 + f.len * 0.3;
  const bottom = bedAt(box, x) - f.len * 0.45;
  const span = Math.max(1, bottom - top);
  out.top = top + span * f.def.band[0];
  out.bottom = top + span * f.def.band[1];
}

const bandOut = { top: 0, bottom: 0 };
const goal = { x: 0, y: 0, speed: 1 };

/** The wander goal of fish `i` at `t` (s): a schooling kind shares its leader's, plus a little of its own. */
function wanderGoal(s: School, i: number, t: number) {
  const f = s.fish[i]!;
  const { box } = s;
  let lead = f;
  if (f.def.school) {
    for (let k = 0; k < s.fish.length; k++)
      if (s.fish[k]!.species === f.species) {
        lead = s.fish[k]!;
        break;
      }
  }
  const margin = f.len * 1.2 + 2;
  const nx = wave(lead, 0, t) * 0.85 + (f === lead ? 0 : f.ox * 0.12);
  goal.x = margin + (box.w - margin * 2) * (0.5 + 0.5 * clamp(nx, -1, 1));
  band(box, f, goal.x, bandOut);
  const ny = wave(lead, 1, t) * 0.9 + (f === lead ? 0 : f.oy * 0.15);
  goal.y = bandOut.top + (bandOut.bottom - bandOut.top) * (0.5 + 0.5 * clamp(ny, -1, 1));
  // Hoverers drift to a near stop now and then; everyone else keeps cruising.
  goal.speed = f.def.hover ? 0.12 + 0.88 * smooth((wave(f, 0, t * 0.37 + 11) + 0.25) / 0.6) : 1;
}

/** Places every fish at its goal for step `n` (a cold start or a warm-up's first step), resting. */
function restAll(s: School, n: number) {
  const t = (n * STEP_MS) / 1000;
  for (let i = 0; i < s.fish.length; i++) {
    const f = s.fish[i]!;
    if (f.def.mode === "crawl") {
      crawl(s, f, t);
    } else {
      wanderGoal(s, i, t);
      f.x = goal.x + f.ox * f.len;
      f.y = f.def.mode === "bottom" ? bedAt(s.box, goal.x) - f.len * 0.22 : goal.y + f.oy * f.len * 0.5;
    }
    clampInside(s.box, f);
    f.px = f.x;
    f.py = f.y;
    f.vx = 0;
    f.vy = 0;
    f.excite = 0;
    f.food = -1;
    f.nibble = 0;
  }
  for (const flake of s.food) flake.state = FREE;
}

/** The snail: a slow loop over the front glass, a closed form of the clock (it never needs stepping). */
function crawl(s: School, f: Fish, t: number) {
  const { box } = s;
  const p = f.noise;
  // Periods of minutes: about half a unit a second.
  const ax = (box.w - 8) / 2;
  const ay = (box.bedY - 6) / 2;
  const wx = p[0]! * 0.06;
  const wy = p[3]! * 0.09;
  const x = 4 + ax + ax * Math.sin(t * wx + p[6]!);
  const y = 3 + ay + ay * Math.sin(t * wy + p[7]!);
  f.vx = ax * wx * Math.cos(t * wx + p[6]!);
  f.vy = ay * wy * Math.cos(t * wy + p[7]!);
  f.x = x;
  f.y = y;
}

function clampInside(box: TankBox, f: Fish) {
  const m = f.len * 0.5;
  if (f.x < m) {
    f.x = m;
    if (f.vx < 0) f.vx *= -0.3;
  } else if (f.x > box.w - m) {
    f.x = box.w - m;
    if (f.vx > 0) f.vx *= -0.3;
  }
  const top = 1.5 + f.len * 0.15;
  const bottom = bedAt(box, f.x) - (f.def.mode === "bottom" ? f.len * 0.18 : f.len * 0.3);
  if (f.y < top) {
    f.y = top;
    if (f.vy < 0) f.vy *= -0.3;
  } else if (f.y > bottom) {
    f.y = bottom;
    if (f.vy > 0) f.vy *= -0.3;
  }
}

// ---------------------------------------------------------------------------------------------
// Food

/** Drops a feed's flakes at the surface: spots from the tank's seed and the feed's key, so every screen agrees. */
function spawnFood(s: School, key: number) {
  const { box } = s;
  const r = (k: number, salt: number) => rand(s.seed ^ (key | 0), k, salt + Math.floor(key / 4294967296));
  const cx = box.w * (0.25 + 0.5 * r(0, 1));
  for (let k = 0; k < FLAKES; k++) {
    let slot = -1;
    let oldest = -1;
    for (let j = 0; j < s.food.length; j++) {
      const flake = s.food[j]!;
      if (flake.state === FREE) {
        slot = j;
        break;
      }
      if (oldest < 0 || flake.age > s.food[oldest]!.age) oldest = j;
    }
    const flake = s.food[slot >= 0 ? slot : oldest]!;
    flake.state = FLOATING;
    flake.x = clamp(cx + (r(k, 2) - 0.5) * box.w * 0.22, 3, box.w - 3);
    flake.y = 0.6 + r(k, 3) * 0.6;
    flake.vy = 0;
    flake.mass = 0.7 + r(k, 4) * 0.5;
    flake.age = -r(k, 5) * 0.5;
    flake.spin = r(k, 6) * TAU;
  }
}

/** The slow current: flakes drift with it as they sink. */
const current = (x: number, y: number, t: number) =>
  2.6 * Math.sin(t * 0.6 + y * 0.09) + 1.2 * Math.sin(t * 1.3 + x * 0.05);

function stepFood(s: School, t: number) {
  const { box } = s;
  for (const flake of s.food) {
    if (flake.state === FREE) continue;
    flake.age += DT;
    if (flake.state === FLOATING) {
      flake.x += current(flake.x, 0, t) * 0.3 * DT;
      if (flake.age > FLOAT_S) flake.state = SINKING;
    } else if (flake.state === SINKING) {
      flake.vy += (4.2 + flake.mass * 1.5 - flake.vy) * DT * 1.5;
      flake.y += flake.vy * DT;
      flake.x += current(flake.x, flake.y, t) * DT;
      flake.spin += DT * 2;
      const floor = bedAt(box, flake.x) - 0.6;
      if (flake.y >= floor) {
        flake.y = floor;
        flake.state = SETTLED;
        flake.age = 0;
      }
    } else if (flake.age > SETTLED_LIFE_S) flake.mass -= DT * 0.2;
    flake.x = clamp(flake.x, 1.5, box.w - 1.5);
    if (flake.mass <= 0.05) flake.state = FREE;
  }
}

/** Whether `f` can reach `flake`: swimmers take it in the water, bottom feeders once it is down on the gravel. */
const reachable = (s: School, f: Fish, flake: Flake) =>
  flake.state !== FREE &&
  (f.def.mode === "bottom" ? flake.y > bedAt(s.box, flake.x) - 4 : flake.state !== SETTLED || s.full < 0.3);

// ---------------------------------------------------------------------------------------------
// Steering

let ax = 0;
let ay = 0;

/** Adds a steering force towards a desired velocity of `speed` at (tx, ty), slowing within `slow` units. */
function seek(f: Fish, tx: number, ty: number, speed: number, slow: number, weight: number) {
  const dx = tx - f.x;
  const dy = ty - f.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const want = speed * Math.min(1, d / slow);
  ax += ((dx / d) * want - f.vx) * weight;
  ay += ((dy / d) * want - f.vy) * weight;
}

function stepFish(s: School, i: number, t: number, input: SchoolInput) {
  const f = s.fish[i]!;
  const { def, len } = f;
  const { box } = s;
  f.px = f.x;
  f.py = f.y;
  if (def.mode === "crawl") {
    crawl(s, f, t);
    return;
  }
  ax = 0;
  ay = 0;
  wanderGoal(s, i, t);
  let gx = goal.x;
  let gy = goal.y;
  let speed = def.cruise * goal.speed * (1 - 0.35 * s.full);
  // Curious: someone at the glass draws the bolder fish to it, each to a spot of its own.
  const lure = input.curious * f.bold * (def.mode === "swim" ? 0.85 : 0.4);
  if (lure > 0) {
    gx += (clamp(input.curiousX + f.ox * len * 1.5, len, box.w - len) - gx) * lure;
    gy += (bandOut.top + (bandOut.bottom - bandOut.top) * 0.45 - gy) * lure * 0.5;
    speed = Math.max(speed, def.cruise * 0.6);
  }
  // Food: the nearest flake it can reach while the school is hungry (bottom feeders clean up regardless).
  let target = -1;
  if (s.full < SATED || def.mode === "bottom") {
    let best = Infinity;
    for (let k = 0; k < s.food.length; k++) {
      const flake = s.food[k]!;
      if (!reachable(s, f, flake)) continue;
      const d = (flake.x - f.x) ** 2 + (flake.y - f.y) ** 2;
      if (d < best) {
        best = d;
        target = k;
      }
    }
    if (best > (def.mode === "bottom" ? 60 : 90) ** 2) target = -1;
  }
  f.food = target;
  f.excite = clamp(f.excite + (target >= 0 ? DT / 0.5 : -DT / 4), 0, 1);
  const headX = f.x + Math.sign(f.turn || 1) * len * 0.45;
  if (target >= 0) {
    const flake = s.food[target]!;
    const d = Math.hypot(flake.x - headX, flake.y - f.y);
    seek(f, flake.x - Math.sign(f.turn || 1) * len * 0.4, flake.y, def.max * (0.6 + 0.4 * f.excite), len * 1.5, 2.2);
    if (d < len * 0.6 + 0.8) {
      // A nibble: the flake shrinks, the fish fills up a little.
      const bite = (def.mode === "bottom" ? 0.3 : 0.22) * DT;
      flake.mass -= bite;
      s.full = Math.min(1, s.full + bite * 0.07);
      f.nibble = Math.min(f.nibble + DT, 1);
      if (flake.mass <= 0.05) flake.state = FREE;
    } else f.nibble = Math.max(0, f.nibble - DT * 2);
  } else {
    f.nibble = Math.max(0, f.nibble - DT * 2);
    seek(f, gx, gy, speed, len * 3, 1);
  }
  // Boids for the schooling kind, and a little personal space for everyone.
  let sepX = 0;
  let sepY = 0;
  let aliX = 0;
  let aliY = 0;
  let cohX = 0;
  let cohY = 0;
  let mates = 0;
  for (let k = 0; k < s.fish.length; k++) {
    if (k === i) continue;
    const o = s.fish[k]!;
    if (o.def.mode === "crawl") continue;
    const dx = f.x - o.x;
    const dy = f.y - o.y;
    const d2 = dx * dx + dy * dy;
    const room = (len + o.len) * 0.55;
    if (d2 < room * room && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const push = (room - d) / room;
      sepX += (dx / d) * push;
      sepY += (dy / d) * push;
    }
    if (def.school && o.species === f.species && d2 < (len * 4) ** 2) {
      aliX += o.vx;
      aliY += o.vy;
      cohX += o.x;
      cohY += o.y;
      mates++;
    }
  }
  ax += sepX * def.force * 1.4;
  ay += sepY * def.force * 1.4;
  if (mates > 0) {
    ax += (aliX / mates - f.vx) * 0.6;
    ay += (aliY / mates - f.vy) * 0.6;
    ax += (cohX / mates - f.x) * 0.5;
    ay += (cohY / mates - f.y) * 0.5;
  }
  // Decor: steer round, harder the deeper in.
  for (const o of box.obstacles) {
    const dx = f.x - o.x;
    const dy = f.y - o.y;
    const reach = o.r + len * 0.6;
    const d2 = dx * dx + dy * dy;
    if (d2 >= reach * reach || d2 < 1e-6) continue;
    const d = Math.sqrt(d2);
    const push = (reach - d) / reach;
    ax += (dx / d) * push * def.force * 2;
    ay += (dy / d) * push * def.force * 2;
  }
  // Walls, surface and gravel: a soft push inside a margin (clampInside is the hard stop).
  const m = len * 1.1;
  if (f.x < m) ax += ((m - f.x) / m) * def.force * 1.5;
  if (f.x > box.w - m) ax -= ((f.x - (box.w - m)) / m) * def.force * 1.5;
  if (def.mode === "bottom") {
    // On the gravel: hold the bed, with the odd little hop from the noise.
    const hop = Math.max(0, wave(f, 1, t * 1.9) - 0.82) * 30;
    const bed = bedAt(box, f.x) - len * 0.22 - hop;
    ay += (bed - f.y) * 18 - f.vy * 4;
  } else {
    if (f.y < 3 + len * 0.3) ay += def.force;
    const floor = bedAt(box, f.x) - len * 0.9;
    if (f.y > floor) ay -= ((f.y - floor) / len) * def.force * 1.5;
  }
  // Integrate, with the force and speed caps (excitement lifts the cap).
  const fa = Math.hypot(ax, ay);
  const fmax = def.force * (1 + f.excite * 0.5);
  if (fa > fmax) {
    ax *= fmax / fa;
    ay *= fmax / fa;
  }
  f.vx += ax * DT;
  f.vy += ay * DT;
  const v = Math.hypot(f.vx, f.vy);
  const vmax = maxSpeed(f);
  if (v > vmax) {
    f.vx *= vmax / v;
    f.vy *= vmax / v;
  }
  // Water drag: a fish that stops beating glides to a halt.
  f.vx *= 1 - DT * 0.25;
  f.vy *= 1 - DT * (def.mode === "bottom" ? 0.25 : 0.6);
  f.x += f.vx * DT;
  f.y += f.vy * DT;
  clampInside(box, f);
  pose(f, t, input);
}

/** The top speed of `f` right now. Exported for tests. */
export const maxSpeed = (f: Fish): number => f.def.max * (1 + f.excite * 0.5);

/** Turn, pitch, beat, depth and gaze, from the velocity. */
function pose(f: Fish, t: number, input: SchoolInput) {
  const { def } = f;
  const v = Math.hypot(f.vx, f.vy);
  // Turning round: the body foreshortens through head-on, quicker when it swims fast.
  // A fish that slows mid-turn finishes it the way it was going, so nobody hangs head-on.
  const want = Math.abs(f.vx) > 1.5 ? (f.vx > 0 ? 1 : -1) : f.turn >= 0 ? 1 : -1;
  const rate = DT * (2.2 + 4 * Math.min(1, v / def.cruise));
  f.turn += clamp(want - f.turn, -rate, rate);
  const wantPitch = def.mode === "swim" ? clamp(Math.atan2(f.vy, Math.abs(f.vx) + 2), -0.55, 0.55) : f.nibble * 0.35;
  f.pitch += (wantPitch - f.pitch) * Math.min(1, DT * 5);
  // The tail beats faster with speed and excitement; hovering fish keep their fins fluttering.
  const speedShare = Math.min(1.5, v / def.cruise);
  const beat = def.beat * (0.45 + 0.75 * speedShare) + f.excite * 2.5;
  f.phase = (f.phase + TAU * beat * DT) % (TAU * 64);
  const wantAmp = clamp(0.25 + 0.55 * speedShare + f.excite * 0.3, 0.2, 1);
  f.amp += (wantAmp - f.amp) * Math.min(1, DT * 3);
  f.z = 0.5 + 0.45 * wave(f, 0, t * 0.21 + 5);
  // The eye: on the food, on the person at the glass, or ahead.
  let lx = f.vx;
  let ly = f.vy;
  if (input.curious > 0.2 && f.bold > 0.3) {
    lx = input.curiousX - f.x;
    ly = 40;
  }
  const d = Math.hypot(lx, ly);
  if (d > 1e-3) {
    f.gx += (lx / d - f.gx) * Math.min(1, DT * 6);
    f.gy += (ly / d - f.gy) * Math.min(1, DT * 6);
  }
}

/** Fullness a cold start begins with: what the feeds before it would have left. */
function fullnessBefore(feeds: SchoolInput["feeds"], at: number): number {
  let full = 0;
  for (const feed of feeds) if (feed.at < at) full += 0.55 * Math.exp(-(at - feed.at) / 1000 / FULL_DECAY_S);
  return Math.min(1, full);
}

/** One fixed step at step index `n`. Exported for tests; `advanceSchool` is what the tank calls. */
export function stepSchool(s: School, n: number, input: SchoolInput): void {
  const t = (n * STEP_MS) / 1000;
  // Feeds whose time falls in this step drop their flakes now.
  for (const feed of input.feeds) if (stepOf(feed.at) === n) spawnFood(s, feed.key);
  stepFood(s, t);
  for (let i = 0; i < s.fish.length; i++) stepFish(s, i, t, input);
  s.full *= 1 - DT / FULL_DECAY_S;
  s.n = n;
}

/**
 * Brings the school up to `now`: the missing steps, or, when it is new or far behind, a warm-up
 * from a little before (back to the earliest feed whose flakes could still be in the water).
 */
export function advanceSchool(s: School, now: number, input: SchoolInput): void {
  const target = stepOf(now);
  if (target === s.n) return;
  if (s.n < 0 || target < s.n || target - s.n > MAX_CATCH_UP) {
    let start = target - WARM_STEPS;
    for (const feed of input.feeds) {
      const step = stepOf(feed.at);
      if (step <= target && step >= target - MAX_WARM_STEPS && step < start) start = step - 1;
    }
    restAll(s, start);
    s.full = fullnessBefore(input.feeds, start * STEP_MS);
    s.n = start;
  }
  for (let n = s.n + 1; n <= target; n++) stepSchool(s, n, input);
}

/** Share of the way from the last step to the next at `now`, to draw between them. */
export const stepAlpha = (now: number): number => clamp(now / STEP_MS - Math.floor(now / STEP_MS), 0, 1);

/** Flakes in the water or on the gravel right now. */
export const foodLeft = (s: School): number => {
  let count = 0;
  for (const flake of s.food) if (flake.state !== FREE) count++;
  return count;
};

/** Sorts `order` back to front by depth, in place (insertion sort: the order barely changes frame to frame). */
function sortByDepth(s: School) {
  const { order, fish } = s;
  for (let i = 1; i < order.length; i++) {
    const v = order[i]!;
    const z = fish[v]!.z;
    let j = i - 1;
    while (j >= 0 && fish[order[j]!]!.z < z) {
      order[j + 1] = order[j]!;
      j--;
    }
    order[j + 1] = v;
  }
}

// ---------------------------------------------------------------------------------------------
// Drawing (tank units; the caller translates to the water's top left corner)

const FIN = "rgba(235,245,255,0.38)";

/** Spine scratch: x, y and half height at six points from the nose back, reused by every fish. */
const SX = new Float64Array(6);
const SY = new Float64Array(6);
const SH = new Float64Array(6);

/** Lays the spine of `f` out along its local x axis (nose at +len/2), with the travelling wave. */
function spine(f: Fish, still: boolean) {
  const L = f.len;
  const amp = still ? 0 : L * 0.075 * f.amp;
  for (let j = 0; j < 6; j++) {
    const u = j / 5;
    SX[j] = L * (0.5 - u);
    SY[j] = amp * u ** 1.6 * Math.sin(f.phase - j * 0.95);
    SH[j] = L * f.def.profile[j]!;
  }
}

/** The body outline through the spine: smooth along the back, round the nose, back along the belly. */
function bodyPath(ctx: Ctx, L: number) {
  ctx.beginPath();
  ctx.moveTo(SX[0]! + L * 0.05, SY[0]!);
  ctx.quadraticCurveTo(SX[0]! + L * 0.04, SY[0]! - SH[0]!, SX[0]!, SY[0]! - SH[0]!);
  for (let j = 1; j < 6; j++) {
    const mx = (SX[j - 1]! + SX[j]!) / 2;
    const my = (SY[j - 1]! - SH[j - 1]! + SY[j]! - SH[j]!) / 2;
    ctx.quadraticCurveTo(SX[j - 1]!, SY[j - 1]! - SH[j - 1]!, mx, my);
  }
  ctx.lineTo(SX[5]!, SY[5]! - SH[5]!);
  ctx.lineTo(SX[5]!, SY[5]! + SH[5]!);
  for (let j = 4; j >= 0; j--) {
    const mx = (SX[j + 1]! + SX[j]!) / 2;
    const my = (SY[j + 1]! + SH[j + 1]! + SY[j]! + SH[j]!) / 2;
    ctx.quadraticCurveTo(SX[j + 1]!, SY[j + 1]! + SH[j + 1]!, mx, my);
  }
  ctx.quadraticCurveTo(SX[0]! + L * 0.04, SY[0]! + SH[0]!, SX[0]! + L * 0.05, SY[0]!);
  ctx.closePath();
}

/**
 * The cel shade step on a body already traced by `bodyPath`: a hard band over the flank on `side`
 * (1 the belly side in the fish's own frame), clipped to the body. One fill, no gradient.
 */
function celFlank(ctx: Ctx, L: number, side: number) {
  bodyPath(ctx, L);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = CEL_OVERLAY;
  ctx.beginPath();
  ctx.moveTo(SX[0]! + L * 0.1, SY[0]! + side * SH[0]! * 0.3);
  for (let j = 1; j < 6; j++) ctx.lineTo(SX[j]!, SY[j]! + side * SH[j]! * 0.3);
  ctx.lineTo(SX[5]! - L * 0.1, side * L);
  ctx.lineTo(SX[0]! + L * 0.1, side * L);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A forked or fan tail at the peduncle, flaring as it beats. */
function tail(ctx: Ctx, f: Fish, length: number, spread: number, colour: string, still: boolean) {
  const flare = still ? 1 : 0.8 + 0.25 * Math.cos(f.phase - 5 * 0.95);
  const bend = still ? 0 : f.len * 0.12 * f.amp * Math.sin(f.phase - 5.6);
  const x = SX[5]!;
  const y = SY[5]!;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x + 0.3, y - SH[5]!);
  ctx.quadraticCurveTo(x - length * 0.5, y - spread * 0.4 + bend * 0.5, x - length, y - spread * flare + bend);
  ctx.quadraticCurveTo(x - length * 0.55, y + bend * 0.8, x - length, y + spread * flare + bend);
  ctx.quadraticCurveTo(x - length * 0.5, y + spread * 0.4 + bend * 0.5, x + 0.3, y + SH[5]!);
  ctx.closePath();
  ctx.fill();
}

/** A fin rising from spine points `a` to `b`, on the back (side -1) or the belly (1), swept back and fluttering. */
function fin(
  ctx: Ctx,
  f: Fish,
  a: number,
  b: number,
  side: number,
  height: number,
  sweep: number,
  colour: string,
  still: boolean,
) {
  const flutter = still ? 0 : Math.sin(f.phase * 0.8 + a) * 0.12;
  const ya = SY[a]! + side * SH[a]! * 0.85;
  const yb = SY[b]! + side * SH[b]! * 0.85;
  const tipX = SX[b]! - sweep;
  const tipY = (ya + yb) / 2 + side * height * (1 + flutter);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(SX[a]!, ya);
  ctx.quadraticCurveTo(SX[a]! - sweep * 0.3, tipY, tipX, tipY);
  ctx.quadraticCurveTo(SX[b]! - sweep * 0.2, (yb + tipY) / 2, SX[b]!, yb);
  ctx.closePath();
  ctx.fill();
}

/** The eye, with its pupil turned to what the fish is looking at. */
function eye(ctx: Ctx, f: Fish, flip: number, r: number) {
  const x = SX[0]! - f.len * 0.1;
  const y = SY[0]! - SH[0]! * 0.25;
  ctx.fillStyle = "#f6fbff";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#141821";
  ctx.beginPath();
  ctx.arc(x + f.gx * flip * r * 0.35, y + f.gy * r * 0.3, r * 0.62, 0, TAU);
  ctx.fill();
}

/** The pectoral fin by the gill, beating quickly (quickest when the fish hovers). */
function pectoral(ctx: Ctx, f: Fish, still: boolean) {
  const flap = still ? 0.3 : Math.sin(f.phase * 1.7) * 0.6;
  ctx.save();
  ctx.translate(SX[1]!, SY[1]! + SH[1]! * 0.35);
  ctx.rotate(0.6 + flap);
  ctx.fillStyle = FIN;
  ctx.beginPath();
  ctx.ellipse(-f.len * 0.08, 0, f.len * 0.12, f.len * 0.045, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawTetra(ctx: Ctx, f: Fish, flip: number, still: boolean) {
  const L = f.len;
  tail(ctx, f, L * 0.24, L * 0.13, "rgba(220,235,245,0.55)", still);
  fin(ctx, f, 2, 3, -1, L * 0.09, L * 0.06, FIN, still);
  fin(ctx, f, 3, 4, 1, L * 0.07, L * 0.05, FIN, still);
  bodyPath(ctx, L);
  ctx.fillStyle = "#b9c6d2";
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The red rear half of the belly, then the neon stripe along the flank.
  ctx.fillStyle = "#ff3b54";
  ctx.beginPath();
  ctx.moveTo(SX[1]!, SY[1]!);
  for (let j = 2; j < 6; j++) ctx.lineTo(SX[j]!, SY[j]!);
  ctx.lineTo(SX[5]!, SY[5]! + L);
  ctx.lineTo(SX[1]!, SY[1]! + L);
  ctx.fill();
  ctx.strokeStyle = "#35f2ff";
  ctx.lineWidth = Math.max(0.5, L * 0.08);
  ctx.beginPath();
  ctx.moveTo(SX[0]! - L * 0.05, SY[0]! - SH[0]! * 0.2);
  for (let j = 1; j < 5; j++) ctx.lineTo(SX[j]!, SY[j]! - SH[j]! * 0.15);
  ctx.stroke();
  ctx.restore();
  pectoral(ctx, f, still);
  eye(ctx, f, flip, Math.max(0.45, L * 0.075));
}

function drawAngelfish(ctx: Ctx, f: Fish, flip: number, still: boolean) {
  const L = f.len;
  const sway = still ? 0 : Math.sin(f.phase - 3.5) * L * 0.08;
  tail(ctx, f, L * 0.26, L * 0.2, "rgba(236,232,220,0.7)", still);
  // Tall swept fins, trailing with the wave.
  fin(ctx, f, 1, 4, -1, L * 0.55, L * 0.35 + sway, "rgba(236,232,220,0.8)", still);
  fin(ctx, f, 1, 4, 1, L * 0.55, L * 0.35 - sway, "rgba(236,232,220,0.8)", still);
  rays(ctx, SX[2]!, SY[2]! - SH[2]! * 0.8, 5, Math.PI + 0.45, Math.PI + 1.25, L * 0.48, -sway, "rgba(176,166,140,0.5)");
  rays(ctx, SX[2]!, SY[2]! + SH[2]! * 0.8, 5, Math.PI - 0.45, Math.PI - 1.25, L * 0.48, sway, "rgba(176,166,140,0.5)");
  bodyPath(ctx, L);
  ctx.fillStyle = "#ece7da";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#2b2a2e";
  for (let k = 0; k < 3; k++) {
    const j = 1 + k * 1.4;
    const i0 = Math.min(5, Math.floor(j));
    ctx.fillRect(SX[i0]! - L * 0.035, -L, L * 0.07, L * 2);
  }
  ctx.fillStyle = "rgba(255,214,120,0.35)";
  ctx.fillRect(SX[0]! - L * 0.12, SY[0]! - L, L * 0.2, L);
  scales(ctx, L, "rgba(170,160,140,0.5)");
  ctx.restore();
  gill(ctx, L, "rgba(120,110,92,0.7)");
  // The long ventral threads.
  ctx.strokeStyle = "rgba(236,232,220,0.85)";
  ctx.lineWidth = Math.max(0.3, L * 0.025);
  ctx.beginPath();
  ctx.moveTo(SX[1]!, SY[1]! + SH[1]!);
  ctx.quadraticCurveTo(SX[2]!, SY[2]! + L * 0.6, SX[3]! - sway, SY[3]! + L * 0.75);
  ctx.stroke();
  eye(ctx, f, flip, Math.max(0.6, L * 0.06));
}

/** Rays fanned through a fin from its root (x, y): `n` of them, from angle `a` to `b`, `l` long, all bent by `lag`. */
function rays(ctx: Ctx, x: number, y: number, n: number, a: number, b: number, l: number, lag: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(0.16, l * 0.028);
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const t = lerp(a, b, k / (n - 1));
    const c = Math.cos(t);
    const v = Math.sin(t);
    ctx.moveTo(x + c * l * 0.12, y + v * l * 0.12);
    ctx.quadraticCurveTo(x + c * l * 0.55, y + v * l * 0.55, x + c * l * 0.93, y + v * l * 0.93 + lag);
  }
  ctx.stroke();
}

/** A veil of silk: a fin or tail in folds from its root, its edge scalloped between the rays. */
function veil(
  ctx: Ctx,
  x: number,
  y: number,
  n: number,
  a: number,
  b: number,
  l: number,
  phase: number,
  colour: string,
) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let k = 0; k <= n; k++) {
    const u = k / n;
    const t = lerp(a, b, u);
    // Longest in the middle of the fan, each fold a beat after the last.
    const r = l * (0.74 + 0.26 * Math.sin(u * Math.PI)) * (1 + Math.sin(phase - u * 3.4) * 0.05);
    const lag = Math.sin(phase - 1.2 - u * 1.4) * l * 0.12;
    const px = x + Math.cos(t) * r;
    const py = y + Math.sin(t) * r + lag;
    if (k === 0) ctx.quadraticCurveTo(x + Math.cos(t) * r * 0.5, y + Math.sin(t) * r * 0.5, px, py);
    else {
      const m = lerp(a, b, (k - 0.5) / n);
      ctx.quadraticCurveTo(x + Math.cos(m) * r * 0.86, y + Math.sin(m) * r * 0.86 + lag, px, py);
    }
  }
  ctx.quadraticCurveTo(x + Math.cos(b) * l * 0.5, y + Math.sin(b) * l * 0.5, x, y);
  ctx.closePath();
  ctx.fill();
}

function drawBetta(ctx: Ctx, f: Fish, flip: number, still: boolean) {
  const L = f.len;
  const w = still ? 0 : f.phase;
  const root = SX[5]! + L * 0.06;
  // The great tail hangs behind like a curtain: a dark lining, the red silk, a blue sheen by the root.
  const back = Math.PI;
  veil(ctx, root, SY[5]!, 6, back - 0.95, back + 1.05, L * 0.92, w - 5.4, "#8a1230");
  veil(ctx, root, SY[5]!, 5, back - 0.8, back + 0.9, L * 0.8, w - 5, "#cf2743");
  veil(ctx, root, SY[5]!, 4, back - 0.55, back + 0.6, L * 0.42, w - 4.8, "#7a3fb4");
  rays(ctx, root, SY[5]!, 7, back - 0.8, back + 0.9, L * 0.84, Math.sin(w - 6) * L * 0.09, "rgba(255,150,165,0.55)");
  // A tall back fin and a long one under it, from the same silk.
  const dy = SY[3]! - SH[3]! * 0.7;
  veil(ctx, SX[2]! - L * 0.03, dy, 4, back + 0.5, back + 1.5, L * 0.44, w - 3, "#a81a39");
  rays(ctx, SX[2]! - L * 0.03, dy, 4, back + 0.6, back + 1.4, L * 0.44, 0, "rgba(255,150,165,0.5)");
  const by = SY[2]! + SH[2]! * 0.7;
  veil(ctx, SX[2]!, by, 5, back - 0.35, back - 1.35, L * 0.56, w - 2.5, "#a81a39");
  rays(ctx, SX[2]!, by, 5, back - 0.45, back - 1.25, L * 0.56, 0, "rgba(255,150,165,0.5)");
  // Two thin streamers under the chin.
  ctx.strokeStyle = "#cf2743";
  ctx.lineWidth = Math.max(0.3, L * 0.045);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(SX[1]!, SY[1]! + SH[1]! * 0.8);
  ctx.quadraticCurveTo(SX[1]! - L * 0.02, SY[1]! + L * 0.3, SX[2]! - Math.sin(w - 2) * L * 0.06, SY[1]! + L * 0.44);
  ctx.stroke();
  bodyPath(ctx, L);
  ctx.fillStyle = "#d42a45";
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Violet along the back, rows of scales that catch the light.
  ctx.fillStyle = "#8a45bd";
  ctx.beginPath();
  ctx.moveTo(SX[1]!, SY[1]! - SH[1]! * 1.2);
  for (let j = 1; j < 6; j++) ctx.lineTo(SX[j]!, SY[j]! - SH[j]! * 0.2);
  ctx.lineTo(SX[5]!, SY[5]! - L);
  ctx.closePath();
  ctx.fill();
  scales(ctx, L, "rgba(255,190,205,0.55)");
  ctx.restore();
  gill(ctx, L, "#8a1230");
  pectoral(ctx, f, still);
  eye(ctx, f, flip, Math.max(0.5, L * 0.065));
}

/** Two rows of scales along the flank. */
function scales(ctx: Ctx, L: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(0.14, L * 0.018);
  ctx.beginPath();
  for (let j = 2; j < 5; j++)
    for (const [dx, v] of SCALE) {
      const x = SX[j]! + dx * L;
      const y = SY[j]! + v * SH[j]!;
      ctx.moveTo(x + L * 0.022, y - L * 0.03);
      ctx.quadraticCurveTo(x - L * 0.022, y, x + L * 0.022, y + L * 0.03);
    }
  ctx.stroke();
}
const SCALE = [
  [0.05, -0.35],
  [0.05, 0.3],
  [-0.05, -0.02],
  [-0.05, -0.65],
  [-0.05, 0.6],
] as const;

/** The edge of the gill cover behind the eye. */
function gill(ctx: Ctx, L: number, colour: string) {
  const x = SX[1]! + L * 0.03;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(0.2, L * 0.028);
  ctx.beginPath();
  ctx.moveTo(x, SY[1]! - SH[1]! * 0.45);
  ctx.quadraticCurveTo(x - L * 0.07, SY[1]! + SH[1]! * 0.1, x + L * 0.02, SY[1]! + SH[1]! * 0.6);
  ctx.stroke();
}

function drawCorydoras(ctx: Ctx, f: Fish, flip: number, still: boolean) {
  const L = f.len;
  tail(ctx, f, L * 0.22, L * 0.13, "rgba(210,196,160,0.75)", still);
  // A tall pointed dorsal, the armoured body, spots, and whiskers working at the gravel.
  fin(ctx, f, 1, 2, -1, L * 0.22, L * 0.02, "rgba(220,205,170,0.85)", still);
  bodyPath(ctx, L);
  ctx.fillStyle = "#cdb98c";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#6e6047";
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.arc(SX[1 + k]!, SY[1 + k]! - SH[1 + k]! * 0.2, L * 0.045, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,250,235,0.35)";
  ctx.fillRect(-L, SY[2]! + SH[2]! * 0.3, L * 2, L);
  // Its armour: plates in two rows that meet along the side.
  ctx.strokeStyle = "rgba(90,76,50,0.5)";
  ctx.lineWidth = Math.max(0.15, L * 0.018);
  ctx.beginPath();
  for (let k = 0; k < 7; k++) {
    const x = lerp(SX[1]!, SX[5]!, k / 6);
    ctx.moveTo(x + L * 0.03, SY[2]! - L * 0.3);
    ctx.lineTo(x - L * 0.02, SY[2]!);
    ctx.lineTo(x + L * 0.03, SY[2]! + L * 0.3);
  }
  ctx.stroke();
  ctx.restore();
  gill(ctx, L, "#8f7d5c");
  const work = still ? 0 : Math.sin(f.phase * 2.2) * 0.4 * (0.3 + f.nibble);
  ctx.strokeStyle = "#8f7d5c";
  ctx.lineWidth = Math.max(0.25, L * 0.03);
  ctx.beginPath();
  ctx.moveTo(SX[0]!, SY[0]! + SH[0]! * 0.6);
  ctx.lineTo(SX[0]! + L * 0.12, SY[0]! + SH[0]! + L * (0.1 + work * 0.1));
  ctx.stroke();
  pectoral(ctx, f, still);
  eye(ctx, f, flip, Math.max(0.45, L * 0.07));
}

/** The shrimp's shell, plate by plate from the head back: middle, half length, how high it stands. */
const PLATES = [
  [0.2, 0.22, 0.2],
  [-0.02, 0.14, 0.21],
  [-0.16, 0.12, 0.19],
  [-0.29, 0.11, 0.16],
  [-0.4, 0.09, 0.12],
] as const;

function drawShrimp(ctx: Ctx, f: Fish, still: boolean) {
  const L = f.len;
  const t = still ? 0 : f.phase;
  ctx.lineCap = "round";
  // Walking legs before, jointed; swimmerets fanning under the tail.
  ctx.strokeStyle = "#c13a3c";
  ctx.lineWidth = Math.max(0.2, L * 0.042);
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const x = L * (0.3 - k * 0.09);
    const step = Math.sin(t * 1.3 + k * 1.7) * L * 0.05;
    ctx.moveTo(x, L * 0.08);
    ctx.lineTo(x + L * 0.05 + step, L * 0.2);
    ctx.lineTo(x + step * 1.6, L * 0.32);
  }
  for (let k = 0; k < 4; k++) {
    const x = -L * (0.06 + k * 0.1);
    ctx.moveTo(x, L * 0.08);
    ctx.lineTo(x - L * 0.05 + Math.sin(t * 2.6 + k * 0.9) * L * 0.05, L * 0.21);
  }
  ctx.stroke();
  // The tail's fan: three blades.
  for (const a of [-0.5, 0, 0.5]) {
    ctx.fillStyle = a === 0 ? "#f0706a" : "#d8494a";
    ctx.save();
    ctx.translate(-L * 0.44, L * 0.06);
    ctx.rotate(0.35 + a);
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.03);
    ctx.quadraticCurveTo(-L * 0.16, -L * 0.09, -L * 0.22, 0);
    ctx.quadraticCurveTo(-L * 0.14, L * 0.07, 0, L * 0.03);
    ctx.fill();
    ctx.restore();
  }
  // Plates from the tail forward, each lapping the next, pale at its edge.
  for (let k = PLATES.length - 1; k >= 0; k--) {
    const [px, half, high] = PLATES[k]!;
    const x = px * L;
    const drop = k * k * L * 0.008;
    ctx.fillStyle = k % 2 ? "#e2504e" : "#ea5d57";
    ctx.beginPath();
    ctx.moveTo(x + half * L, L * 0.1);
    ctx.quadraticCurveTo(x + half * L * 1.1, -high * L * 0.9 + drop, x, -high * L + drop);
    ctx.quadraticCurveTo(x - half * L * 1.25, -high * L * 0.8 + drop, x - half * L * 1.1, L * 0.13);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,205,0.75)";
    ctx.lineWidth = Math.max(0.14, L * 0.022);
    ctx.beginPath();
    ctx.moveTo(x - half * L * 0.2, -high * L * 0.9 + drop);
    ctx.quadraticCurveTo(x - half * L * 1.05, -high * L * 0.7 + drop, x - half * L * 0.98, L * 0.06);
    ctx.stroke();
  }
  // The head's spike, the long feelers swept back, the stalked eye.
  ctx.fillStyle = "#ea5d57";
  ctx.beginPath();
  ctx.moveTo(L * 0.3, -L * 0.15);
  ctx.lineTo(L * 0.6, -L * 0.13);
  ctx.quadraticCurveTo(L * 0.5, L * 0.02, L * 0.38, L * 0.09);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#e2605c";
  ctx.lineWidth = Math.max(0.14, L * 0.022);
  ctx.beginPath();
  ctx.moveTo(L * 0.5, -L * 0.04);
  ctx.bezierCurveTo(L * 0.8, -L * 0.2, L, -L * (0.6 + Math.sin(t * 0.7) * 0.1), L * 0.62, -L * 0.62);
  ctx.moveTo(L * 0.5, 0);
  ctx.quadraticCurveTo(L * 0.85, -L * (0.12 + Math.sin(t * 0.9 + 1) * 0.1), L * 1.12, L * 0.06);
  ctx.stroke();
  ctx.fillStyle = "#1a1012";
  ctx.beginPath();
  ctx.arc(L * 0.43, -L * 0.1, Math.max(0.3, L * 0.055), 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(L * 0.445, -L * 0.125, Math.max(0.12, L * 0.018), 0, TAU);
  ctx.fill();
}

function drawSnail(ctx: Ctx, f: Fish, still: boolean) {
  const L = f.len;
  const reach = still ? 0 : Math.sin(f.phase * 0.2) * 0.1;
  ctx.lineCap = "round";
  // The foot, long and flat with a frilled edge, the neck out in front, a feeler either side.
  const nose = L * (0.62 + reach);
  ctx.fillStyle = "#b39c7c";
  ctx.beginPath();
  ctx.moveTo(-L * 0.62, L * 0.28);
  ctx.quadraticCurveTo(-L * 0.3, L * 0.08, L * 0.2, L * 0.08);
  ctx.quadraticCurveTo(nose * 0.8, -L * 0.04, nose, L * 0.06);
  ctx.quadraticCurveTo(nose + L * 0.08, L * 0.2, nose - L * 0.08, L * 0.28);
  ctx.quadraticCurveTo(0, L * 0.4, -L * 0.62, L * 0.28);
  ctx.fill();
  ctx.fillStyle = "#dcc9a8";
  ctx.beginPath();
  ctx.moveTo(-L * 0.5, L * 0.24);
  ctx.quadraticCurveTo(0, L * 0.16, nose - L * 0.04, L * 0.08);
  ctx.quadraticCurveTo(nose, L * 0.16, nose - L * 0.12, L * 0.22);
  ctx.quadraticCurveTo(0, L * 0.31, -L * 0.5, L * 0.24);
  ctx.fill();
  ctx.strokeStyle = "#c9b38f";
  ctx.lineWidth = Math.max(0.2, L * 0.045);
  ctx.beginPath();
  ctx.moveTo(nose - L * 0.06, L * 0.06);
  ctx.quadraticCurveTo(nose + L * 0.02, -L * 0.14, nose + L * 0.14, -L * (0.2 + reach * 0.4));
  ctx.moveTo(nose - L * 0.02, L * 0.09);
  ctx.quadraticCurveTo(nose + L * 0.14, L * 0.02, nose + L * 0.24, L * 0.05);
  ctx.stroke();
  ctx.fillStyle = "#1a1412";
  ctx.beginPath();
  ctx.arc(nose - L * 0.02, L * 0.08, Math.max(0.2, L * 0.032), 0, TAU);
  ctx.fill();
  // A zebra nerite's shell: a big last whorl running back up into the spire, dark bands over gold.
  const shell = (k: number) => {
    ctx.beginPath();
    ctx.moveTo(L * 0.32 * k, L * 0.14 * k);
    ctx.bezierCurveTo(L * 0.42 * k, -L * 0.36 * k, -L * 0.02, -L * 0.54 * k, -L * 0.34 * k, -L * 0.34 * k);
    ctx.bezierCurveTo(-L * 0.56 * k, -L * 0.18 * k, -L * 0.5 * k, L * 0.12 * k, -L * 0.24 * k, L * 0.2 * k);
    ctx.quadraticCurveTo(L * 0.08, L * 0.28 * k, L * 0.32 * k, L * 0.14 * k);
    ctx.closePath();
  };
  shell(1);
  ctx.fillStyle = "#a87a26";
  ctx.fill();
  shell(0.93);
  ctx.fillStyle = "#e2b04a";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "#33241a";
  ctx.lineWidth = Math.max(0.3, L * 0.075);
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const u = k / 4;
    ctx.moveTo(-L * 0.3, -L * 0.14);
    ctx.quadraticCurveTo(
      L * lerp(-0.24, 0.24, u),
      -L * lerp(0.62, 0.3, u),
      L * lerp(-0.1, 0.5, u),
      L * lerp(-0.66, 0.24, u),
    );
  }
  ctx.moveTo(-L * 0.3, -L * 0.14);
  ctx.quadraticCurveTo(-L * 0.1, L * 0.16, L * 0.12, L * 0.32);
  ctx.stroke();
  ctx.fillStyle = CEL_OVERLAY;
  ctx.beginPath();
  ctx.moveTo(-L * 0.6, L * 0.02);
  ctx.quadraticCurveTo(0, L * 0.18, L * 0.5, -L * 0.1);
  ctx.lineTo(L * 0.5, L * 0.5);
  ctx.lineTo(-L * 0.6, L * 0.5);
  ctx.fill();
  ctx.restore();
  // The spire's turns, and a glint.
  ctx.strokeStyle = "#8a6320";
  ctx.lineWidth = Math.max(0.18, L * 0.035);
  ctx.beginPath();
  ctx.arc(-L * 0.29, -L * 0.13, L * 0.1, 0.4, 5.4);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = Math.max(0.2, L * 0.05);
  ctx.beginPath();
  ctx.moveTo(-L * 0.14, -L * 0.36);
  ctx.quadraticCurveTo(0, -L * 0.38, L * 0.1, -L * 0.29);
  ctx.stroke();
}

/**
 * Draws one fish at `alpha` of the way from its last step to its current one. `haze` is the
 * water colour fish further back fade towards (as an alpha: 0 none).
 */
function drawOne(ctx: Ctx, f: Fish, alpha: number, still: boolean) {
  const x = f.px + (f.x - f.px) * alpha;
  const y = f.py + (f.y - f.py) * alpha;
  const flip = f.turn >= 0 ? 1 : -1;
  const sx = flip * Math.max(0.35, Math.abs(f.turn));
  const depth = f.def.mode === "crawl" ? 1 : 1 - f.z * 0.18;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = f.def.mode === "crawl" ? 1 : 1 - f.z * 0.3;
  if (f.def.mode === "crawl") {
    ctx.rotate(Math.atan2(f.vy, f.vx) * 0.25);
    ctx.scale(f.vx >= 0 ? 1 : -1, 1);
    drawSnail(ctx, f, still);
    ctx.restore();
    return;
  }
  ctx.rotate(f.pitch * flip);
  ctx.scale(sx * depth, depth);
  spine(f, still);
  switch (f.species) {
    case "tetra":
      drawTetra(ctx, f, flip, still);
      break;
    case "angelfish":
      drawAngelfish(ctx, f, flip, still);
      break;
    case "betta":
      drawBetta(ctx, f, flip, still);
      break;
    case "corydoras":
      drawCorydoras(ctx, f, flip, still);
      break;
  }
  // Every fish with a spine body takes its belly shade, the light being above the tank.
  if (f.species !== "shrimp") celFlank(ctx, f.len, 1);
  switch (f.species) {
    case "shrimp":
      drawShrimp(ctx, f, still);
      break;
    case "snail":
      break;
  }
  ctx.restore();
}

/** The fish further back than `split` (0..1 depth) or nearer, so plants can go between them. */
export function drawSchool(ctx: Ctx, s: School, alpha: number, still: boolean, layer: "back" | "front"): void {
  if (layer === "back") sortByDepth(s);
  for (let k = 0; k < s.order.length; k++) {
    const f = s.fish[s.order[k]!]!;
    const back = f.def.mode !== "crawl" && f.z >= 0.5;
    if (back === (layer === "back")) drawOne(ctx, f, alpha, still);
  }
}

/** The flakes: floating, sinking with a slow spin, settled on the gravel; each shrinks as it is eaten. */
export function drawFood(ctx: Ctx, s: School, still: boolean): void {
  for (const flake of s.food) {
    if (flake.state === FREE) continue;
    const r = 0.45 + 0.55 * Math.sqrt(Math.max(0, flake.mass));
    const turn = still ? 0 : Math.sin(flake.spin);
    ctx.fillStyle = flake.state === SETTLED ? "#b58a4a" : "#e0b05c";
    ctx.beginPath();
    ctx.ellipse(flake.x, flake.y, r, r * (0.45 + 0.4 * Math.abs(turn)), turn * 0.8, 0, TAU);
    ctx.fill();
  }
}
