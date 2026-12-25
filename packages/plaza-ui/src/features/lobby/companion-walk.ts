import { WALK_SPEED, type LobbyPet, type WalkBlock } from "@plaza/contracts";
import { angleDiff } from "./ease";
import { FLOOR, GALLOP, TROT, WALK } from "./pets-motion";
import { clamp, clamp01, easeInOutSine, lerp, smoothDamp, smoothstep, spring, type Spring } from "./procedural";

/**
 * How a companion gets about: its body plan, the path it takes after its owner, the way it points and
 * where its feet stand. No drawing here (`figure-pets-draw.ts`) and no mood (`figure-pets.ts`).
 *
 * - It has a place of its own in the room. Its owner leaves a trail of crumbs and it runs along them,
 *   aiming a little ahead, so it takes corners on a curve and goes round furniture the way they did.
 *   How fast it goes comes from how far behind it is; it picks up and loses speed at a bounded rate.
 * - When they stop it picks a free spot beside them, on the side it is on, and settles there.
 * - Feet are planted in the room (as the residents' are, `pets-motion.ts`): a stride is a length of
 *   ground, a standing foot keeps its spot while the body passes over it, then swings to the next.
 *   Whole-body hoppers are one big foot; birds have two, the snail a front and a back.
 *
 * Everything is stepped in slices of at most `SLICE` seconds, so 30 and 120 frames a second agree.
 */

type Species = Exclude<LobbyPet, "none">;
const TAU = Math.PI * 2;

export type Plan = "quad" | "bound" | "bird" | "hop" | "crawl" | "swim" | "fly" | "float" | "roll" | "side" | "slither";
/** The most feet any of them has. */
export const FEET = 6;
export type Body = {
  plan: Plan;
  feet: 0 | 1 | 2 | 4 | 6;
  /** Where the feet are under the body: ahead and behind of its middle, and apart seen from the front. */
  half: number;
  apart: number;
  /** Ground covered by one stride at a stroll and at its owner's pace, room units at the usual size. */
  walk: number;
  run: number;
  /** How far a standing foot goes either side of its joint, and how high it swings. */
  reach: number;
  lift: number;
  /** When in the stride each foot lands: strolling, trotting and running. */
  at: readonly [readonly number[], readonly number[], readonly number[]];
  /** The least it is seen side on, 0..1, while it goes up or down the room: 0 turns right to us or away. */
  open: number;
  /** Faces us whichever way it goes: where its feet stand, x and y in turn, from its middle. */
  stand?: readonly number[];
  /** Takes off once it goes faster than a stroll: a parrot's wings, an octopus's jet. */
  soars?: boolean;
};

const LOPE = [WALK.at, TROT.at, GALLOP.at] as const;
const TROTS = [WALK.at, TROT.at, TROT.at] as const;
const BOUND = [0.52, 0.58, 0, 0.05] as const;
const PAIR = [0, 0.5] as const;
const ONE = [0] as const;
/** All four at once: a mouse deer's bounce. */
const PRONK = [0.06, 0.1, 0, 0.04] as const;
/** Down on its hands, feet up to them, and away again: one long flight a stride. */
const LAUNCH = [0.88, 0.92, 0, 0.05] as const;
/** One of each pair and the other of the next: how six legs run. */
const TRIPOD = [0, 0.5, 0.5, 0, 0, 0.5] as const;

const quad = (half: number, walk: number, run: number, reach: number, lift: number): Body => ({
  plan: "quad",
  feet: 4,
  half,
  apart: 1.7,
  walk,
  run,
  reach,
  lift,
  at: LOPE,
  open: 0.3,
});
const bird = (apart: number, walk: number, run: number, reach: number, lift: number): Body => ({
  ...quad(0, walk, run, reach, lift),
  plan: "bird",
  feet: 2,
  apart,
  at: [PAIR, PAIR, PAIR],
});
const hop = (walk: number, run: number, lift: number): Body => ({
  ...quad(0, walk, run, 9, lift),
  plan: "hop",
  feet: 1,
  apart: 0,
  at: [ONE, ONE, ONE],
});
const air = (plan: Plan, open = 0.35): Body => ({ ...quad(0, 20, 60, 0, 0), plan, feet: 0, open });

