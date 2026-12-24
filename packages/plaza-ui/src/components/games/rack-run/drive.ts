import { loadBox, overlap, RACK_RUN_LEVELS, TRUCK_BODY, TRUCK_SPEED, type Pose, type Rect } from "@plaza/contracts";

/**
 * How the truck drives: a counterbalance forklift with a fixed front axle and steered rear wheels, so
 * the tail swings out when it turns. Fixed small steps, no drawing and no game rules.
 */

/** What the driver asks for: both -1 to 1. Positive steer turns right going forward. */
export type Controls = { throttle: number; steer: number };

export type Truck = Pose & {
  /** Floor units a second, negative in reverse. */
  v: number;
  /** Steered angle of the rear wheels. */
  steer: number;
  /** Fork height in levels, 0 to 2, and where it is going. */
  mast: number;
  mastTo: number;
  /** The load's lean against the truck, forward and sideways, with its speed: a damped spring. */
  lean: number;
  leanV: number;
  roll: number;
  rollV: number;
  /** Distance rolled, for the wheels. */
  rolled: number;
  /** Against something since the last step. */
  touching: boolean;
};

const WHEELBASE = 40;
const MAX_STEER = 1.05;
const STEER_RATE = 3.4;
const STEER_BACK = 4.6;
const MAX_YAW = 2.4;
const ACCEL = 170;
const BRAKE = 330;
const COAST = 150;
const SCRAPE = 420;
/** This much overlap is contact, not a collision. */
const SLOP = 0.6;
const REVERSE = 105;
const LOADED = 0.86;
/** With the forks up the truck crawls, as the rules of any warehouse have it. */
const RAISED = 0.45;
const MAST_RATE = 1.9;
/** A hit slower than this is a touch, not a knock. */
export const KNOCK_SPEED = 42;

export const STEP_S = 1 / 120;

export const newTruck = (pose: Pose): Truck => ({
  ...pose,
  v: 0,
  steer: 0,
  mast: 0,
  mastTo: 0,
  lean: 0,
  leanV: 0,
  roll: 0,
  rollV: 0,
  rolled: 0,
  touching: false,
});

export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const toward = (from: number, to: number, by: number) =>
  from < to ? Math.min(to, from + by) : Math.max(to, from - by);

export const topSpeed = (truck: Truck, loaded: boolean) =>
  TRUCK_SPEED * (loaded ? LOADED : 1) * (1 - (1 - RAISED) * clamp(truck.mast, 0, 1));

export function stepMast(truck: Truck, dt: number): void {
  truck.mast = toward(truck.mast, clamp(truck.mastTo, 0, RACK_RUN_LEVELS - 1), MAST_RATE * dt);
}

/** The load leans against braking and out of turns, then settles. */
function stepLean(truck: Truck, along: number, across: number, dt: number): void {
  const K = 90;
  const D = 9;
  truck.leanV += (-K * truck.lean - D * truck.leanV - along * 0.9) * dt;
  truck.lean = clamp(truck.lean + truck.leanV * dt, -5, 5);
  truck.rollV += (-K * truck.roll - D * truck.rollV - across * 0.9) * dt;
  truck.roll = clamp(truck.roll + truck.rollV * dt, -5, 5);
}

/**
 * One fixed step. Moves the truck, then pushes it out of whatever it touches and lets it slide along.
 * Returns how hard it hit (floor units a second into the thing), 0 for no contact.
 */
