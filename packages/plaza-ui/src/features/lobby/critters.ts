import type { LobbyRoomDef } from "@plaza/contracts";
import { hashSeed, rand } from "./pets";
import { critterShelter, currentWeather } from "./weather";

/**
 * Ambient critters for the garden and the cafe's fish tank: birds, butterflies, bees, squirrels,
 * pond fish, frogs, ducks and tank fish. They are decoration: nobody syncs them and nothing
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

const FEEDER_SPOTS: readonly Pt[] = [
  { x: 480, y: 147 },
  { x: 461, y: 214 },
  { x: 499, y: 214 },
  { x: 480, y: 221 },
];
const BIRD_COUNT = 6;
const BIRD_SEG_MS = 25_000;
const BIRD_SPOOK_R = 70;
const FEED_BIRDS_MS = 20_000;
const FEED_POND_MS = 8000;
/** Where birds sit: bench backs, tree canopies, the hedge top (approximate: art may move a pixel). */
const PERCHES: readonly Pt[] = [
  { x: 710, y: 346 },
  { x: 810, y: 346 },
  { x: 710, y: 640 },
  { x: 810, y: 640 },
  { x: 198, y: 158 },
  { x: 434, y: 158 },
  { x: 984, y: 68 },
  { x: 170, y: 702 },
  { x: 1262, y: 402 },
  { x: 600, y: 70 },
];

const FROG_SPOOK_R = 60;
const SQUIRREL_SPOOK_R = 80;
const SQUIRREL_SPEED = 120; // units per second

const SQUIRRELS: readonly { trunks: readonly Pt[]; seg: number }[] = [
  {
    trunks: [
      { x: 237, y: 234 },
      { x: 421, y: 234 },
      { x: 157, y: 778 },
    ],
    seg: 9000,
  },
  {
    trunks: [
      { x: 1017, y: 144 },
      { x: 1297, y: 478 },
    ],
    seg: 11_000,
  },
];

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
// Closed paths for fish and ducks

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

const DUCK_LOOPS: readonly Loop[] = [
  { cx: 745, cy: 485, ax: 115, ay: 42, w: TAU / 55_000, p: 0.4, q: 1.1, fy: 1 },
  { cx: 780, cy: 495, ax: 105, ay: 38, w: -TAU / 62_000, p: 3.1, q: 0.2, fy: 1 },
];

const TANK = { x: 900, y: 500, w: 80, h: 54, inset: 6 };
const TANK_BOX = {
  minX: TANK.x + TANK.inset + 3,
  maxX: TANK.x + TANK.w - TANK.inset - 3,
  minY: TANK.y + TANK.inset + 3,
  maxY: TANK.y + TANK.h - TANK.inset - 2,
};
const TANK_LOOPS: readonly Loop[] = Array.from({ length: 5 }, (_, i) => ({
  cx: 940 + (rnd(i, 1, 1) - 0.5) * 8,
  cy: 528 + (rnd(i, 1, 2) - 0.5) * 6,
  ax: 20 + rnd(i, 1, 3) * 8,
  ay: 7 + rnd(i, 1, 4) * 5,
  w: (i % 2 === 0 ? 1 : -1) * (TAU / (9000 + rnd(i, 1, 5) * 7000)),
  p: rnd(i, 1, 6) * TAU,
  q: rnd(i, 1, 7) * TAU,
  fy: 2,
}));

const out: Pt = { x: 0, y: 0 };

function loopAt(l: Loop, t: number, to: Pt) {
  to.x = l.cx + l.ax * Math.sin(l.w * t + l.p);
  to.y = l.cy + l.ay * Math.sin(l.fy * l.w * t + l.q);
}

/** Pushes a point out of every lily pad, so nothing swims through a leaf. */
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

const BIRD_PERCHED = 0;
const BIRD_FLEE = 1;
const BIRD_AWAY = 2;
const BIRD_FLY = 3;
type Bird = {
  mode: number;
  /** The perch it sits on (or flies to, while `mode` is FLY). Indexes PERCHES, then FEEDER_SPOTS. */
  cur: number;
  fled: number;
  to: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t0: number;
  dur: number;
  returnAt: number;
  spook: number;
  x: number;
  y: number;
  face: number;
  peck: boolean;
};

const FROG_PAD = 0;
const FROG_LEAP = 1;
const FROG_UNDER = 2;
const FROG_BACK = 3;
type Frog = { mode: number; t0: number; until: number; sx: number; sy: number; x: number; y: number; puff: boolean };

type Squirrel = { x: number; y: number; hide: number; moving: boolean; face: number };
type Duck = Swimmer & { spook: number; extra: number };
type Flyer = { x: number; y: number };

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
};