export const BODIES: Record<Species, Body> = {
  cat: quad(3, 16, 60, 5.2, 2.4),
  dog: quad(3.3, 18, 62, 5.6, 2.6),
  fox: quad(3.2, 17, 62, 5.4, 2.5),
  corgi: quad(4, 13, 46, 3.9, 2.2),
  lamb: { ...quad(2.7, 16, 54, 4.8, 2.2), at: [WALK.at, TROT.at, BOUND] },
  raccoon: quad(3, 14, 50, 4.5, 2),
  "red-panda": quad(3.1, 14, 50, 4.5, 2),
  panda: quad(2.8, 14, 48, 4.3, 2.5),
  otter: { ...quad(3.8, 13, 50, 4.2, 1.7), at: [WALK.at, TROT.at, BOUND] },
  capybara: { ...quad(4, 15, 50, 4.6, 1.7), open: 0.72 },
  hamster: quad(1.5, 8, 38, 2.7, 1.2),
  hedgehog: quad(2.1, 8, 38, 2.6, 1.1),
  dragon: quad(2.5, 14, 52, 4.5, 2.1),
  komodo: { ...quad(4.5, 13, 44, 4, 1.4), at: TROTS, open: 0.45 },
  turtle: { ...quad(3.9, 9, 40, 3.2, 1.2), at: TROTS, open: 0.5 },
  rabbit: { ...quad(2.2, 20, 60, 4.2, 2), plan: "bound", at: [BOUND, BOUND, BOUND] },
  duck: bird(1.8, 11, 38, 3.4, 1.7),
  chick: bird(1.4, 8, 32, 2.6, 1.4),
  penguin: bird(1.7, 8, 34, 2.5, 1.3),
  frog: hop(18, 64, 7),
  slime: hop(13, 54, 5),
  "paradise-bird": hop(13, 56, 5),
  snail: { ...quad(5, 9, 34, 7, 0), plan: "crawl", feet: 2, apart: 0, at: [PAIR, PAIR, PAIR], open: 0.55 },
  axolotl: air("swim"),
  jellyfish: air("float"),
  ghost: air("float"),
  owl: air("fly"),
  bee: air("fly", 0.45),
  phoenix: air("fly", 0.45),
  bot: air("float"),
  forklift: air("roll", 0.6),
  pig: { ...quad(3.1, 12, 44, 4, 1.7), at: TROTS },
  "mouse-deer": { ...quad(2.3, 16, 66, 4.6, 2.6), at: [WALK.at, TROT.at, PRONK] },
  monkey: quad(2.6, 15, 54, 5, 2),
  "sugar-glider": { ...quad(1.8, 26, 104, 4.4, 2), plan: "bound", at: [LAUNCH, LAUNCH, LAUNCH] },
  chameleon: { ...quad(3, 9, 42, 3.8, 1.6), at: TROTS, open: 0.45 },
  // It never has all four off the floor: a quicker walk is all the running it does.
  elephant: { ...quad(3.5, 18, 54, 6.4, 2.4), at: [WALK.at, WALK.at, WALK.at], open: 0.4 },
  parrot: { ...bird(1.5, 8, 30, 2.6, 1.4), soars: true },
  cassowary: bird(1.5, 20, 74, 8.4, 3.6),
  gingerbread: bird(1.9, 11, 44, 5, 2.4),
  golem: bird(2.6, 14, 50, 5.4, 2.6),
  tarsier: hop(22, 92, 13),
  cactus: hop(12, 50, 6),
  pumpkin: hop(18, 66, 9),
  bat: air("fly"),
  wayang: air("float", 0.62),
  "robot-vacuum": air("roll", 0),
  snowman: air("roll", 0.3),
  snake: air("slither", 0.3),
  crab: {
    ...quad(0, 7, 34, 4, 1.8),
    plan: "side",
    feet: 6,
    at: [TRIPOD, TRIPOD, TRIPOD],
    stand: [-6.8, 0.4, 6.8, 0.4, -8, -1.3, 8, -1.3, -6.4, -2.8, 6.4, -2.8],
  },
  octopus: {
    ...quad(0, 9, 34, 3.6, 1.6),
    plan: "side",
    feet: 6,
    at: [TRIPOD, TRIPOD, TRIPOD],
    stand: [-2, 0.6, 2, 0.6, -5.4, -0.4, 5.4, -0.4, -7.6, -2.2, 7.6, -2.2],
    soars: true,
  },
  // The second lot (drawn in `figure-pets-home.ts` and `figure-pets-zoo.ts`).
  shiba: quad(3.4, 16, 58, 5.2, 2.4),
  poodle: { ...quad(3, 15, 54, 5, 3), at: TROTS },
  persian: quad(3.2, 11, 46, 3.6, 2.2),
  siamese: quad(3.5, 18, 66, 6, 2.6),
  "guinea-pig": quad(2.4, 7, 34, 2.4, 1.7),
  lovebird: { ...bird(1.4, 6, 26, 2.1, 1.2), soars: true },
  cockatiel: { ...bird(1.4, 9, 32, 2.8, 1.5), soars: true },
  goldfish: air("float", 0.5),
  gecko: { ...quad(3.4, 10, 46, 3.4, 1.2), at: TROTS, open: 0.45 },
  ferret: { ...quad(4.6, 13, 50, 4.4, 2), at: [WALK.at, BOUND, BOUND] },
  pony: { ...quad(3.7, 19, 70, 6, 2.8), at: LOPE },
  lion: quad(3.9, 19, 66, 6, 2.4),
  tiger: quad(4.2, 19, 68, 6.2, 2.4),
  giraffe: quad(3.2, 26, 80, 8, 3),
  zebra: { ...quad(3.7, 18, 70, 5.8, 2.7), at: LOPE },
  hippo: { ...quad(4.4, 11, 44, 3.4, 2.4), at: TROTS, open: 0.45 },
  rhino: { ...quad(4.3, 15, 52, 4.6, 2.5), at: TROTS, open: 0.4 },
  bear: quad(3.8, 17, 54, 5.4, 2.8),
  gorilla: quad(3.4, 17, 54, 5.6, 2),
  orangutan: quad(2.9, 15, 50, 5.4, 2),
  kangaroo: hop(26, 100, 12),
  koala: { ...quad(2.6, 11, 44, 3.8, 1.8), at: [WALK.at, BOUND, BOUND] },
  crocodile: { ...quad(4.8, 12, 42, 4, 1.9), at: TROTS, open: 0.45 },
  flamingo: bird(1, 19, 70, 8.2, 4),
  peacock: bird(1.5, 13, 48, 4.4, 2.2),
  // Few steps, and it takes its time over each.
  sloth: { ...quad(3.2, 28, 96, 8.4, 3.4), at: [WALK.at, WALK.at, WALK.at] },
  cow: { ...quad(4, 15, 50, 5.2, 2.5), at: TROTS },
  goat: { ...quad(2.9, 15, 60, 4.8, 2.8), at: [WALK.at, TROT.at, BOUND] },
  rooster: bird(1.5, 12, 44, 4.2, 2.2),
  squirrel: { ...quad(2.2, 14, 62, 4.2, 2.8), at: [BOUND, BOUND, BOUND] },
  buffalo: { ...quad(4.3, 14, 46, 5, 2.5), at: TROTS, open: 0.4 },
  deer: { ...quad(3.2, 19, 74, 6.2, 3.4), at: [WALK.at, TROT.at, PRONK] },
  // A lope it can keep up all night.
  wolf: quad(3.9, 20, 70, 6.8, 2.4),
  // The third lot (`figure-pets-legends.ts`, `figure-pets-wonders.ts`).
  unicorn: { ...quad(3.4, 20, 74, 6.6, 3.2), at: LOPE },
  pegasus: { ...quad(3.6, 20, 72, 6.4, 3), soars: true },
  "t-rex": bird(1.9, 19, 58, 7, 2.8),
  triceratops: { ...quad(4, 14, 48, 4.6, 2.5), at: TROTS, open: 0.4 },
  kaiju: bird(2.4, 15, 48, 5.6, 2.4),
  griffin: { ...quad(3.6, 18, 64, 5.8, 2.4), soars: true },
  "nine-tailed-fox": quad(3.2, 18, 66, 5.8, 2.6),
  kraken: {
    ...quad(0, 9, 34, 3.4, 1.5),
    plan: "side",
    feet: 6,
    at: [TRIPOD, TRIPOD, TRIPOD],
    stand: [-2.4, 0.7, 2.4, 0.7, -5.6, -0.3, 5.6, -0.3, -7, -2.4, 7, -2.4],
    soars: true,
  },
  garuda: { ...bird(1.7, 11, 40, 3.8, 2), soars: true },
  barongsai: { ...quad(4.7, 14, 52, 4.8, 2.6), at: [WALK.at, TROT.at, PRONK] },
  "ondel-ondel": bird(1.9, 12, 40, 3.8, 1.5),
  butterfly: air("fly"),
  fairy: air("float", 0.6),
  ufo: air("float", 0),
  fireflies: air("float", 0.4),
  ladybug: { ...quad(2.4, 6, 30, 2.4, 1), at: TROTS, open: 0.45, soars: true },
  cloud: air("float", 0.5),
  astronaut: hop(20, 70, 10),
  pipo: bird(1.9, 11, 42, 4.4, 2.1),
  flo: bird(1.9, 11, 42, 4.4, 2.1),
  flavo: bird(1.9, 11, 42, 4.4, 2.1),
  // The cute lot (`figure-pets-cute.ts`, `figure-pets-cuddly.ts`).
  // Strolls, trots, and flat out springs along off all four at once.
  alpaca: { ...quad(2.7, 17, 62, 5.4, 3), at: [WALK.at, TROT.at, PRONK] },
  quokka: hop(15, 62, 8),
  fennec: quad(2.6, 15, 62, 4.8, 2.6),
  "seal-pup": air("roll", 0.4),
  "polar-bear": quad(3, 14, 48, 4.4, 2.6),
  pomeranian: { ...quad(2.2, 10, 40, 3, 2), at: TROTS },
  // So long it can hardly keep both ends in step.
  dachshund: { ...quad(5.4, 11, 42, 3.4, 1.7), at: [WALK.at, TROT.at, BOUND] },
  "lop-rabbit": { ...quad(2.1, 18, 56, 4, 2), plan: "bound", at: [BOUND, BOUND, BOUND] },
  chinchilla: { ...quad(1.7, 14, 54, 3.4, 1.8), plan: "bound", at: [BOUND, BOUND, BOUND] },
  beaver: { ...quad(2.8, 9, 38, 3, 1.6), at: TROTS },
  meerkat: quad(2.7, 13, 54, 4.4, 2),
  platypus: { ...quad(3.2, 9, 38, 3, 1.3), at: TROTS, open: 0.45 },
  puffin: { ...bird(1.6, 8, 32, 2.6, 1.4), soars: true },
  pangolin: { ...quad(3.2, 9, 38, 3.2, 1.5), at: TROTS, open: 0.45 },
};

