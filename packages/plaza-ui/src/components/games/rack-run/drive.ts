import { advance, poseAt, type Leg, type Motion, type Pose } from "@plaza/contracts";

/**
 * How the truck moves along a leg: a counterbalance forklift with a fixed front axle and steered rear
 * wheels, so the tail swings out in a bend. The way itself comes from `planLeg`; this adds what makes it
 * look driven: the wheels turning in ahead of the bend, the mast, and the load leaning and settling.
 */

export type Truck = Pose & {
  /** Floor units a second, negative in reverse. */
  v: number;
  /** Steered angle of the rear wheels. */
  steer: number;
  /** Fork height in levels, 0 to 2 and a little more with a load, and where it is going. */
  mast: number;
  mastTo: number;
  /** The forks leaning back against the truck, 0 to 1, and where they are going. */
  tilt: number;
  tiltTo: number;
  /** The load's lean against the truck, forward and sideways, with its speed: a damped spring. */
  lean: number;
  leanV: number;
  roll: number;
  rollV: number;
  /** Distance rolled, for the wheels. */
  rolled: number;
  braking: boolean;
};

const WHEELBASE = 47;
const STEER_RATE = 5.2;
const MAST_RATE = 2.1;
/** The mast starts and stops softly over about this many levels. */
const MAST_EASE = 0.22;
const TILT_RATE = 3.6;
/** How far a load rides above where it stood, in levels. */
export const CARRY = 0.14;

export const STEP_S = 1 / 120;

export const newTruck = (pose: Pose): Truck => ({
  ...pose,
  v: 0,
  steer: 0,
  mast: 0,
  mastTo: 0,
  tilt: 0,
  tiltTo: 0,
  lean: 0,
  leanV: 0,
  roll: 0,
  rollV: 0,
  rolled: 0,
  braking: false,
});

export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const toward = (from: number, to: number, by: number) =>
  from < to ? Math.min(to, from + by) : Math.max(to, from - by);

/** The mast and the tilt cylinders. `far` slows the mast near both ends of a lift. */
export function stepForks(truck: Truck, dt: number): void {
  const left = Math.abs(truck.mastTo - truck.mast);
  truck.mast = toward(truck.mast, truck.mastTo, MAST_RATE * Math.min(1, 0.18 + left / MAST_EASE) * dt);
  truck.tilt = toward(truck.tilt, truck.tiltTo, TILT_RATE * dt);
}

/** The load leans against braking and out of turns, then settles. */
export function stepLean(truck: Truck, along: number, across: number, dt: number): void {
  const K = 90;
  const D = 9;
  truck.leanV += (-K * truck.lean - D * truck.leanV - along * 0.9) * dt;
  truck.lean = clamp(truck.lean + truck.leanV * dt, -5, 5);
  truck.rollV += (-K * truck.roll - D * truck.rollV - across * 0.9) * dt;
  truck.roll = clamp(truck.roll + truck.rollV * dt, -5, 5);
}

/** Turns the steered wheels toward `angle` at the rate a driver turns the wheel. */
export function stepSteer(truck: Truck, angle: number, dt: number): void {
  truck.steer = toward(truck.steer, angle, STEER_RATE * dt);
}

const at = { x: 0, y: 0, h: 0, k: 0 };
const ahead = { x: 0, y: 0, h: 0, k: 0 };

/** One step of a leg. `hold` keeps the truck in front of the stop until the forks are up. True once it has arrived. */
export function stepLeg(truck: Truck, leg: Leg, motion: Motion, dt: number, hold: boolean): boolean {
  const before = truck.v;
  const arrived = advance(leg, motion, dt, hold);
  const run = leg.runs[motion.run]!;
  poseAt(run, motion.s, at);
  // The driver turns in a little early, more so at speed, and already at rest before the next move.
  poseAt(run, Math.min(run.length, motion.s + 6 + motion.v * 0.07), ahead);
  const turn = wrap(at.h - truck.h);
  truck.x = at.x;
  truck.y = at.y;
  truck.h = wrap(at.h);
  truck.v = motion.v * run.gear;
  truck.rolled += truck.v * dt;
  truck.braking = Math.abs(truck.v) < Math.abs(before) - 60 * dt;
  stepSteer(truck, Math.atan(WHEELBASE * ahead.k), dt);
  stepLean(truck, (truck.v - before) / dt / 7, ((turn / dt) * truck.v) / 7, dt);
  return arrived;
}