export function stepTruck(
  truck: Truck,
  controls: Controls,
  solids: readonly Rect[],
  load: "none" | "pallet" | "long",
  dt = STEP_S,
): number {
  const loaded = load !== "none";
  const top = topSpeed(truck, loaded);
  const { throttle } = controls;
  const before = truck.v;

  if (throttle > 0.02)
    truck.v =
      truck.v < 0
        ? toward(truck.v, 0, BRAKE * dt)
        : toward(truck.v, top * throttle, (truck.v > top * throttle ? COAST : ACCEL) * dt);
  else if (throttle < -0.02) {
    const back = Math.max(-REVERSE, -top) * -throttle;
    truck.v =
      truck.v > 0 ? toward(truck.v, 0, BRAKE * dt) : toward(truck.v, back, (truck.v < back ? COAST : ACCEL) * dt);
  } else truck.v = toward(truck.v, 0, COAST * dt);

  // The faster it goes, the less the wheels turn: it never spins on the spot at speed.
  const limit = Math.min(MAX_STEER, Math.atan((MAX_YAW * WHEELBASE) / Math.max(1, Math.abs(truck.v))));
  const want = controls.steer * limit;
  const returning = Math.abs(want) < Math.abs(truck.steer) || want * truck.steer < 0;
  truck.steer = toward(truck.steer, want, (returning ? STEER_BACK : STEER_RATE) * dt);

  const yaw = (truck.v * Math.tan(truck.steer)) / WHEELBASE;
  const mid = truck.h + (yaw * dt) / 2;
  const { x, y, h } = truck;
  truck.x += Math.cos(mid) * truck.v * dt;
  truck.y += Math.sin(mid) * truck.v * dt;
  truck.h = wrap(truck.h + yaw * dt);
  truck.rolled += truck.v * dt;

  let hit = 0;
  const vx = Math.cos(mid) * truck.v;
  const vy = Math.sin(mid) * truck.v;
  const box = loaded ? loadBox(load === "long") : null;
  let nx = 0;
  let ny = 0;
  /** Pushes the truck out of what it is in. False when it cannot get out: wedged between two things. */
  const settle = () => {
    for (let pass = 0; pass < 6; pass++) {
      let clear = true;
      for (const rect of solids)
        for (let part = 0; part < 2; part++) {
          const shape = part === 0 ? TRUCK_BODY : box;
          const push = shape && overlap(truck, shape, rect);
          const depth = push ? Math.hypot(push.x, push.y) : 0;
          if (!push || depth <= SLOP) continue;
          clear = false;
          nx = push.x / depth;
          ny = push.y / depth;
          // Stops just inside, so a truck resting against two things does not count as wedged.
          truck.x += nx * (depth - SLOP * 0.5);
          truck.y += ny * (depth - SLOP * 0.5);
          hit = Math.max(hit, -(vx * nx + vy * ny), Math.abs(yaw) * 30 - 40);
        }
      if (clear) return true;
    }
    return false;
  };
  let clear = settle();
  if (!clear) {
    // No room to turn here: go straight instead.
    truck.x = x + Math.cos(h) * truck.v * dt;
    truck.y = y + Math.sin(h) * truck.v * dt;
    truck.h = h;
    clear = settle();
  }
  if (!clear) {
    // Wedged between two things: stay where it stood, which was free.
    truck.x = x;
    truck.y = y;
    truck.h = h;
    truck.v = 0;
    hit = Math.max(hit, 1);
  } else if (hit > 0) {
    // The first touch takes the speed that went into it; after that it scrapes along and turns with the wall.
    const into = Math.min(1, hit / Math.max(1, Math.abs(truck.v)));
    if (truck.touching) truck.v = toward(truck.v, 0, SCRAPE * into * dt);
    else truck.v *= 1 - into * 0.9;
    const along = nx * -Math.sin(truck.h) + ny * Math.cos(truck.h);
    if (into < 0.8) truck.h = wrap(truck.h + Math.sign(along * truck.v) * into * 1.6 * dt);
  }
  truck.touching = !clear || hit > 0;

  stepLean(truck, (truck.v - before) / dt / 6, (yaw * truck.v) / 6, dt);
  return Math.max(0, hit);
}

/** The stick keeps going the way it goes until the push is clearly the other way, so it never dithers. */
const TO_REVERSE = 2.2;
const TO_FORWARD = 1.5;

/**
 * A stick pushed toward `angle` on the floor by `push` (0 to 1), turned into pedals and wheel: the truck
 * turns to go that way, and backs up when the push is behind it. `reversing` is what it did last.
 */
export function stickControls(
  heading: number,
  angle: number,
  push: number,
  reversing: boolean,
): Controls & { reversing: boolean } {
  if (push < 0.12) return { throttle: 0, steer: 0, reversing: false };
  const off = wrap(angle - heading);
  const back = Math.abs(off) > (reversing ? TO_FORWARD : TO_REVERSE);
  const error = back ? wrap(off + Math.PI) : off;
  const ease = 1 - 0.6 * Math.min(1, Math.abs(error) / 1.2);
  const steer = clamp(error * 2, -1, 1);
  return back
    ? { throttle: -push * ease, steer: -steer, reversing: true }
    : { throttle: push * ease, steer, reversing: false };
}
