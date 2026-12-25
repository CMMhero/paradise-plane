import { angleDiff } from "./ease";
import { clamp, clamp01, easeInOutSine, lerp, smoothstep } from "./procedural";
import {
  along,
  createPetState,
  easedShare,
  hashSeed,
  headingOf,
  planOf,
  restHeading,
  SEGMENT_MS,
  segmentOf,
  turnMs,
  type PetLeg,
  type PetPose,
  type RoomPet,
  type SegmentPlan,
} from "./pets";
import {
  buildOf,
  chaseSpin,
  createRig,
  mirrorRig,
  poseInto,
  R,
  RIG_SIZE,
  strideInto,
  type PetBuild,
  type Rig,
} from "./pets-rig";

/**
 * A resident pet's body at any instant: which way it points, its rig (pets-rig.ts) and where its
 * four feet stand. Like the schedule it comes from (pets.ts) this is a pure function of the pet and
 * the shared clock, so a browser that opens the room halfway through a stretch draws the same
 * stretch as everyone else.
 *
 * - A pose melts out of the one before it: the rig at `t` is the old pose, still running, blended
 *   into the new one over a few hundred milliseconds.
 * - Feet are planted in the room, not on the body. A stride is a length of ground, so each footfall
 *   is a fixed spot on the route: a foot stands there while the body passes over and then swings to
 *   the next one. Whatever the speed or frame rate, a standing foot does not slide.
 * - The body turns: on the spot with small steps before setting off, and through a corner with the
 *   shoulders leading and the hips following.
 */

/** The floor is seen at a slant: distances up the screen are drawn at this share. */
export const FLOOR = 0.6;
const TAU = Math.PI * 2;
/** A corner is turned over this many room units either side of it, a hairpin (over 1.7 radians) over more. */
const TURN_REACH = 15;
const turnReach = (by: number) => TURN_REACH * Math.max(1, Math.abs(by) / 1.7);
/** One step of a turn on the spot, radians. */
const TURN_STEP = 0.6;
/** The shoulders point this far ahead along the route and the hips this far behind, room units. */
const LEAD = 7;

/** Feet: left front, right front, left hind, right hind. */
const SIDE = [-1, 1, -1, 1] as const;
const FRONT = [true, true, false, false] as const;
/** Pairs that step together when a pet shuffles. */
const PAIR = [0, 1, 1, 0] as const;

export type Gait = {
  /** When in the stride each foot lands, and the share of the stride it stays down. */
  at: readonly number[];
  down: number;
  lift: number;
};
export const WALK: Gait = { at: [0.25, 0.75, 0, 0.5], down: 0.62, lift: 1.5 };
export const TROT: Gait = { at: [0.5, 0, 0, 0.5], down: 0.52, lift: 2 };
export const GALLOP: Gait = { at: [0.5, 0.62, 0, 0.12], down: 0.32, lift: 3.2 };
const gaitOf = (pet: RoomPet, pose: PetPose): Gait => (pose === "run" ? GALLOP : pet.species === "dog" ? TROT : WALK);

/** What the plan does not say about a leg: which way the pet points through it. */
type LegMotion = {
  leg: PetLeg;
  /** Heading at its start and end, and when a hold turns from one to the other (ms into the leg). */
  h0: number;
  h1: number;
  turnFrom: number;
  turnFor: number;
  /** A move's corners: distance along, the turn there, and over how much ground. */
  corners: readonly { at: number; by: number; reach: number }[];
  /** Pointing left on screen: its pose is the mirror image. */
  mirrored: boolean;
};

export type PetMotion = {
  heading: number;
  rig: Rig;
  /** x, y from the pet's spot and height, per foot, in the pet's own units. */
  feet: Float64Array;
  /** How fast it goes, 0 to 1 of its pace; strides covered so far, and whether they are a gallop's (1). */
  pace: number;
  cycles: number;
  run: number;
  /** A cat's ball of yarn: how much it is there (it rolls in and away), and ms into the game with it. */
  toy: number;
  toyAt: number;
};
export const createPetMotion = (): PetMotion => ({
  heading: 0,
  rig: createRig(),
  feet: new Float64Array(12),
  pace: 0,
  cycles: 0,
  run: 0,
  toy: 0,
  toyAt: 0,
});

