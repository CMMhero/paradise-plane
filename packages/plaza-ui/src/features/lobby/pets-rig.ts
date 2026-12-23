import { clamp01, easeInOutSine, lerp, noise1, smoothstep } from "./procedural";
import { rand, type PetPose, type RoomPet } from "./pets";

/**
 * The body behind a resident cat or dog: a small skeleton (hips, shoulders, head, four feet and a
 * tail) described by a flat list of numbers, one per joint value. Every pose writes that list as a
 * smooth function of the clock, so two poses are blended by blending their numbers and nothing ever
 * pops: a sit melts into a lie-down, a bow springs into a run. pets-motion.ts picks and blends the
 * poses and plants the feet; pets-draw.ts turns the numbers into a picture at any heading.
 *
 * Units are the pet's own (pets-draw.ts scales them up), angles radians. Forward is where the body
 * points, up is up; a positive yaw turns clockwise on screen, like the heading.
 */

const TAU = Math.PI * 2;

/** Indexes into a rig. */
export const R = {
  /** Heights of the hips and shoulders over the floor. */
  hipZ: 0,
  shoZ: 1,
  /** Body length, 1 at a stand. */
  len: 2,
  /** Spine bend sideways: the shoulders turn by it, the hips the other way. */
  bend: 3,
  /** Whole body forward and up. */
  shift: 4,
  lift: 5,
  /** Hips swinging sideways (a wiggle before a pounce). */
  sway: 6,
  /** Head from the shoulders: forward and up; then pitch (up is positive), yaw and tilt. */
  headF: 7,
  headZ: 8,
  headPitch: 9,
  headYaw: 10,
  headRoll: 11,
  /** Eyes open 0..1, ears laid back 0..1, one ear's flick 0..1, mouth open 0..1. */
  eye: 12,
  ear: 13,
  flick: 14,
  pant: 15,
  /** Tail: pitch at the root (0 straight back, up positive), how much it curls on the way out, yaw. */
  tailUp: 16,
  tailCurl: 17,
  tailYaw: 18,
  /** Tail motion: how strong the lazy sway and the quick wag are. */
  tailSway: 19,
  tailWag: 20,
  /** Feet forward of their joint: front pair and hind pair. */
  frontF: 21,
  hindF: 22,
  /** One front paw raised to (forward, up) from the shoulder's floor spot, by a weight. */
  paw: 23,
  pawF: 24,
  pawZ: 25,
  /** One hind paw raised the same way (scratching). */
  kick: 26,
  kickF: 27,
  kickZ: 28,
  /** Curled up asleep, 0..1: legs tucked away, tail wrapped round. */
  curl: 29,
  /** Chest swell with the breath, a share of the body's radius. */
  breath: 30,
  /** Which front and hind paw it raises: the right ones above 0, the left ones below. */
  hand: 31,
} as const;
export const RIG_SIZE = 32;
export type Rig = Float32Array;
export const createRig = (): Rig => new Float32Array(RIG_SIZE);

/** A build's measures, in the pet's own units. */
export type PetBuild = {
  /** Drawn at this scale. */
  size: number;
  /** Hips to shoulders, halved. */
  half: number;
  hipR: number;
  shoR: number;
  hipZ: number;
  shoZ: number;
  headF: number;
  headZ: number;
  headR: number;
  /** Feet left and right of the spine. */
  stance: number;
  legW: number;
  /** Ground covered by one full stride, room units, walking and running. */
  walkStride: number;
  runStride: number;
  /** Tail: length, width, and how it is held. */
  tailLen: number;
  tailW: number;
  tailUp: number;
  tailCurl: number;
};