type Cafe = {
  stamp: number;
  still: boolean;
  fish: Swimmer[];
  feedAt: number;
  pelletX: number[];
};

let garden: Garden | null = null;
let cafe: Cafe | null = null;
const NEVER = -1e15;

const swimmers = (n: number): Swimmer[] => Array.from({ length: n }, () => ({ x: 0, y: 0, hx: 1, hy: 0 }));

function newGarden(): Garden {
  return {
    stamp: NEVER,
    still: false,
    fish: swimmers(FISH_LOOPS.length),
    ducks: DUCK_LOOPS.map(() => ({ x: 0, y: 0, hx: 1, hy: 0, spook: 0, extra: 0 })),
    frogs: [0, 1].map(() => ({ mode: FROG_PAD, t0: 0, until: 0, sx: 0, sy: 0, x: 0, y: 0, puff: false })),
    squirrels: SQUIRRELS.map(() => ({ x: 0, y: 0, hide: 0, moving: false, face: 1 })),
    birds: Array.from({ length: BIRD_COUNT }, () => ({
      mode: BIRD_PERCHED,
      cur: -1,
      fled: -1,
      to: 0,
      fromX: 0,
      fromY: 0,
      toX: 0,
      toY: 0,
      t0: 0,
      dur: 1,
      returnAt: 0,
      spook: 0,
      x: 0,
      y: 0,
      face: 1,
      peck: false,
    })),
    butterflies: Array.from({ length: 4 }, () => ({ x: 0, y: 0 })),
    bees: Array.from({ length: 5 }, () => ({ x: 0, y: 0 })),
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
  };
}

const newCafe = (): Cafe => ({
  stamp: NEVER,
  still: false,
  fish: swimmers(TANK_LOOPS.length),
  feedAt: NEVER,
  pelletX: [926, 940, 954],
});