/** How long pose `to` takes to grow out of `from`, ms. */
export function blendMs(from: PetPose, to: PetPose): number {
  if (to === "sleep") return 1_100;
  if (from === "sleep") return 850;
  if (to === "walk") return 280;
  if (to === "run") return 200;
  if (to === "sit" || to === "groom" || to === "scratch") return 520;
  return 400;
}

const motions = new WeakMap<SegmentPlan, LegMotion[]>();
function legsOf(pet: RoomPet, plan: SegmentPlan): LegMotion[] {
  const known = motions.get(plan);
  if (known) return known;
  const rest = restHeading(pet, plan.k);
  let heading = restHeading(pet, plan.k - 1);
  let lastMove = -1;
  for (let i = 0; i < plan.legs.length; i++) if (plan.legs[i]!.points.length > 1) lastMove = i;
  const out = plan.legs.map((leg, i): LegMotion => {
    const h0 = heading;
    if (leg.points.length > 1) {
      const corners: { at: number; by: number; reach: number }[] = [];
      let along = 0;
      for (let j = 1; j < leg.points.length; j++) {
        const a = leg.points[j - 1]!;
        const b = leg.points[j]!;
        const by = angleDiff(heading, headingOf(a, b));
        // A move starts pointing down its first piece: what is left of the turn is eased in anyway.
        if (Math.abs(by) > 1e-6)
          corners.push({ at: along, by, reach: Math.min(turnReach(by), along, leg.length - along) });
        heading += by;
        along += Math.hypot(b.x - a.x, b.y - a.y);
      }
      return { leg, h0, h1: heading, turnFrom: 0, turnFor: 0, corners, mirrored: false };
    }
    const next = plan.legs[i + 1];
    let to = heading;
    if (next && next.points.length > 1) to = headingOf(next.points[0]!, next.points[1]!);
    else if (i > lastMove) to = rest;
    const by = angleDiff(heading, to);
    const ms = leg.to - leg.from;
    const turnFor = Math.min(ms, turnMs(by));
    // Before a move the turn ends as the move begins; after one it settles for a moment first.
    const turnFrom = i > lastMove ? Math.min(ms - turnFor, 220) : ms - turnFor;
    heading += by;
    return { leg, h0, h1: heading, turnFrom, turnFor, corners: [], mirrored: Math.cos(i > lastMove ? rest : h0) < 0 };
  });
  motions.set(plan, out);
  return out;
}

/** The heading `at` room units into a move: each corner is a smooth turn round it. */
function headingAlong(m: LegMotion, at: number): number {
  let h = m.h0;
  for (const c of m.corners)
    h += c.reach < 0.5 ? (at >= c.at ? c.by : 0) : c.by * smoothstep((at - c.at) / (2 * c.reach) + 0.5);
  return h;
}

/** The heading `tau` ms into a leg that stays put. */
function headingHeld(m: LegMotion, tau: number): number {
  const turned = m.turnFor > 0 ? m.h0 + (m.h1 - m.h0) * easeInOutSine((tau - m.turnFrom) / m.turnFor) : m.h1;
  return m.leg.pose === "chase" ? turned + chaseSpin(tau) : turned;
}

/** How much of its pace a move of `ms` is at, `u` (0..1) of the way through: never in or out in a flash. */
const paceAt = (u: number, ms: number): number =>
  smoothstep(clamp01(Math.min(u, 1 - u) / Math.min(0.45, Math.max(0.1, 190 / ms))));

/** The feet standing under a body at (x, y) that points along `heading`, by the rig's stance. */
function footUnder(b: PetBuild, rig: Rig, i: number, x: number, y: number, heading: number, out: Float64Array) {
  const f = FRONT[i] ? b.half + rig[R.frontF]! : -b.half + rig[R.hindF]!;
  const s = SIDE[i]! * b.stance;
  const c = Math.cos(heading);
  const n = Math.sin(heading);
  out[i * 3] = x + (f * c - s * n) * b.size;
  out[i * 3 + 1] = y + (f * n + s * c) * FLOOR * b.size;
}