const SLICE = 1 / 90;
/** Speed under which it is standing, and picks its spot. */
export const STILL = 9;
const PULL = 950;
const BRAKE = 1_250;
/** The most it runs, catching up. */
export const TOP_SPEED = WALK_SPEED * 1.75;
/** Further behind than this (a door, a lift, a jump of the clock) it is simply there. */
export const LOST = 340;

// The crumbs, every `CRUMB` units of the owner's way.
const CRUMB = 6;
const CRUMBS = 64;

export type Walker = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  /** Speed gained along its way, units a second a second, eased. */
  pull: number;
  /** The way it points: 0 right, a quarter turn toward us, half a turn left, three quarters away. */
  yaw: Spring;
  /** Strides covered, the length of this one, how much it is going (0..1) and at which gait (0..2). */
  phase: number;
  stride: number;
  go: number;
  gait: number;
  /** Per foot: from the body to it (room units), its height, and its place in the room while it stands. */
  rel: Float32Array;
  z: Float32Array;
  plant: Float32Array;
  /** Per foot in the air: how far through its swing (-1 standing), and where it left from. */
  swing: Float32Array;
  from: Float32Array;
  k0: Float32Array;
  /** The owner: last seen, how fast they go, their crumbs (a ring) and how many were ever dropped. */
  ox: number;
  oy: number;
  pace: number;
  cx: Float32Array;
  cy: Float32Array;
  crumbs: number;
  /** The crumb it has got to, and the side of the trail it keeps to. */
  got: number;
  lane: number;
  /** Going after them, and where it settles relative to them when it is not. */
  after: boolean;
  /** Wants to be somewhere else: it gets up for it. */
  eager: boolean;
  spotX: number;
  spotY: number;
  spotted: boolean;
  /** Seconds till it looks for a better spot, and seconds it has got nowhere. */
  look: number;
  stuck: number;
};