const CAT: PetBuild = {
  size: 1.4,
  half: 4.9,
  hipR: 3.3,
  shoR: 3.1,
  hipZ: 7.6,
  shoZ: 7.4,
  headF: 3.4,
  headZ: 3.6,
  headR: 4.1,
  stance: 1.9,
  legW: 2.1,
  walkStride: 19,
  runStride: 46,
  tailLen: 11.5,
  tailW: 1.9,
  tailUp: 0.75,
  tailCurl: 1.2,
};
const CORGI: PetBuild = {
  size: 1.5,
  half: 5.6,
  hipR: 3.8,
  shoR: 3.9,
  hipZ: 6.3,
  shoZ: 6.5,
  headF: 3.6,
  headZ: 4.4,
  headR: 4.4,
  stance: 2.2,
  legW: 2.4,
  walkStride: 19,
  runStride: 40,
  tailLen: 1.6,
  tailW: 3,
  tailUp: 0.6,
  tailCurl: 0,
};
const RETRIEVER: PetBuild = {
  size: 1.6,
  half: 5.7,
  hipR: 3.8,
  shoR: 4.1,
  hipZ: 9.2,
  shoZ: 9.4,
  headF: 3.7,
  headZ: 4.6,
  headR: 4.4,
  stance: 2.3,
  legW: 2.6,
  walkStride: 27,
  runStride: 54,
  tailLen: 8.5,
  tailW: 2.5,
  tailUp: 0.25,
  tailCurl: 0.7,
};
const TERRIER: PetBuild = {
  size: 1.4,
  half: 4.8,
  hipR: 3.5,
  shoR: 3.6,
  hipZ: 8,
  shoZ: 8.2,
  headF: 3.2,
  headZ: 4.4,
  headR: 4.2,
  stance: 2.1,
  legW: 2.3,
  walkStride: 23,
  runStride: 48,
  tailLen: 5.2,
  tailW: 1.9,
  tailUp: 1.15,
  tailCurl: 0.4,
};

export const buildOf = (pet: RoomPet): PetBuild =>
  pet.species === "cat" ? CAT : pet.build === "corgi" ? CORGI : pet.build === "terrier" ? TERRIER : RETRIEVER;

// ---------------------------------------------------------------------------------------------
// Little signals every pose is made of (pure, tested). Zero or neutral at t 0: reduced motion.

/** An ear flick at `t` ms, 0 to 1: one quick twitch every few seconds, then still. */
export function earFlick(t: number): number {
  if (t <= 0) return 0;
  const slot = Math.floor(t / 4_200);
  const at = ((slot * 2_654_435_761) % 1_000) / 1_000;
  const age = t - slot * 4_200 - at * 3_000;
  return age > 0 && age < 180 ? Math.sin((age / 180) * Math.PI) : 0;
}

/** Breathing at `t` ms, -1 to 1: slow asleep, quicker awake; a panting dog breathes fast. */
export const breath = (t: number, mode: "sleep" | "awake" | "pant"): number =>
  t <= 0 ? 0 : Math.sin(t / (mode === "sleep" ? 700 : mode === "pant" ? 95 : 420));

/** How open the eyes are at `t` ms: a blink of 170 ms every few seconds, shutting and opening smoothly. */
export function blink(t: number): number {
  if (t <= 0) return 1;
  const slot = Math.floor(t / 3_600);
  const at = 200 + (((slot * 1_597_334_677) % 1_000) / 1_000) * 3_000;
  const age = t - slot * 3_600 - at;
  return age > 0 && age < 170 ? 1 - Math.sin((age / 170) * Math.PI) : 1;
}

/**
 * Where an idle animal looks at `t` ms, -1 (left) to 1: quick turns of the head between stares, as
 * real ones do. Each stare lasts `hold` ms; the turn to it takes `turn` ms.
 */
export function gaze(t: number, seed: number, hold: number, turn: number): number {
  if (t <= 0) return 0;
  const slot = Math.floor(t / hold);
  const to = stare(seed, slot);
  const k = (t - slot * hold) / turn;
  return k >= 1 ? to : lerp(stare(seed, slot - 1), to, easeInOutSine(k));
}
const stare = (seed: number, slot: number): number => {
  // A third of the time it looks straight ahead.
  const v = rand(seed, slot, 501);
  return v < 0.33 ? 0 : (rand(seed, slot, 502) * 2 - 1) * 0.95;
};

/** 0 → 1 → 0 while `t` runs from `from` to `to`, eased over `ramp` at both ends. */
export const window01 = (t: number, from: number, to: number, ramp: number): number =>
  smoothstep((t - from) / ramp) * smoothstep((to - t) / ramp);