const spot = createPetState();

/** Room positions (and heights, own units) of the feet `tau` ms into leg `m`. */
function feetIn(pet: RoomPet, m: LegMotion, tau: number, rig: Rig, out: Float64Array): void {
  const b = buildOf(pet);
  const { leg } = m;
  if (leg.points.length === 1) {
    const { x, y } = leg.points[0]!;
    const turned = headingHeld(m, tau) - m.h0;
    const whole = m.h1 - m.h0 + (leg.pose === "chase" ? chaseSpin(1e9) : 0);
    const share = whole === 0 ? 1 : clamp01(turned / whole);
    const stepping = clamp01(Math.min(share, 1 - share) * 8) * (whole === 0 ? 0 : 1);
    for (let i = 0; i < 4; i++) {
      // The body turns smoothly; the feet follow in steps, the two pairs taking turns.
      let angle = turned;
      let up = 0;
      if (stepping > 0) {
        const q = turned / TURN_STEP + PAIR[i]! * 0.5;
        const k = clamp01((q - Math.floor(q)) / 0.55);
        const dir = whole < 0 ? 1 - k : k;
        angle += ((Math.floor(q) + smoothstep(k) - PAIR[i]! * 0.5) * TURN_STEP - turned) * stepping;
        up = Math.sin(dir * Math.PI) * 1.3 * stepping;
      }
      footUnder(b, rig, i, x, y, m.h0 + angle, out);
      out[i * 3 + 2] = up;
    }
    return;
  }
  const g = gaitOf(pet, leg.pose);
  const stride = leg.pose === "run" ? b.runStride : b.walkStride;
  const done = easedShare(tau / (leg.to - leg.from)) * leg.length;
  for (let i = 0; i < 4; i++) {
    const q = done / stride - g.at[i]!;
    const n = Math.floor(q);
    const swing = clamp01((q - n - g.down) / (1 - g.down));
    const j = i * 3;
    plant(b, m, rig, i, (n + g.at[i]! + g.down / 2) * stride, out);
    if (swing > 0) {
      const fx = out[j]!;
      const fy = out[j + 1]!;
      plant(b, m, rig, i, (n + 1 + g.at[i]! + g.down / 2) * stride, out);
      const k = easeInOutSine(swing);
      const far = Math.min(1, (Math.abs(out[j]! - fx) + Math.abs(out[j + 1]! - fy)) / (stride * 0.6));
      out[j] = lerp(fx, out[j]!, k);
      out[j + 1] = lerp(fy, out[j + 1]!, k);
      out[j + 2] = Math.sin(swing * Math.PI) * g.lift * far;
    } else out[j + 2] = 0;
  }
}

/** The footfall of foot `i` made for the body standing `at` room units into the move. */
function plant(b: PetBuild, m: LegMotion, rig: Rig, i: number, at: number, out: Float64Array) {
  const d = clamp(at, 0, m.leg.length);
  along(m.leg.points, m.leg.length, m.leg.length === 0 ? 1 : d / m.leg.length, spot);
  footUnder(b, rig, i, spot.x, spot.y, headingAlong(m, d), out);
}

/** Ms into a game: a cat turns to its yarn before it starts. */
const playedFor = (pet: RoomPet, m: LegMotion, tau: number): number =>
  pet.species === "cat" && m.leg.pose === "play" ? Math.max(0, tau - m.turnFrom - m.turnFor) : tau;