/** For tests: drops all state. */
export function resetCritters(): void {
  garden = null;
  cafe = null;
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

/** Pellets on the cafe tank's water; its fish rise to eat. */
export function feedTank(now: number): void {
  (cafe ??= newCafe()).feedAt = now;
}

/** Seed on the bird feeder: birds fly in and perch/peck around it for ~20 s. */
export function feedBirds(now: number): void {
  (garden ??= newGarden()).feederUntil = now + FEED_BIRDS_MS;
}

const TANK_FEED_MS = 6000;

// ---------------------------------------------------------------------------------------------
// Garden step

/** Perch index for bird `i` in time slot `k`, or its feeder spot while the seed lasts. */
function wantedPerch(g: Garden, i: number, now: number): number {
  if (now < g.feederUntil && i < FEEDER_SPOTS.length) return PERCHES.length + i;
  return Math.floor(rnd(i, Math.floor(now / BIRD_SEG_MS), 11) * PERCHES.length);
}

/** Writes a perch's spot into `out`; birds sharing a perch sit a few units apart. */
function perchXY(idx: number, i: number, to: Pt) {
  if (idx < PERCHES.length) {
    const p = PERCHES[idx]!;
    to.x = p.x + ((i % 3) - 1) * 6;
    to.y = p.y;
  } else {
    const p = FEEDER_SPOTS[idx - PERCHES.length]!;
    to.x = p.x;
    to.y = p.y;
  }
}

function flyTo(b: Bird, i: number, idx: number, now: number, mode: number) {
  perchXY(idx, i, out);
  b.mode = mode;
  b.to = idx;
  b.fromX = b.x;
  b.fromY = b.y;
  b.toX = out.x;
  b.toY = out.y;
  b.t0 = now;
  const dist = Math.hypot(b.toX - b.fromX, b.toY - b.fromY);
  b.dur = clamp(600 + dist * 3, 700, 2600);
}

function stepBird(g: Garden, b: Bird, i: number, frame: CritterFrame, dt: number) {
  const { now, people } = frame;
  if (frame.reducedMotion) {
    b.mode = BIRD_PERCHED;
    b.cur = Math.floor(rnd(i, 0, 11) * PERCHES.length);
    b.spook = 0;
    b.peck = false;
    perchXY(b.cur, i, out);
    b.x = out.x;
    b.y = out.y;
    return;
  }
  if (b.cur < 0) {
    b.cur = wantedPerch(g, i, now);
    b.face = rnd(i, 0, 4) > 0.5 ? 1 : -1;
  }
  if (b.mode === BIRD_PERCHED) {
    perchXY(b.cur, i, out);
    // A hop every ~2.6 s: a sideways shuffle with a little arc; a peck every ~1.9 s.
    const hopLen = 2600;
    const cyc = Math.floor((now + i * 1370) / hopLen);
    const hp = now + i * 1370 - cyc * hopLen;
    const mix = hp < 260 ? hp / 260 : 1;
    const ox = lerp((rnd(i, cyc - 1, 2) - 0.5) * 8, (rnd(i, cyc, 2) - 0.5) * 8, mix);
    b.x = out.x + ox;
    b.y = out.y - (hp < 260 ? 3 * Math.sin((Math.PI * hp) / 260) : 0);
    if (hp < 260) b.face = rnd(i, cyc, 4) > 0.5 ? 1 : -1;
    b.peck = (now + i * 911) % 1900 < 280;
    const d = nearestPerson(people, b.x, b.y);
    b.spook = ease(b.spook, d < BIRD_SPOOK_R, dt, 400, 4000);
    if (b.spook >= 1) {
      // Take off away from whoever scared it, up and out; come back after a while elsewhere.
      b.mode = BIRD_FLEE;
      b.fled = b.cur;
      b.fromX = b.x;
      b.fromY = b.y;
      b.toX = b.x + near.dx * 240;
      b.toY = b.y + near.dy * 80 - 170;
      b.t0 = now;
      b.dur = 1100;
      b.face = near.dx >= 0 ? 1 : -1;
      b.returnAt = now + 6000 + rnd(i, Math.floor(now / 1000), 12) * 5000;
      b.spook = 0;
      return;
    }
    const want = wantedPerch(g, i, now);
    if (want !== b.cur && b.spook < 0.05) flyTo(b, i, want, now, BIRD_FLY);
    return;
  }
  if (b.mode === BIRD_AWAY) {
    b.x = b.toX;
    b.y = b.toY;
    if (now >= b.returnAt) {
      const want = wantedPerch(g, i, now);
      // Not the perch it fled from: a different one, so the return reads as a fresh visit.
      const idx =
        want === b.fled
          ? (want + 1 + Math.floor(rnd(i, Math.floor(now / BIRD_SEG_MS), 13) * (PERCHES.length - 1))) % PERCHES.length
          : want;
      flyTo(b, i, idx, now, BIRD_FLY);
    }
    return;
  }
  const p = clamp((now - b.t0) / b.dur, 0, 1);
  const e = smooth(p);
  b.x = lerp(b.fromX, b.toX, e);
  b.y = lerp(b.fromY, b.toY, e) - Math.sin(Math.PI * p) * (b.mode === BIRD_FLEE ? 18 : 14);
  b.face = b.toX >= b.fromX ? 1 : -1;
  if (p >= 1) {
    if (b.mode === BIRD_FLEE) {
      b.mode = BIRD_AWAY;
    } else {
      b.mode = BIRD_PERCHED;
      b.cur = b.to;
      b.spook = 0;
    }
  }
}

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

function squirrelBase(i: number, now: number, to: Squirrel) {
  const def = SQUIRRELS[i]!;
  const n = def.trunks.length;
  const k = Math.floor(now / def.seg);
  const from = def.trunks[k % n]!;
  const dest = def.trunks[(k + 1) % n]!;
  const local = now - k * def.seg;
  const delay = 400 + rnd(i, k, 14) * 2500;
  const dist = Math.hypot(dest.x - from.x, dest.y - from.y);
  const dur = (dist / SQUIRREL_SPEED) * 1000;
  const f = clamp((local - delay) / dur, 0, 1);
  to.x = lerp(from.x, dest.x, f);
  to.y = lerp(from.y, dest.y, f);
  to.moving = f > 0 && f < 1;
  to.face = dest.x >= from.x ? 1 : -1;
}

function stepGarden(g: Garden, frame: CritterFrame, dt: number) {
  const { now, people } = frame;
  const still = frame.reducedMotion;
  const t = still ? 0 : now;
  g.still = still;
  g.stamp = now;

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
    avoidPads(out);
    clampPond(out, 0);
    s.x = out.x;
    s.y = out.y;
  }
  if (feeding && now >= g.nextRipple) {
    const p = g.pellets[Math.floor(now / 650) % g.pellets.length]!;
    addRipple(g, p.x + (rnd(0, Math.floor(now / 650), 15) - 0.5) * 8, p.y, now);
    g.nextRipple = now + 650;
  }

  // Ducks: slow loops; people near one make it paddle faster (its phase runs ahead).
  for (let i = 0; i < g.ducks.length; i++) {
    const d = g.ducks[i]!;
    if (still) {
      d.spook = 0;
      d.extra = 0;
    } else {
      d.spook = ease(d.spook, nearestPerson(people, d.x, d.y) < 100, dt, 400, 4000);
      d.extra += dt * d.spook * 3;
    }
    loopAt(DUCK_LOOPS[i]!, t + d.extra, pathA);
    loopAt(DUCK_LOOPS[i]!, t + d.extra + 200, pathB);
    avoidPads(pathA);
    avoidPads(pathB);
    clampPond(pathA, 6);
    clampPond(pathB, 6);
    placeSwimmer(d, pathA, pathB, null, 0);
  }

  // Frogs: sit on a pad until someone comes close, hop in, stay under ~10 s, hop back.
  for (let i = 0; i < g.frogs.length; i++) {
    const f = g.frogs[i]!;
    const pad = PADS[i]!;
    const px = pad.x + 11;
    const py = pad.y + 6;
    if (still) {
      f.mode = FROG_PAD;
    }
    const d = nearestPerson(people, px, py);
    if (f.mode === FROG_PAD) {
      f.x = px;
      f.y = py;
      f.puff = !still && (now + i * 1300) % 3300 < 250;
      if (!still && d < FROG_SPOOK_R) {
        f.mode = FROG_LEAP;
        f.t0 = now;
        // Hop away from whoever came close, into open water beside the pad.
        f.sx = clamp(px + near.dx * 18, POND.minX + 6, POND.maxX - 6);
        f.sy = clamp(py + near.dy * 14, POND.minY + 6, POND.maxY - 6);
      }
    } else if (f.mode === FROG_LEAP) {
      const p = clamp((now - f.t0) / 380, 0, 1);
      f.x = lerp(px, f.sx, p);
      f.y = lerp(py, f.sy, p) - Math.sin(Math.PI * p) * 8;
      if (p >= 1) {
        addRipple(g, f.sx, f.sy, now);
        addRipple(g, f.sx, f.sy, now + 160);
        f.mode = FROG_UNDER;
        f.until = now + 8000 + rnd(i, Math.floor(now / 1000), 9) * 4000;
      }
    } else if (f.mode === FROG_UNDER) {
      f.x = f.sx;
      f.y = f.sy;
      // Only surface once the coast is clear of the pad.
      if (now >= f.until && d >= FROG_SPOOK_R + 20) {
        f.mode = FROG_BACK;
        f.t0 = now;
      }
    } else {
      const p = clamp((now - f.t0) / 450, 0, 1);
      f.x = lerp(f.sx, px, p);
      f.y = lerp(f.sy, py, p) - Math.sin(Math.PI * p) * 8;
      if (p >= 1) {
        addRipple(g, px, py + 4, now);
        f.mode = FROG_PAD;
      }
    }
  }

  // Squirrels: baseline run between trunks, scampering up the nearest trunk when spooked.
  for (let i = 0; i < g.squirrels.length; i++) {
    const s = g.squirrels[i]!;
    squirrelBase(i, t, s);
    if (still) {
      s.hide = 0;
      s.moving = false;
      continue;
    }
    s.hide = ease(s.hide, nearestPerson(people, s.x, s.y) < SQUIRREL_SPOOK_R, dt, 400, 5000);
    if (s.hide > 0) {
      const trunks = SQUIRRELS[i]!.trunks;
      let best = trunks[0]!;
      let bd = Infinity;
      for (let j = 0; j < trunks.length; j++) {
        const d = Math.hypot(trunks[j]!.x - s.x, trunks[j]!.y - s.y);
        if (d < bd) {
          bd = d;
          best = trunks[j]!;
        }
      }
      const e = smooth(s.hide);
      s.x = lerp(s.x, best.x - 4, e);
      s.y = lerp(s.y, best.y - 40, e);
      s.moving = s.moving || e > 0.05;
    }
  }

  // Birds.
  for (let i = 0; i < g.birds.length; i++) stepBird(g, g.birds[i]!, i, frame, dt);

  // Butterflies: slow wide drifts back and forth above the flower beds.
  for (let i = 0; i < g.butterflies.length; i++) {
    const b = g.butterflies[i]!;
    const w = TAU / (42_000 + rnd(i, 2, 1) * 30_000);
    const wy = TAU / (6000 + rnd(i, 2, 2) * 4000);
    b.x = 730 + 290 * Math.sin(w * t * (i % 2 === 0 ? 1 : -1) + rnd(i, 2, 3) * TAU);
    b.y = 782 + 24 * Math.sin(wy * t + rnd(i, 2, 4) * TAU) + 6 * Math.sin(t / 310 + i);
  }

  // Bees: hover over one flower, jitter, then buzz to the next.
  for (let i = 0; i < g.bees.length; i++) {
    const b = g.bees[i]!;
    const seg = 3500 + i * 400;
    const k = Math.floor(t / seg);
    const a = FLOWERS[Math.floor(rnd(i, k - 1, 16) * FLOWERS.length)]!;
    const c = FLOWERS[Math.floor(rnd(i, k, 16) * FLOWERS.length)]!;
    const e = smooth((t - k * seg) / 700);
    const jit = still ? 0 : 1;
    b.x = lerp(a.x, c.x, e) + jit * (3.5 * Math.sin(t * 0.021 + i * 2.1) + 1.5 * Math.sin(t * 0.047 + i));
    b.y = lerp(a.y, c.y, e) - 6 + jit * (2.5 * Math.cos(t * 0.027 + i * 1.3) + 1.2 * Math.sin(t * 0.053 + i * 2));
  }
}