// ---------------------------------------------------------------------------------------------
// Poses

/** How long a stretch, one scratch, and a chase after its own tail take, ms. */
export const STRETCH_MS = 2_600;
export const CHASE_MS = 3_200;
/** Whole turns round its own tail in one chase. */
export const CHASE_TURNS = 2;
/** How far round a chase is at `tau` ms, radians: it winds up, spins and comes to rest. */
export const chaseSpin = (tau: number): number => TAU * CHASE_TURNS * smoothstep(clamp01(tau / CHASE_MS));

/** A cat's round with its yarn: a wiggle, a pounce, a few bats. */
export const BAT_MS = 3_200;

/** Standing about: breathing, glancing round, the tail idling. Every other pose starts from this. */
function standInto(r: Rig, b: PetBuild, dog: boolean, t: number, seed: number): void {
  r.fill(0);
  const air = breath(t, "awake");
  r[R.hipZ] = b.hipZ + air * 0.06;
  r[R.shoZ] = b.shoZ + air * 0.14;
  r[R.len] = 1;
  r[R.bend] = t > 0 ? Math.sin(t / 2_300 + seed) * 0.04 : 0;
  r[R.headF] = b.headF;
  r[R.headZ] = b.headZ + air * 0.12;
  const look = gaze(t, seed, dog ? 1_900 : 2_700, dog ? 240 : 330);
  r[R.headYaw] = look * 0.75;
  r[R.headPitch] = t > 0 ? noise1(t / 1_700, seed % 97) * 0.1 : 0;
  r[R.headRoll] = dog ? look * 0.08 : 0;
  r[R.eye] = blink(t);
  r[R.flick] = earFlick(t);
  r[R.pant] = dog && t > 0 ? 0.45 + 0.3 * breath(t, "pant") : 0;
  r[R.tailUp] = b.tailUp;
  r[R.tailCurl] = b.tailCurl;
  r[R.tailSway] = dog ? 0 : 0.5;
  r[R.tailWag] = dog ? 0.45 : 0;
  r[R.breath] = air * 0.02;
  r[R.hand] = 1;
}

/** Down on its haunches, front legs straight. */
function sitInto(r: Rig, b: PetBuild, dog: boolean, t: number, seed: number): void {
  standInto(r, b, dog, t, seed);
  r[R.hipZ] = b.hipR * 0.92;
  r[R.shoZ]! += b.shoZ * (dog ? 0.16 : 0.2);
  r[R.len] = 0.6;
  r[R.hindF] = b.half * 0.34;
  r[R.frontF] = b.half * 0.02;
  r[R.headF] = b.headF * 0.62;
  r[R.headZ] = b.headZ * 1.12;
  if (dog) {
    r[R.tailUp] = 0.1;
    r[R.tailCurl] = 0.3;
    // Now and then a dog tips its head at what it sees.
    const slot = Math.floor(t / 5_200);
    const tip = window01(t - slot * 5_200, 900, 2_600, 260);
    r[R.headRoll]! += tip * (rand(seed, slot, 511) < 0.5 ? -0.32 : 0.32);
  } else {
    // A cat lays its tail round its feet, the tip lifting.
    r[R.tailUp] = -0.95;
    r[R.tailCurl] = 1.05;
    r[R.tailYaw] = -1.5;
    r[R.tailSway] = 0.3;
  }
}