/** Strides covered in the move `rigIn` last wrote. */
let covered = 0;
/** The rig `tau` ms into a leg, `clock` running on through all of them. */
function rigIn(pet: RoomPet, m: LegMotion, tau: number, clock: number, seed: number, out: Rig): number {
  const { leg } = m;
  poseInto(out, pet, leg.pose, playedFor(pet, m, tau), clock, seed);
  if (m.mirrored) mirrorRig(out);
  if (leg.points.length === 1) return 0;
  const u = tau / (leg.to - leg.from);
  const pace = paceAt(u, leg.to - leg.from);
  if (pace <= 0) return 0;
  const run = leg.pose === "run";
  const b = buildOf(pet);
  const done = easedShare(u) * leg.length;
  covered = done / (run ? b.runStride : b.walkStride);
  strideInto(out, pet, run, covered, pace);
  // Shoulders ahead into a corner, hips behind; the head looks further still.
  const ahead = angleDiff(headingAlong(m, done), headingAlong(m, Math.min(leg.length, done + LEAD)));
  const behind = angleDiff(headingAlong(m, Math.max(0, done - LEAD)), headingAlong(m, done));
  // Eased out as it slows: a corner right before the end would leave it bent, then straight in one frame.
  const moving = smoothstep(pace * 2);
  out[R.bend]! += clamp((ahead + behind) * 0.7, -0.5, 0.5) * moving;
  out[R.headYaw]! += clamp(ahead * 0.9, -0.6, 0.6) * moving;
  return pace;
}

/** Turning on the spot: the head goes first, the spine bends after it. */
function turnInto(m: LegMotion, tau: number, rig: Rig) {
  if (m.turnFor <= 0) return;
  const lead = headingHeld(m, tau + 130) - headingHeld(m, tau);
  rig[R.bend]! += clamp(lead * 0.6, -0.35, 0.35);
  rig[R.headYaw]! += clamp(lead * 1.8, -0.8, 0.8);
}

const before = createRig();
const feetBefore = new Float64Array(12);
/** A pose this long gone no longer shows. */
const FEET_MS = 260;

const seedOf = new Map<string, number>();
export function petSeed(pet: RoomPet): number {
  let seed = seedOf.get(pet.id);
  if (seed === undefined) {
    seed = hashSeed(`plaza-pet:${pet.id}`);
    seedOf.set(pet.id, seed);
  }
  return seed;
}

/** The clock a pet's small signals run on (breath, blinks, tail): its own offset, never 0. */
export const petClock = (pet: RoomPet, t: number): number => 1 + (t % 86_400_000) + (petSeed(pet) % 9_973);

/**
 * How `pet`'s body is at `t` (ms on the shared clock), for the spot `petStateAt` gives. Writes into
 * `out`; allocates only when a new segment's plan is first seen.
 */
export function petMotionAt(pet: RoomPet, t: number, out: PetMotion): PetMotion {
  const k = segmentOf(t);
  const plan = planOf(pet, k);
  const legs = legsOf(pet, plan);
  const into = t - k * SEGMENT_MS;
  let i = 0;
  while (i < legs.length - 1 && into >= legs[i]!.leg.to) i++;
  const m = legs[i]!;
  const tau = Math.max(0, into - m.leg.from);
  const clock = petClock(pet, t);
  const seed = petSeed(pet);
  const b = buildOf(pet);

  out.pace = rigIn(pet, m, tau, clock, seed, out.rig);
  out.cycles = covered;
  out.run = m.leg.pose === "run" ? smoothstep(out.pace * 1.4) : 0;
  if (m.leg.points.length === 1) {
    out.heading = headingHeld(m, tau);
    turnInto(m, tau, out.rig);
  } else out.heading = headingAlong(m, easedShare(tau / (m.leg.to - m.leg.from)) * m.leg.length);

  out.toy = 0;
  if (m.leg.pose === "play" && pet.species === "cat") {
    out.toyAt = playedFor(pet, m, tau);
    out.toy = smoothstep((tau - m.turnFrom - m.turnFor * 0.6) / 520) * smoothstep((m.leg.to - into) / 380);
  }

  // The leg before this one, still fading out.
  const longest = 1_100;
  let p: LegMotion | null = null;
  if (tau < longest) {
    if (i > 0) p = legs[i - 1]!;
    else {
      const older = legsOf(pet, planOf(pet, k - 1));
      p = older[older.length - 1]!;
    }
    const ms = blendMs(p.leg.pose, m.leg.pose);
    const pMs = p.leg.to - p.leg.from;
    if (tau < ms) {
      // It runs on under the blend; a walk has already come to rest, so it is a stand by then.
      if (p.leg.points.length > 1) poseInto(before, pet, "stand", tau, clock, seed);
      else poseInto(before, pet, p.leg.pose, playedFor(pet, p, pMs + tau), clock, seed);
      if (p.mirrored) mirrorRig(before);
      const w = easeInOutSine(tau / ms);
      for (let n = 0; n < RIG_SIZE; n++) out.rig[n] = lerp(before[n]!, out.rig[n]!, w);
    }
    if (tau < FEET_MS) {
      feetIn(pet, m, tau, out.rig, out.feet);
      if (p.leg.points.length > 1) poseInto(before, pet, "stand", 0, clock, seed);
      else poseInto(before, pet, p.leg.pose, pMs, clock, seed);
      feetIn(pet, p, pMs, before, feetBefore);
      for (let n = 0; n < 4; n++) {
        const w = easeInOutSine((tau - PAIR[n]! * 80) / (FEET_MS - 80));
        const j = n * 3;
        const far = Math.hypot(out.feet[j]! - feetBefore[j]!, out.feet[j + 1]! - feetBefore[j + 1]!);
        out.feet[j] = lerp(feetBefore[j]!, out.feet[j]!, w);
        out.feet[j + 1] = lerp(feetBefore[j + 1]!, out.feet[j + 1]!, w);
        out.feet[j + 2] =
          lerp(feetBefore[j + 2]!, out.feet[j + 2]!, w) + Math.sin(w * Math.PI) * Math.min(1.3, far / 4);
      }
    }
  }
  if (!p || tau >= FEET_MS) feetIn(pet, m, tau, out.rig, out.feet);

  // From the room to the pet's own units, round its spot.
  if (m.leg.points.length === 1) {
    spot.x = m.leg.points[0]!.x;
    spot.y = m.leg.points[0]!.y;
  } else along(m.leg.points, m.leg.length, easedShare(tau / (m.leg.to - m.leg.from)), spot);
  for (let n = 0; n < 4; n++) {
    out.feet[n * 3] = (out.feet[n * 3]! - spot.x) / b.size;
    out.feet[n * 3 + 1] = (out.feet[n * 3 + 1]! - spot.y) / b.size;
  }
  return out;
}