export const createWalker = (): Walker => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  speed: 0,
  pull: 0,
  yaw: spring(0),
  phase: 0,
  stride: 20,
  go: 0,
  gait: 0,
  rel: new Float32Array(FEET * 2),
  z: new Float32Array(FEET),
  plant: new Float32Array(FEET * 2),
  swing: new Float32Array(FEET).fill(-1),
  from: new Float32Array(FEET * 2),
  k0: new Float32Array(FEET),
  ox: 0,
  oy: 0,
  pace: 0,
  cx: new Float32Array(CRUMBS),
  cy: new Float32Array(CRUMBS),
  crumbs: 0,
  got: 0,
  lane: 1,
  after: false,
  eager: false,
  spotX: 0,
  spotY: 0,
  spotted: false,
  look: 0,
  stuck: 0,
});

/** What it walks among: the room's edges and furniture, and the people and pets to keep clear of. */
export type Ground = {
  walk: { minX: number; maxX: number; minY: number; maxY: number };
  blocks?: readonly WalkBlock[];
  /** Seats, tables and the like it does not settle on. */
  seats: readonly { x: number; y: number }[];
  /** Everyone in the room, x and y in turn, and how many numbers of it count. */
  others: Float32Array;
  count: number;
};

export function isFree(g: Ground, x: number, y: number): boolean {
  const { walk, blocks } = g;
  if (x < walk.minX || x > walk.maxX || y < walk.minY || y > walk.maxY) return false;
  if (blocks)
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]!;
      if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return false;
    }
  return true;
}

/** Puts it at (x, y), pointing along `yaw`, its feet under it. */
export function placeWalker(w: Walker, b: Body, x: number, y: number, yaw: number, size: number): void {
  w.x = x;
  w.y = y;
  w.vx = w.vy = w.speed = w.pull = w.go = w.gait = w.phase = 0;
  w.stride = b.walk * size;
  w.yaw.x = b.stand ? TO_US : yaw;
  w.yaw.v = 0;
  for (let i = 0; i < FEET; i++) {
    home(b, i, w.yaw.x, size);
    w.rel[i * 2] = at.x;
    w.rel[i * 2 + 1] = at.y;
    w.plant[i * 2] = x + at.x;
    w.plant[i * 2 + 1] = y + at.y;
    w.z[i] = 0;
    w.swing[i] = -1;
  }
}