/** Writes pose `pose`, `tau` ms after it began, into `r`. `t` runs on through every pose (0 holds still). */
export function poseInto(r: Rig, pet: RoomPet, pose: PetPose, tau: number, t: number, seed: number): Rig {
  const b = buildOf(pet);
  const dog = pet.species === "dog";
  const moves = t > 0;
  switch (pose) {
    case "stand":
    case "walk":
    case "run":
      standInto(r, b, dog, t, seed);
      break;
    case "sit":
      sitInto(r, b, dog, t, seed);
      break;
    case "groom": {
      sitInto(r, b, dog, t, seed);
      // Licks the paw, then wipes it over the ear, turn about.
      const cycle = 4_600;
      const at = moves ? tau % cycle : 900;
      const wipe = window01(at, 2_300, 4_300, 260);
      const lick = moves ? Math.sin(tau / 85) : 0;
      const sweep = moves ? Math.sin((at - 2_300) / 190) : 0;
      r[R.paw] = 1;
      r[R.pawF] = lerp(b.headF * 0.62 + b.headR * 0.95, b.headF * 0.5 + b.headR * 0.7 - sweep * 0.8, wipe);
      r[R.pawZ] = b.shoZ + b.headZ * lerp(0.62, 1.15 + sweep * 0.35, wipe) - 1 + lick * 0.35 * (1 - wipe);
      r[R.headPitch] = lerp(-0.42 + lick * 0.13, -0.28 - sweep * 0.12, wipe);
      r[R.headYaw] = lerp(0.12, 0.4, wipe);
      r[R.headRoll] = lerp(0, 0.38 + sweep * 0.14, wipe);
      r[R.eye] = 0.06;
      r[R.pant] = lick > 0 && wipe < 0.5 ? lick * 0.5 : 0;
      r[R.flick] = Math.max(r[R.flick]!, wipe * Math.max(0, sweep) * 0.8);
      break;
    }
    case "sleep": {
      standInto(r, b, dog, t, seed);
      const air = breath(t, "sleep");
      r[R.hipZ] = b.hipR * 0.9;
      r[R.shoZ] = b.shoR * 0.82;
      r[R.len] = 0.66;
      r[R.bend] = 0.8;
      r[R.headF] = b.headR * 0.86;
      r[R.headZ] = b.headR * 0.12 + air * 0.12;
      r[R.headYaw] = 0.75;
      r[R.headPitch] = -0.3;
      r[R.headRoll] = 0.12;
      r[R.eye] = 0;
      r[R.pant] = 0;
      r[R.flick] = earFlick(t * 0.6);
      r[R.ear] = 0.25;
      r[R.tailUp] = -0.35;
      r[R.tailCurl] = 0.1;
      r[R.tailYaw] = -2.6;
      r[R.tailSway] = 0.14;
      r[R.tailWag] = 0;
      r[R.curl] = 1;
      r[R.breath] = air * 0.055;
      if (moves) {
        // A dream: a paw paddles for a second and the nose works.
        const slot = Math.floor(t / 7_400);
        const dream = window01(t - slot * 7_400, 2_000, 3_300, 200) * (rand(seed, slot, 521) < 0.7 ? 1 : 0);
        r[R.paw] = dream * 0.6;
        r[R.pawF] = b.half * 0.8 + Math.sin(t / 60) * 0.7;
        r[R.pawZ] = 0.7 + Math.max(0, Math.sin(t / 60)) * 0.5;
        r[R.headPitch]! += dream * Math.sin(t / 95) * 0.05;
      }
      break;
    }
    case "sniff": {
      standInto(r, b, dog, t, seed);
      const sweep = moves ? Math.sin(tau / 520) : 0;
      const puff = moves ? Math.max(0, Math.sin(tau / 78)) : 0;
      r[R.shoZ]! -= b.shoZ * 0.13;
      r[R.headF] = b.headF * 1.25;
      r[R.headZ] = b.headR * 0.95 - r[R.shoZ]! + puff * 0.35;
      r[R.headPitch] = -0.55 - puff * 0.08;
      r[R.headYaw] = sweep * 0.55;
      r[R.bend] = sweep * 0.12;
      r[R.pant] = 0;
      r[R.tailWag] = dog ? 0.7 : 0;
      if (!dog) r[R.tailUp] = 0.2;
      break;
    }
    case "stretch": {
      // Down in front with the rump high and the eyes shut, then forward with the hind legs trailing.
      standInto(r, b, dog, t, seed);
      const bow = window01(tau, 0, 1_450, 420);
      const reach = window01(tau, 1_250, STRETCH_MS, 420);
      const quiver = moves ? Math.sin(tau / 38) * 0.05 : 0;
      r[R.shoZ] = b.shoZ * (1 - 0.52 * bow + 0.1 * reach) + quiver * bow;
      r[R.hipZ] = b.hipZ * (1 + 0.1 * bow - 0.1 * reach);
      r[R.len] = 1 + 0.12 * bow + 0.1 * reach;
      r[R.shift] = -1.4 * bow + 1.7 * reach;
      r[R.frontF] = 3.4 * bow - 1.2 * reach;
      r[R.hindF] = 1.2 * bow - 3.6 * reach;
      r[R.headPitch] = 0.35 * bow + 0.3 * reach;
      r[R.headYaw]! *= 1 - Math.max(bow, reach);
      r[R.headZ]! += 0.8 * reach + 0.6 * bow;
      r[R.eye] = r[R.eye]! * (1 - Math.max(bow, reach * 0.8));
      r[R.pant] = Math.max(r[R.pant]! * (1 - bow), window01(tau, 250, 1_250, 300) * 0.9);
      r[R.tailUp] = b.tailUp + 0.5 * bow - 0.5 * reach;
      r[R.ear] = 0.5 * bow;
      break;
    }
    case "scratch": {
      sitInto(r, b, dog, t, seed);
      // Bursts of a hind paw at the neck, with a rest to look round between.
      const cycle = 2_700;
      const at = moves ? tau % cycle : 0;
      const burst = moves ? window01(at, 200, 1_900, 240) : 0;
      const beat = Math.sin(tau / 24);
      r[R.kick] = burst;
      r[R.kickF] = b.half * 0.95 + beat * 0.9;
      r[R.kickZ] = b.shoZ * 0.98 + beat * 1.1;
      r[R.headRoll] = burst * (0.5 + beat * 0.04);
      r[R.headYaw] = lerp(r[R.headYaw]!, 0.55, burst);
      r[R.headZ]! -= burst * 0.7;
      r[R.bend] = burst * 0.28;
      r[R.eye] = lerp(r[R.eye]!, 0.1, burst);
      r[R.ear] = burst * 0.5;
      r[R.sway] = burst * beat * 0.12;
      r[R.pant]! *= 1 - burst;
      break;
    }
    case "chase": {
      // Round and round after its own tail, then it stands there, rather pleased.
      standInto(r, b, dog, t, seed);
      const spin = moves ? window01(tau, 0, CHASE_MS, 450) : 0;
      r[R.bend] = r[R.bend]! + spin * 0.62;
      r[R.headYaw] = lerp(r[R.headYaw]!, 1, spin);
      r[R.headF] = b.headF * (1 + 0.15 * spin);
      r[R.headZ] = b.headZ * (1 - 0.45 * spin);
      r[R.len] = 1 - 0.12 * spin;
      r[R.tailYaw] = spin * -0.9;
      r[R.tailUp] = lerp(b.tailUp, 0.3, spin);
      r[R.lift] = spin * Math.abs(Math.sin(tau / 110)) * 0.7;
      r[R.tailWag] = dog ? 0.8 : 0;
      break;
    }
    case "play":
      if (dog) bowInto(r, b, tau, t, seed);
      else batInto(r, b, tau, t, seed);
      break;
  }
  return r;
}