// ---------------------------------------------------------------------------------------------
// Cafe step

function stepCafe(c: Cafe, frame: CritterFrame) {
  const { now } = frame;
  const still = frame.reducedMotion;
  const t = still ? 0 : now;
  c.still = still;
  c.stamp = now;
  const age = now - c.feedAt;
  const feeding = !still && age >= 0 && age <= TANK_FEED_MS;
  const swarm = feeding ? Math.min(smooth(age / 900), smooth((TANK_FEED_MS - age) / 1500)) : 0;
  for (let i = 0; i < c.fish.length; i++) {
    loopAt(TANK_LOOPS[i]!, t, pathA);
    loopAt(TANK_LOOPS[i]!, t + 120, pathB);
    let target: Pt | null = null;
    if (swarm > 0) {
      tgt.x = c.pelletX[i % c.pelletX.length]! + (i - 2) * 2 + 2 * Math.sin(now / 200 + i);
      tgt.y = TANK_BOX.minY + 1 + 1.5 * Math.sin(now / 240 + i * 2);
      target = tgt;
    }
    const s = c.fish[i]!;
    placeSwimmer(s, pathA, pathB, target, swarm);
    s.x = clamp(s.x, TANK_BOX.minX, TANK_BOX.maxX);
    s.y = clamp(s.y, TANK_BOX.minY, TANK_BOX.maxY);
  }
}