/** Forgets the owner's way so far: they are at (x, y), and that is all it knows. */
export function resetTrail(w: Walker, x: number, y: number): void {
  w.ox = x;
  w.oy = y;
  w.cx[0] = x;
  w.cy[0] = y;
  w.crumbs = 1;
  w.got = 0;
  w.pace = 0;
  w.after = false;
  w.eager = false;
  w.spotted = false;
  w.stuck = 0;
}

const at = { x: 0, y: 0 };
/** Pointing straight at us, a hair to the right so its left and right never swap. */
const TO_US = Math.PI / 2 - 1e-4;
/** Where foot `i` stands under a body pointing along `yaw`, from its middle. */
export function home(b: Body, i: number, yaw: number, size: number): void {
  if (b.stand) {
    at.x = (b.stand[i * 2] ?? 0) * size;
    at.y = (b.stand[i * 2 + 1] ?? 0) * size;
    return;
  }
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const f = b.feet === 4 ? (i < 2 ? b.half : -b.half) : b.plan === "crawl" ? (i === 0 ? b.half : -b.half) : 0;
  // Which side of it, seen from above: left, right; the one nearer to us is drawn on the floor line.
  const s = b.feet === 1 || b.plan === "crawl" ? 0 : i % 2 ? 1 : -1;
  const near = s * (cos < 0 ? -1 : 1) > 0;
  const back = near || s === 0 ? 0 : Math.abs(cos);
  at.x = (cos * f - sin * s * b.apart + back * 0.6 * (cos < 0 ? -1 : 1)) * size;
  at.y = (sin * f * FLOOR - back * 1.1) * size;
}

const beside = [-1, 0, 1, 0, -0.85, 13, 0.85, 13, -1.1, -11, 1.1, -11, -1.6, 4, 1.6, 4, 0, 24] as const;

/** The best free spot beside an owner at (ox, oy) facing `side`: near the pet, off seats and other people. */
export function pickSpot(w: Walker, g: Ground | null, ox: number, oy: number, side: number, r: number): void {
  let best = Infinity;
  for (let i = 0; i < beside.length; i += 2) {
    const dx = beside[i]! * side * r;
    const dy = beside[i + 1]! - 1;
    const x = ox + dx;
    const y = oy + dy;
    let score = i * 1.6 + Math.hypot(w.x - x, (w.y - y) * 1.4) * 0.7;
    if (g) {
      if (!isFree(g, x, y)) score += 1_000;
      for (let j = 0; j < g.count; j += 2) {
        const px = g.others[j]!;
        const py = g.others[j + 1]!;
        if (Math.abs(px - ox) < 3 && Math.abs(py - oy) < 3) continue;
        const d = Math.hypot(px - x, (py - y) * 1.6);
        if (d < 26) score += (26 - d) * 5;
      }
      for (let j = 0; j < g.seats.length; j++) {
        const seat = g.seats[j]!;
        const d = Math.hypot(seat.x - x, (seat.y - y) * 1.4);
        if (d < 20) score += (20 - d) * 4;
      }
    }
    if (score < best) {
      best = score;
      w.spotX = dx;
      w.spotY = dy;
    }
  }
  w.spotted = true;
}

function dropCrumbs(w: Walker, x: number, y: number) {
  let i = (w.crumbs - 1) % CRUMBS;
  let dx = x - w.cx[i]!;
  let dy = y - w.cy[i]!;
  let d = Math.hypot(dx, dy);
  while (d >= CRUMB) {
    const nx = w.cx[i]! + (dx / d) * CRUMB;
    const ny = w.cy[i]! + (dy / d) * CRUMB;
    w.crumbs++;
    i = (w.crumbs - 1) % CRUMBS;
    w.cx[i] = nx;
    w.cy[i] = ny;
    dx = x - nx;
    dy = y - ny;
    d -= CRUMB;
  }
  if (w.got < w.crumbs - CRUMBS + 2) w.got = w.crumbs - CRUMBS + 2;
}

export type Lead = {
  /** The owner's feet. */
  x: number;
  y: number;
  /** The way they face: 1 right, -1 left. */
  side: number;
  /** How far beside them it settles, and how far behind it runs. */
  beside: number;
  heel: number;
  /** 0..1: how ready it is to go (it gets up first). */
  ready: number;
  size: number;
  ground: Ground | null;
};

/**
 * One frame after its owner: `dt` seconds. True when it lost them (a door, a lift, a teleport) and has
 * to be put down afresh.
 */