/** A play bow: chest on the floor, rump up, a bounce to the other side every couple of seconds. */
function bowInto(r: Rig, b: PetBuild, tau: number, t: number, seed: number): void {
  standInto(r, b, true, t, seed);
  const cycle = 1_900;
  const at = t > 0 ? tau % cycle : 0;
  const side = Math.floor(tau / cycle) % 2 ? 1 : -1;
  // It crouches a touch, springs, lands and sinks back into the bow.
  const dip = window01(at, 1_150, 1_420, 120);
  const air = clamp01((at - 1_380) / 330);
  const hop = air > 0 && air < 1 ? Math.sin(air * Math.PI) : 0;
  const land = window01(at, 1_690, 1_900, 90);
  const bow = 1 - hop * 0.75;
  r[R.shoZ] = b.shoZ * (1 - 0.5 * bow) - dip * 0.5 - land * 0.4;
  r[R.hipZ] = b.hipZ * (1 + 0.07 * bow) - dip * 0.9 - land * 0.6;
  r[R.shift] = -1.2 * bow;
  r[R.frontF] = 3.3 * bow;
  r[R.hindF] = 0.7 * bow;
  r[R.lift] = hop * 3.4;
  r[R.headPitch] = 0.26 * bow;
  r[R.headZ]! += 0.8 * bow;
  // The flip from one side to the other happens in the air.
  r[R.bend] = side * 0.2 * (1 - 2 * smoothstep(air));
  r[R.headYaw] = side * 0.35 * (1 - 2 * smoothstep(air));
  r[R.tailWag] = 1;
  r[R.tailUp] = b.tailUp + 0.5;
  r[R.pant] = 0.7;
}