/** Steps the critters of `frame.room` (spooking, feeding) and keeps per-room state. Cheap no-op for rooms without critters. */
export function stepCritters(frame: CritterFrame): void {
  const id = frame.room.id;
  const dt = clamp(frame.dtMs, 0, MAX_DT);
  if (id === "garden") stepGarden((garden ??= newGarden()), frame, dt);
  else if (id === "cafe") stepCafe((cafe ??= newCafe()), frame);
}

/** Draw before anyone stepped this frame (or stepped another time): paint from a zero-length step. */
function primed(frame: CritterFrame): Garden | Cafe | null {
  const id = frame.room.id;
  if (id === "garden") {
    const g = (garden ??= newGarden());
    if (g.stamp !== frame.now || g.still !== frame.reducedMotion) stepGarden(g, frame, 0);
    return g;
  }
  if (id === "cafe") {
    const c = (cafe ??= newCafe());
    if (c.stamp !== frame.now || c.still !== frame.reducedMotion) stepCafe(c, frame);
    return c;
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

/** A soft contact shadow under a critter on the ground. */
const shadow = (ctx: Ctx, x: number, y: number, rx: number) => oval(ctx, x, y, rx, rx * 0.32, "rgba(20,16,30,0.18)");

const KOI: readonly (readonly [string, string])[] = [
  ["#f08a24", "#fff4e0"],
  ["#f4efe6", "#e0592a"],
  ["#f08a24", "#f4efe6"],
  ["#fff4e0", "#f08a24"],
  ["#e0592a", "#f4efe6"],
];
const TROPICAL: readonly (readonly [string, string])[] = [
  ["#ffd23f", "#f08a24"],
  ["#ff5d8f", "#ffd1e0"],
  ["#3ec1d3", "#1c6f86"],
  ["#ff8c42", "#fff4e0"],
  ["#7b5cff", "#c9bcff"],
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
function drawFish(ctx: Ctx, s: Swimmer, colours: readonly [string, string], beat: number, koi: boolean) {
  const [body, patch] = colours;
  const len = koi ? 8 : 5.5;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.hy, s.hx) + beat * 0.25);
  if (koi) ctx.globalAlpha = 0.88;
  // Tail, swinging the other way to the head.
  ctx.save();
  ctx.translate(-len * 0.45, 0);
  ctx.rotate(-beat);
  ctx.fillStyle = patch;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-len * 0.35, -len * 0.3, -len * 0.45, -len * 0.28);
  ctx.quadraticCurveTo(-len * 0.3, 0, -len * 0.45, len * 0.28);
  ctx.quadraticCurveTo(-len * 0.35, len * 0.3, 0, 0);
  ctx.fill();
  ctx.restore();
  oval(ctx, 0, 0, len * 0.5, len * 0.2, body);
  oval(ctx, len * 0.05, -len * 0.04, len * 0.2, len * 0.1, patch);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawDuck(ctx: Ctx, d: Duck, i: number, now: number, still: boolean) {
  const f = d.hx >= 0 ? 1 : -1;
  const bob = still ? 0 : Math.sin(now / 700 + i * 2) * 0.6;
  const x = d.x;
  const y = d.y + bob;
  const colour = i === 0 ? "#8b7355" : "#a98f6c";
  // A wake fanning out behind.
  if (!still) {
    ctx.strokeStyle = "rgba(220,238,250,0.55)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x - f * 6, y + 2);
    ctx.lineTo(x - f * 13, y - 1 + Math.sin(now / 300) * 0.5);
    ctx.moveTo(x - f * 6, y + 2.5);
    ctx.lineTo(x - f * 13, y + 5 - Math.sin(now / 300) * 0.5);
    ctx.stroke();
  }
  oval(ctx, x, y, 6, 3.4, colour);
  oval(ctx, x + f * 0.5, y + 1.4, 4.6, 1.5, "#d8cba8");
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x - f * 4.5, y - 1.5);
  ctx.lineTo(x - f * 8, y - 3.5);
  ctx.lineTo(x - f * 5.5, y + 1);
  ctx.fill();
  dot(ctx, x + f * 4.6, y - 4, 2.4, "#2e7d4f");
  oval(ctx, x + f * 7.4, y - 3.6, 1.6, 0.8, "#f2a93b");
  dot(ctx, x + f * 5.4, y - 4.6, 0.55, "#1d1a1c");
}