export function followOwner(w: Walker, b: Body, lead: Lead, dt: number): boolean {
  const jump = Math.hypot(lead.x - w.ox, lead.y - w.oy);
  if (jump > 90 && jump > TOP_SPEED * 2 * dt) return true;
  const n = Math.max(1, Math.ceil(dt / SLICE - 1e-6));
  const h = dt / n;
  const x0 = w.ox;
  const y0 = w.oy;
  const pace = dt > 0 ? jump / dt : 0;
  for (let i = 1; i <= n; i++) {
    const ox = lerp(x0, lead.x, i / n);
    const oy = lerp(y0, lead.y, i / n);
    dropCrumbs(w, ox, oy);
    w.pace += (Math.min(pace, TOP_SPEED) - w.pace) * (1 - Math.exp(-h * 14));
    w.ox = ox;
    w.oy = oy;
    openMost = b.open;
    faces = b.stand !== undefined;
    chase(w, lead, ox, oy, h);
    pointAndStep(w, b, lead.size, h);
  }
  return Math.hypot(lead.x - w.x, lead.y - w.y) > LOST;
}

function chase(w: Walker, lead: Lead, ox: number, oy: number, h: number) {
  const g = lead.ground;
  const away = Math.hypot(ox - w.x, oy - w.y);
  const walking = w.pace > 26;
  if (w.after ? !walking && away < lead.beside * 2.6 : walking && away > lead.beside * 1.25) {
    w.after = !w.after;
    w.spotted = false;
    if (w.after) {
      // It keeps to the side of their way that it is on.
      w.got = Math.max(w.crumbs - 6, w.crumbs - CRUMBS + 2, 0);
      const i = (w.crumbs - 1) % CRUMBS;
      const j = Math.max(0, w.crumbs - 2) % CRUMBS;
      const cross = (w.cx[i]! - w.cx[j]!) * (w.y - oy) - (w.cy[i]! - w.cy[j]!) * (w.x - ox);
      w.lane = cross < 0 ? -1 : 1;
    }
  }
  let wantX = 0;
  let wantY = 0;
  if (w.after) {
    // Along the crumbs: past the ones it is already closer to the next of.
    const last = w.crumbs - 1;
    for (let guard = 0; guard < 12 && w.got < last; guard++) {
      const a = w.got % CRUMBS;
      const c = (w.got + 1) % CRUMBS;
      const here = Math.hypot(w.cx[a]! - w.x, w.cy[a]! - w.y);
      const next = Math.hypot(w.cx[c]! - w.x, w.cy[c]! - w.y);
      if (next > here && next > 14) break;
      w.got++;
    }
    const gap = (last - w.got) * CRUMB + Math.min(away, CRUMB * 2);
    const aim = Math.min(last, w.got + 3 + Math.floor(w.speed * 0.016));
    const i = aim % CRUMBS;
    const j = Math.max(0, aim - 2) % CRUMBS;
    const tx = w.cx[i]! - w.cx[j]!;
    const ty = w.cy[i]! - w.cy[j]!;
    const tl = Math.max(1, Math.hypot(tx, ty));
    const lane = w.lane * 9;
    const dx = w.cx[i]! - (ty / tl) * lane - w.x;
    const dy = w.cy[i]! + (tx / tl) * lane * FLOOR - w.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    const speed = clamp(w.pace + (gap - lead.heel) * 3.4, 0, TOP_SPEED);
    wantX = (dx / d) * speed;
    wantY = (dy / d) * speed;
  } else {
    w.look -= h;
    const moved = w.spotted ? Math.hypot(ox + w.spotX - w.x, oy + w.spotY - w.y) : Infinity;
    if (!w.spotted || (w.look <= 0 && (moved > 14 || (g && !isFree(g, ox + w.spotX, oy + w.spotY))))) {
      pickSpot(w, g, ox, oy, lead.side, lead.beside);
      w.look = 0.7;
      w.stuck = 0;
    }
    const dx = ox + w.spotX - w.x;
    const dy = oy + w.spotY - w.y;
    const d = Math.hypot(dx, dy);
    // A shuffle of its owner on the spot is not worth getting up for.
    if (d > (w.speed > STILL ? 0.6 : 7)) {
      const speed = Math.min(d * 6.5, Math.sqrt(BRAKE * 0.9 * d), TOP_SPEED);
      wantX = (dx / d) * speed;
      wantY = (dy / d) * speed;
    }
    // Round furniture it cannot reach the spot: where it stands will do.
    if (d > 9 && w.speed < STILL) {
      w.stuck += h * lead.ready;
      if (w.stuck > 0.9 && away < lead.beside * 3) {
        w.spotX = w.x - ox;
        w.spotY = w.y - oy;
        w.stuck = 0;
        w.look = 1.5;
      }
    }
  }
  w.eager = w.after || wantX !== 0 || wantY !== 0;
  // Out from under its owner's feet.
  const ex = (w.x - ox) / 19;
  const ey = (w.y - oy) / 10;
  const e = Math.hypot(ex, ey);
  if (e < 1) {
    const push = (1 - e) * 240;
    wantX += (e > 0.02 ? ex / e : lead.side < 0 ? 1 : -1) * push;
    wantY += (e > 0.02 ? ey / e : 0) * push * 0.6;
  }
  const ax = wantX - w.vx;
  const ay = wantY - w.vy;
  const al = Math.hypot(ax, ay);
  const faster = Math.hypot(wantX, wantY) > w.speed;
  const most = (faster ? PULL * (e < 1 ? Math.max(0.8, lead.ready) : lead.ready) : BRAKE) * h;
  const k = al > most ? most / al : 1;
  const was = w.speed;
  w.vx += ax * k;
  w.vy += ay * k;
  const x = w.x + w.vx * h;
  const y = w.y + w.vy * h;
  if (!g || isFree(g, x, y) || !isFree(g, w.x, w.y)) {
    w.x = x;
    w.y = y;
  } else if (isFree(g, x, w.y)) {
    w.x = x;
    w.vy = 0;
  } else if (isFree(g, w.x, y)) {
    w.y = y;
    w.vx = 0;
  } else w.vx = w.vy = 0;
  w.speed = Math.hypot(w.vx, w.vy);
  if (w.speed < 1.2 && Math.hypot(wantX, wantY) < 4) w.vx = w.vy = w.speed = 0;
  w.pull += ((w.speed - was) / h - w.pull) * (1 - Math.exp(-h * 16));
  if (w.speed < STILL) turnTo(w, lead.side < 0 ? Math.PI : 0, 0.13, h);
  else turnTo(w, Math.atan2(w.vy / FLOOR, w.vx), lerp(0.13, 0.07, clamp01(w.speed / 200)), h);
}