/** The yarn game: low with a wiggling rump, a pounce, then quick bats. `yarnInto` moves the ball in step. */
function batInto(r: Rig, b: PetBuild, tau: number, t: number, seed: number): void {
  standInto(r, b, false, t, seed);
  const at = t > 0 ? tau % BAT_MS : 0;
  const crouch = 1 - window01(at, 1_150, 2_900, 160) * 0.55;
  const wiggle = window01(at, 250, 1_150, 260);
  const leap = clamp01((at - 1_150) / 330);
  const hop = leap > 0 && leap < 1 ? Math.sin(leap * Math.PI) : 0;
  const forward = smoothstep(leap) * (1 - smoothstep((at - 2_700) / 460));
  const bats = window01(at, 1_430, 2_600, 140);
  const beat = Math.sin((at - 1_430) / 88);
  r[R.hipZ] = b.hipZ * (1 - 0.2 * crouch) + hop * 0.6;
  r[R.shoZ] = b.shoZ * (1 - 0.42 * crouch);
  r[R.sway] = wiggle * Math.sin(tau / 62) * 0.75;
  r[R.shift] = forward * 3.2 - wiggle * 0.5;
  r[R.lift] = hop * 3.2;
  r[R.frontF] = 1.2 * crouch;
  r[R.headZ] = b.headZ * (1 - 0.25 * crouch);
  r[R.headPitch] = -0.16;
  r[R.headYaw] = Math.sin((at - 1_430) / 176) * 0.22 * bats;
  r[R.paw] = Math.max(bats, hop);
  r[R.pawF] = b.half + 3.4 + beat * 1.6 * bats;
  r[R.pawZ] = 1.2 + Math.max(0, beat) * 3 * bats + hop * 3;
  r[R.eye] = 1;
  r[R.ear] = wiggle * 0.3;
  r[R.tailUp] = 0.15;
  r[R.tailCurl] = 0.6;
  r[R.tailSway] = 0.5 + wiggle * 0.5;
  r[R.pant] = 0;
}

/**
 * Swaps a rig's left and right. Poses are written for a pet pointing right on screen, their busy side to
 * the viewer; one pointing left does the same the other way round.
 */
export function mirrorRig(r: Rig): Rig {
  for (const i of SIDED) r[i] = -r[i]!;
  return r;
}
const SIDED = [R.bend, R.sway, R.headYaw, R.headRoll, R.tailYaw, R.hand] as const;

/** Where the cat's yarn ball is, forward of its middle, and how high; `turn` is how far it has rolled. */
export function yarnAt(b: PetBuild, tau: number, out: { f: number; z: number; turn: number }) {
  const at = tau % BAT_MS;
  // Knocked away by the pounce, tapped by each bat, then drifting back to where it began.
  const knock = smoothstep((at - 1_330) / 420) * 2.6;
  const taps = window01(at, 1_430, 2_600, 140) * (0.5 - 0.5 * Math.cos((at - 1_430) / 88)) * 1.1;
  const home = smoothstep((at - 2_750) / 430);
  out.f = b.half + 6.4 + (knock + taps) * (1 - home);
  out.z = window01(at, 1_430, 2_600, 140) * Math.max(0, Math.sin((at - 1_430) / 88 - 0.7)) * 1.2;
  out.turn = (out.f - b.half) / 2.4;
  return out;
}