function drawFrog(ctx: Ctx, f: Frog, now: number) {
  const leaping = f.mode === FROG_LEAP || f.mode === FROG_BACK;
  const x = f.x;
  const y = f.y;
  if (!leaping) shadow(ctx, x, y + 0.5, 4);
  oval(ctx, x, y - (leaping ? 2 : 1.4), leaping ? 4.2 : 3.6, leaping ? 1.6 : 2.2, "#4caf50");
  oval(ctx, x, y - (leaping ? 1.2 : 0.4), 2.4, 0.8, "#b6e3a0");
  dot(ctx, x - 2.2, y - 3.4, 1.1, "#5cc060");
  dot(ctx, x + 2.2, y - 3.4, 1.1, "#5cc060");
  dot(ctx, x - 2.2, y - 3.5, 0.5, "#1d1a1c");
  dot(ctx, x + 2.2, y - 3.5, 0.5, "#1d1a1c");
  if (f.puff) oval(ctx, x, y + 0.4, 1.4 + Math.abs(Math.sin(now / 160)) * 0.8, 1.1, "#e8f6c8");
}

function drawSquirrel(ctx: Ctx, s: Squirrel, anim: number) {
  if (s.hide > 0.92) return;
  const f = s.face;
  const hop = s.moving ? Math.abs(Math.sin(anim / 75)) * 2.2 : 0;
  const x = s.x;
  const y = s.y - hop;
  shadow(ctx, s.x, s.y + 1, 4.5 - hop * 0.6);
  // The bushy tail curls up behind and flicks while it sits.
  const flick = s.moving ? Math.sin(anim / 75) * 0.15 : Math.max(0, Math.sin(anim / 260)) ** 6 * 0.5;
  ctx.strokeStyle = "#c98a52";
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - f * 3, y - 1);
  ctx.quadraticCurveTo(x - f * 8, y - 3, x - f * (6 + flick * 4), y - 8 - flick * 2);
  ctx.stroke();
  ctx.strokeStyle = "#e8b98a";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - f * 7, y - 5);
  ctx.lineTo(x - f * (6 + flick * 4), y - 8 - flick * 2);
  ctx.stroke();
  oval(ctx, x, y - 1.5, 3.8, 2.5, "#a8683a");
  oval(ctx, x + f * 0.5, y - 0.6, 2.4, 1.3, "#d9b38a");
  dot(ctx, x + f * 4, y - 3.6, 2, "#a8683a");
  dot(ctx, x + f * 3.4, y - 5.4, 0.8, "#7a4a28");
  dot(ctx, x + f * 4.8, y - 3.9, 0.5, "#1d1a1c");
}

const BIRD_COLOURS: readonly (readonly [string, string, string])[] = [
  ["#8a6a4a", "#d9c7a3", "#5c4630"],
  ["#7a8a96", "#c8553d", "#4c5a66"],
  ["#4b7fc4", "#f2d85a", "#2e4f82"],
  ["#8a6a4a", "#d9c7a3", "#5c4630"],
  ["#6e6a63", "#e9e4d8", "#3f3c37"],
  ["#4b7fc4", "#f2d85a", "#2e4f82"],
];

/** A perched bird's little hop now and then, in units up. Exported for tests. */
export function birdHop(i: number, now: number, still: boolean): number {
  if (still) return 0;
  const k = (now / 2300 + i * 0.37) % 1;
  return k < 0.12 ? Math.sin((k / 0.12) * Math.PI) * 2.5 : 0;
}