/** How little it may be seen side on, set from its body before it turns. */
let openMost = 0;
/** The one turning always faces us. */
let faces = false;

/** Turns toward `want`, always through the front when it has to go about. */
function turnTo(w: Walker, want: number, time: number, h: number) {
  if (faces) {
    w.yaw.x = TO_US;
    w.yaw.v = 0;
    return;
  }
  let to = want;
  const c = Math.cos(to);
  if (Math.abs(c) < openMost) {
    // Straight up or down the room it stays a little side on, the side it was on.
    const left = Math.abs(c) > 0.12 ? c < 0 : Math.cos(w.yaw.x) < 0;
    const a = Math.acos(openMost);
    const up = Math.sin(to) < 0 ? -1 : 1;
    to = left ? Math.PI - up * a : up * a;
  }
  let d = angleDiff(w.yaw.x, to);
  if (Math.abs(d) > 2.1 && Math.sin(w.yaw.x + d / 2) < 0) d += d > 0 ? -TAU : TAU;
  smoothDamp(w.yaw, w.yaw.x + d, time, h);
  if (w.yaw.x > 60 || w.yaw.x < -60) w.yaw.x -= Math.round(w.yaw.x / TAU) * TAU;
}

/** Pulled along at `vx` for `dt` seconds beside an owner who walks on the spot (previews): pointing, stepping. */
export function towWalker(w: Walker, b: Body, vx: number, side: number, size: number, dt: number): void {
  const n = Math.max(1, Math.ceil(dt / SLICE - 1e-6));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    const was = w.speed;
    w.vx = vx;
    w.vy = 0;
    w.speed = Math.abs(vx);
    w.x += vx * h;
    w.pull += ((w.speed - was) / h - w.pull) * (1 - Math.exp(-h * 16));
    openMost = 0;
    faces = b.stand !== undefined;
    turnTo(w, (w.speed > STILL ? vx : side) < 0 ? Math.PI : 0, 0.1, h);
    pointAndStep(w, b, size, h);
  }
}

/** The share of a stride a foot stands: as long as it can reach, at most a walk's. `far` is how far it can, 0..1. */
export const downShare = (b: Body, stride: number, size: number, far = 1): number =>
  b.plan === "crawl" ? 0.5 : clamp((2 * b.reach * size * far) / stride, 0.12, WALK.down);

/** Its legs reach less up and down the room, which we see at a slant, and across its body while it turns about. */
const reachOf = (w: Walker, b: Body, cos: number, sin: number): number =>
  b.feet === 1 || b.stand
    ? 1
    : (1 - 0.4 * Math.abs(sin)) * (0.35 + 0.65 * Math.abs(cos * Math.cos(w.yaw.x) + sin * Math.sin(w.yaw.x)));