/** Patted: a dog leans up into it, a cat rubs along; `refused` is a cat that would rather not. */
export function patInto(r: Rig, pet: RoomPet, tau: number, t: number, seed: number, refused: boolean): Rig {
  const b = buildOf(pet);
  if (refused) {
    standInto(r, b, false, t, seed);
    r[R.ear] = 0.9;
    r[R.headYaw] = 0;
    r[R.headPitch] = 0.12;
    r[R.tailSway] = 1;
    r[R.tailUp] = 0.2;
    r[R.shoZ]! -= 0.5;
    return r;
  }
  const rub = Math.sin(tau / 210);
  if (pet.species === "dog") {
    sitInto(r, b, true, t, seed);
    r[R.headPitch] = 0.34 + rub * 0.06;
    r[R.headRoll] = rub * 0.16;
    r[R.headYaw]! *= 0.2;
    r[R.eye] = 0.05;
    r[R.ear] = 0.6;
    r[R.tailWag] = 1.15;
    r[R.sway] = Math.sin(tau / 85) * 0.18;
    r[R.pant] = 0.55 + 0.2 * breath(t, "pant");
    return r;
  }
  standInto(r, b, false, t, seed);
  r[R.headF] = b.headF + 0.7 + rub * 0.5;
  r[R.headPitch] = 0.22;
  r[R.headRoll] = rub * 0.36;
  r[R.headYaw] = rub * 0.3;
  r[R.bend] = rub * 0.13;
  r[R.shoZ]! += 0.3;
  r[R.hipZ]! += 0.7;
  r[R.eye] = 0.04;
  r[R.tailUp] = 1.4;
  r[R.tailCurl] = 0.25;
  r[R.tailSway] = 0.35;
  return r;
}

/**
 * Lays a walk or run over a standing rig: `cycles` strides covered so far, `amount` how much of its
 * pace it is at (0..1). A walk rolls the hips and nods, a trot bounces twice a stride, a gallop
 * folds and opens the spine and rocks from hind legs to front.
 */
export function strideInto(r: Rig, pet: RoomPet, run: boolean, cycles: number, amount: number): void {
  const dog = pet.species === "dog";
  const a = cycles * TAU;
  r[R.headYaw]! *= 1 - 0.65 * amount;
  if (run) {
    const rock = Math.sin(a);
    const gather = Math.cos(a - 0.5);
    r[R.shoZ]! += amount * (rock * 1.3 + 0.2);
    r[R.hipZ]! += amount * (-rock * 1.2 + 0.2);
    r[R.lift]! += amount * Math.max(0, Math.sin(a - 1)) * 1.8;
    r[R.len]! += amount * gather * 0.13;
    r[R.headZ]! += amount * (-rock * 0.7 - 0.9);
    r[R.headF]! += amount * 1;
    r[R.headPitch] = lerp(r[R.headPitch]!, 0.05 - rock * 0.12, amount);
    r[R.ear]! += amount * (0.55 + rock * 0.2);
    r[R.tailUp] = lerp(r[R.tailUp]!, (dog ? 0.35 : 0.1) - rock * 0.35, amount);
    r[R.tailCurl]! *= 1 - 0.6 * amount;
    r[R.tailWag]! *= 1 - 0.7 * amount;
    r[R.pant] = dog ? lerp(r[R.pant]!, 0.9, amount) : 0;
    return;
  }
  const twice = Math.cos(a * 2);
  r[R.hipZ]! += amount * twice * (dog ? 0.34 : 0.2);
  r[R.shoZ]! += amount * (dog ? twice * 0.34 : -twice * 0.2);
  r[R.lift]! += amount * (dog ? 0.25 + twice * 0.25 : 0);
  r[R.sway]! += amount * Math.sin(a) * (dog ? 0.28 : 0.4);
  r[R.bend]! += amount * Math.sin(a) * (dog ? 0.03 : 0.06);
  // The head stays level by nodding against the shoulders, a moment late.
  r[R.headZ]! += amount * -Math.cos(a * 2 - 0.6) * 0.3;
  r[R.headF]! += amount * Math.sin(a * 2) * 0.22;
  r[R.ear]! += amount * (0.12 + twice * 0.06);
  r[R.tailUp]! += amount * (dog ? 0.15 : 0.25);
  r[R.tailWag]! += amount * (dog ? 0.2 : 0);
}