function drawBird(ctx: Ctx, b: Bird, i: number, anim: number, still: boolean) {
  if (b.mode === BIRD_AWAY) return;
  const [body, belly, wing] = BIRD_COLOURS[i % BIRD_COLOURS.length]!;
  const f = b.face;
  const x = b.x;
  if (b.mode === BIRD_FLEE || b.mode === BIRD_FLY) {
    const y = b.y;
    // Wings beat from high to low on a smooth curve.
    const flap = still ? 0.4 : Math.sin(anim / 55 + i);
    oval(ctx, x, y - 0.5, 3.6, 1.8, body);
    oval(ctx, x + f * 0.4, y + 0.3, 2.4, 0.9, belly);
    dot(ctx, x + f * 3.6, y - 1.6, 1.5, body);
    oval(ctx, x + f * 5.2, y - 1.4, 0.9, 0.45, "#f2a93b");
    ctx.fillStyle = wing;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x - 1.5, y - 1);
      ctx.quadraticCurveTo(x + side * 1.5 - 1, y - 1 - flap * 6, x + side * 5, y - 1 - flap * 5);
      ctx.quadraticCurveTo(x + side * 1.5, y - 1 - flap * 2, x + 1.5, y - 1);
      ctx.fill();
    }
    return;
  }
  // Perched: feet at (x, y). It hops now and then; alert birds stretch up; pecking dips the head.
  const hop = b.peck ? 0 : birdHop(i, anim, still);
  const y = b.y - hop;
  const alert = b.spook > 0.5 ? 1.2 : 0;
  const dip = b.peck ? 2 + Math.sin(anim / 90) : 0;
  if (hop < 0.5) shadow(ctx, x, b.y, 3);
  ctx.strokeStyle = wing;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - f * 2.5, y - 3.5);
  ctx.lineTo(x - f * 6, y - 3.8 - alert * 0.5);
  ctx.stroke();
  oval(ctx, x, y - 3.4, 3.4, 2.6, body);
  oval(ctx, x + f * 0.6, y - 2.4, 2.2, 1.5, belly);
  oval(ctx, x - f * 0.8, y - 3.8, 2.2, 1.4, wing, -0.3 * f);
  const hx = x + f * 2.8;
  const hy = y - 6.2 + dip - alert;
  dot(ctx, hx, hy, 1.9, body);
  oval(ctx, hx + f * 2.1, hy + 0.3, 1, 0.5, "#f2a93b");
  dot(ctx, hx + f * 0.8, hy - 0.4, 0.5, "#1d1a1c");
  ctx.fillStyle = "#5a4632";
  ctx.fillRect(x - 1.2, y - 1, 0.7, 1 + hop);
  ctx.fillRect(x + 0.6, y - 1, 0.7, 1 + hop);
}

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
  out.dx = Math.sin(now / 260 + i * 1.7) * 2.2 + Math.sin(now / 97 + i) * 0.7;
  out.dy = Math.sin(now / 190 + i * 2.3) * 1.8 - Math.abs(Math.sin(now / 80 + i)) * 1.2;
  out.open = 0.15 + 0.85 * Math.abs(Math.cos(now / 80 + i * 1.1));
  return out;
}
const flut = { dx: 0, dy: 0, open: 1 };

function drawButterfly(ctx: Ctx, b: Flyer, i: number, anim: number, still: boolean) {
  const colour = WING_COLOURS[i % WING_COLOURS.length]!;
  flutter(i, anim, still, flut);
  const x = b.x + flut.dx;
  const y = b.y + flut.dy;
  const o = flut.open;
  oval(ctx, x - 2 * o, y - 1.2, 2.2 * o + 0.3, 1.9, colour, -0.4);
  oval(ctx, x + 2 * o, y - 1.2, 2.2 * o + 0.3, 1.9, colour, 0.4);
  oval(ctx, x - 1.4 * o, y + 1, 1.4 * o + 0.3, 1.2, colour, 0.3);
  oval(ctx, x + 1.4 * o, y + 1, 1.4 * o + 0.3, 1.2, colour, -0.3);
  oval(ctx, x, y, 0.5, 1.9, "#3a2a20");
}