/** Its gait and feet after the body moved: `h` seconds at `w.speed`. */
export function pointAndStep(w: Walker, b: Body, size: number, h: number): void {
  openMost = b.open;
  faces = b.stand !== undefined;
  const going = w.speed > STILL;
  w.go += ((going ? smoothstep(w.speed / 70) : 0) - w.go) * (1 - Math.exp(-h * (going ? 16 : 11)));
  if (w.go < 0.003 && !going) w.go = 0;
  const pace = clamp01(w.speed / WALK_SPEED);
  w.gait += (smoothstep((pace - 0.2) / 0.25) + smoothstep((pace - 0.55) / 0.3) - w.gait) * (1 - Math.exp(-h * 9));
  w.stride = lerp(b.walk, b.run, smoothstep(pace)) * size;
  if (going) w.phase += (w.speed * h) / w.stride;
  if (w.phase > 4_096) w.phase -= 4_096;
  if (b.feet === 0) return;

  const cos = w.speed > 0 ? w.vx / w.speed : 1;
  const sin = w.speed > 0 ? w.vy / w.speed : 0;
  const down = downShare(b, w.stride, size, reachOf(w, b, cos, sin));
  const g = Math.min(1, w.gait);
  const run = Math.max(0, w.gait - 1);
  let flying = 0;
  for (let i = 0; i < b.feet; i++) if (w.swing[i]! >= 0) flying++;
  for (let i = 0; i < b.feet; i++) {
    const j = i * 2;
    home(b, i, w.yaw.x, size);
    if (going) {
      // The gaits run into each other the short way round the stride.
      const a0 = b.at[0][i]!;
      const a1 = a0 + around(b.at[1][i]! - a0);
      const a = lerp(lerp(a0, a1, g), a1 + around(b.at[2][i]! - a1), run);
      const q = w.phase - a - Math.floor(w.phase - a);
      const reach = b.lift * size * (0.35 + 0.65 * pace);
      if (q < down) {
        if (w.swing[i]! > 0.75) {
          // Down where the stride has it.
          const ahead = (down / 2 - q) * w.stride;
          w.rel[j] = at.x + cos * ahead;
          w.rel[j + 1] = at.y + sin * ahead;
          land(w, i);
        } else if (w.swing[i]! >= 0) {
          // An early step, taken out of turn: it is down as soon as it can be.
          w.swing[i] = Math.min(1, w.swing[i]! + h / 0.1);
          swingTo(w, i, at.x, at.y, reach * 0.6);
        } else {
          w.rel[j] = w.plant[j]! - w.x;
          w.rel[j + 1] = w.plant[j + 1]! - w.y;
          // Left standing by a sharp corner.
          if (b.feet > 1 && Math.hypot(w.rel[j]! - at.x, w.rel[j + 1]! - at.y) > (b.reach + 3.5) * size) leave(w, i, 0);
        }
      } else {
        const k = (q - down) / (1 - down);
        if (w.swing[i]! < 0) {
          if (k > 0.8) {
            // The change of gait left it this step too late to take: it stands, and goes with the next one.
            w.rel[j] = w.plant[j]! - w.x;
            w.rel[j + 1] = w.plant[j + 1]! - w.y;
            continue;
          }
          leave(w, i, k);
        }
        w.swing[i] = Math.max(w.swing[i]!, clamp01((k - w.k0[i]!) / (1 - w.k0[i]!)));
        const ahead = (down / 2) * w.stride;
        swingTo(w, i, at.x + cos * ahead, at.y + sin * ahead, reach);
      }
      continue;
    }
    // Come to rest: feet still up come down under it, then any left out of place step in, two at most.
    if (w.swing[i]! >= 0) {
      w.swing[i] = Math.min(1, w.swing[i]! + h / 0.17);
      swingTo(w, i, at.x, at.y, b.lift * size * (b.feet === 1 ? 0.4 : 0.42));
      if (w.swing[i]! >= 1) {
        land(w, i);
        flying--;
      }
    } else {
      w.rel[j] = w.plant[j]! - w.x;
      w.rel[j + 1] = w.plant[j + 1]! - w.y;
      const off = Math.hypot(w.rel[j]! - at.x, w.rel[j + 1]! - at.y);
      const partner =
        b.feet === 4 ? w.swing[i ^ 1]! >= 0 || w.swing[(i + 2) % 4]! >= 0 : b.feet === 6 ? flying > 2 : flying > 0;
      if (off > 1.1 * size && !partner) {
        leave(w, i, 0);
        flying++;
      }
    }
  }
}

const around = (d: number): number => d - Math.round(d);

function leave(w: Walker, i: number, k: number) {
  w.swing[i] = 0;
  w.k0[i] = k > 0.92 ? 0.92 : k;
  w.from[i * 2] = w.rel[i * 2]!;
  w.from[i * 2 + 1] = w.rel[i * 2 + 1]!;
}

function land(w: Walker, i: number) {
  w.swing[i] = -1;
  w.z[i] = 0;
  w.plant[i * 2] = w.x + w.rel[i * 2]!;
  w.plant[i * 2 + 1] = w.y + w.rel[i * 2 + 1]!;
}

function swingTo(w: Walker, i: number, x: number, y: number, lift: number) {
  const s = w.swing[i]!;
  const k = easeInOutSine(s);
  w.rel[i * 2] = lerp(w.from[i * 2]!, x, k);
  w.rel[i * 2 + 1] = lerp(w.from[i * 2 + 1]!, y, k);
  w.z[i] = Math.sin(s * Math.PI) * lift;
}