/** The feet of a pet standing still, pointing along `heading` (own units). */
export function restingFeet(pet: RoomPet, rig: Rig, heading: number, out: Float64Array): Float64Array {
  const b = buildOf(pet);
  for (let i = 0; i < 4; i++) {
    footUnder(b, rig, i, 0, 0, heading, out);
    out[i * 3] = out[i * 3]! / b.size;
    out[i * 3 + 1] = out[i * 3 + 1]! / b.size;
    out[i * 3 + 2] = 0;
  }
  return out;
}

/**
 * Lays a stepping gait over resting feet, for a pet coming over to someone (its pace is worked out
 * in the browser): `cycles` strides walked, along the unit vector (dx, dy), by `amount` (0..1).
 */
export function trotFeet(pet: RoomPet, feet: Float64Array, cycles: number, dx: number, dy: number, amount: number) {
  if (amount <= 0) return;
  const b = buildOf(pet);
  const g = gaitOf(pet, "walk");
  const reach = ((g.down * b.walkStride) / b.size) * amount;
  for (let i = 0; i < 4; i++) {
    const q = cycles - g.at[i]!;
    const f = q - Math.floor(q);
    // Standing, a foot drifts back under the body exactly as fast as the body goes forward.
    const swing = (f - g.down) / (1 - g.down);
    const at = swing <= 0 ? 0.5 - f / g.down : easeInOutSine(swing) - 0.5;
    feet[i * 3]! += dx * at * reach;
    feet[i * 3 + 1]! += dy * at * reach;
    feet[i * 3 + 2]! += swing > 0 ? Math.sin(swing * Math.PI) * g.lift * amount : 0;
  }
}

/** Small steps on the spot while a pet is turned toward someone: `turned` radians so far, at `rate` (0..1). */
export function shuffleFeet(feet: Float64Array, turned: number, rate: number) {
  if (rate <= 0) return;
  for (let i = 0; i < 4; i++)
    feet[i * 3 + 2]! += Math.max(0, Math.sin((turned / TURN_STEP) * TAU * 0.5 + PAIR[i]! * Math.PI)) * 1.2 * rate;
}