function drawBee(ctx: Ctx, b: Flyer, anim: number, still: boolean) {
  const buzz = still ? 0 : Math.sin(anim / 23) * 0.6;
  const x = b.x;
  const y = b.y + buzz;
  ctx.fillStyle = "rgba(232,244,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(x - 0.8, y - 2.2, 1.5, still ? 1 : 0.6 + Math.abs(Math.sin(anim / 9)) * 0.8, -0.4, 0, TAU);
  ctx.ellipse(x + 0.8, y - 2.2, 1.5, still ? 1 : 0.6 + Math.abs(Math.cos(anim / 9)) * 0.8, 0.4, 0, TAU);
  ctx.fill();
  oval(ctx, x, y, 2.3, 1.6, "#f2c230");
  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(x - 0.4, y - 1.5, 0.9, 3);
  dot(ctx, x + 2, y, 0.7, "#2a2a2a");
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

/** Ground and water critters (pond fish, ripples, pellets, frogs, ducks, squirrels, tank fish): drawn before people. */
export function drawCrittersBelow(ctx: Ctx, frame: CritterFrame): void {
  const s = primed(frame);
  if (!s) return;
  const { now } = frame;
  if (frame.room.id === "garden") {
    const g = s as Garden;
    const anim = g.still ? 0 : now;
    for (let i = 0; i < g.fish.length; i++)
      drawFish(ctx, g.fish[i]!, KOI[i % KOI.length]!, finBeat(i, now, true, g.still), true);
    const feedAge = now - g.pondFeedAt;
    if (!g.still && feedAge >= 0 && feedAge <= FEED_POND_MS) {
      // Pellets float, shrink as the koi nibble them, and are gone when the food runs out.
      const size = feedAge > FEED_POND_MS * 0.7 ? 0.6 : 1.1;
      for (let i = 0; i < g.pellets.length; i++) dot(ctx, g.pellets[i]!.x, g.pellets[i]!.y, size, "#d9b36a");
    }
    if (!g.still) drawRipples(ctx, g, now);
    for (let i = 0; i < g.ducks.length; i++) drawDuck(ctx, g.ducks[i]!, i, now, g.still);
    for (let i = 0; i < g.frogs.length; i++) {
      const f = g.frogs[i]!;
      if (f.mode !== FROG_UNDER) drawFrog(ctx, f, anim);
    }
    for (let i = 0; i < g.squirrels.length; i++) drawSquirrel(ctx, g.squirrels[i]!, anim);
    return;
  }
  const c = s as Cafe;
  for (let i = 0; i < c.fish.length; i++)
    drawFish(ctx, c.fish[i]!, TROPICAL[i % TROPICAL.length]!, finBeat(i, now, false, c.still), false);
  // Bubbles rise from the gravel, wobbling, and loop.
  for (let i = 0; i < 3; i++) {
    const period = 3200 + i * 700;
    const f = c.still ? 0.3 + i * 0.2 : ((now + i * 1100) % period) / period;
    dot(
      ctx,
      920 + i * 22 + (c.still ? 0 : 1.5 * Math.sin(f * TAU * 2)),
      TANK_BOX.maxY - f * (TANK_BOX.maxY - TANK_BOX.minY),
      0.5 + f * 0.6,
      "#d7eefa",
    );
  }
  const age = now - c.feedAt;
  if (!c.still && age >= 0 && age <= TANK_FEED_MS) {
    // Flakes sink slowly from the surface and are eaten away.
    const sink = Math.min(age / 3000, 1) * 12;
    const size = age > TANK_FEED_MS * 0.7 ? 0.6 : 1.1;
    for (let i = 0; i < c.pelletX.length; i++) dot(ctx, c.pelletX[i]!, TANK_BOX.minY + sink, size, "#d9b36a");
  }
}

/**
 * Airborne critters (birds, butterflies, bees): drawn after people. In rain they shelter out of
 * sight (drawing only: their schedule keeps running, so they are back where expected after).
 */
export function drawCrittersAbove(ctx: Ctx, frame: CritterFrame): void {
  const s = primed(frame);
  if (!s || frame.room.id !== "garden") return;
  if (critterShelter(currentWeather())) return;
  const g = s as Garden;
  const anim = g.still ? 0 : frame.now;
  for (let i = 0; i < g.birds.length; i++) drawBird(ctx, g.birds[i]!, i, anim, g.still);
  for (let i = 0; i < g.butterflies.length; i++) drawButterfly(ctx, g.butterflies[i]!, i, anim, g.still);
  for (let i = 0; i < g.bees.length; i++) drawBee(ctx, g.bees[i]!, anim, g.still);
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
    garden.ducks.forEach((d, i) => add("duck", i, d));
    garden.frogs.forEach((f, i) => add("frog", i, f, FROG_STATES[f.mode]));
    garden.squirrels.forEach((s, i) => add("squirrel", i, s, s.hide > 0.92 ? "hidden" : "ok"));
    garden.birds.forEach((b, i) => add("bird", i, b, BIRD_STATES[b.mode]));
    garden.butterflies.forEach((b, i) => add("butterfly", i, b));
    garden.bees.forEach((b, i) => add("bee", i, b));
  }
  if (cafe) cafe.fish.forEach((f, i) => add("tank", i, f));
  return rows;
}
