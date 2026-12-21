import type { LobbyRoomId } from "@plaza/contracts";

/**
 * The garage's vehicles: where each one is at any instant, worked out from the clock alone, so
 * every browser shows the same truck at the same spot with no network. vehicles-draw.ts draws them.
 *
 * One delivery every `CYCLE_S` seconds: the truck reverses in through the roller door in the right
 * wall, stops with its back doors at the dock lane, opens up, the forklift carries `CRATES` crates
 * from its tail to the warehouse's dock door in the left wall, the doors close and the truck drives
 * out forwards. Trucks take turns by colour. The pickup, the van, the flatbed and the second box
 * truck stay parked on their blocks (`GARAGE_BLOCKS` in contracts).
 *
 * Lobby units throughout. A vehicle's `x` is the middle of its length and `y` its ground line
 * (where the wheels touch); `dir` 1 has the cab on the right.
 */

export type VehicleKind = "boxtruck" | "pickup" | "van" | "flatbed" | "forklift";

export type VehiclePose = {
  id: string;
  kind: VehicleKind;
  x: number;
  y: number;
  dir: 1 | -1;
  colour: string;
  /** Units per second along x, signed (negative is moving left). */
  speed: number;
  /** Wheel turn in radians: distance travelled over the wheel's radius. */
  wheel: number;
  /** Body dip in units: a bounce when moving, a nod on braking. */
  bob: number;
  braking: boolean;
  reversing: boolean;
  engine: boolean;
  /** Box truck: back doors open, 0..1. */
  doors: number;
  /** Box truck: crates still in the back. Forklift: 1 while carrying one. */
  load: number;
  /** Forklift: forks raised, 0..1. */
  lift: number;
};

export const CYCLE_S = 300;
export const CRATES = 4;

/** The dock lane: the ground line the delivery truck and the forklift share. */
export const LANE_Y = 880;
/** Where the parked truck's back doors stop. */
export const TRUCK_TAIL_X = 520;
export const LENGTH: Record<VehicleKind, number> = {
  boxtruck: 380,
  pickup: 230,
  van: 220,
  flatbed: 300,
  forklift: 110,
};
export const WHEEL_R: Record<VehicleKind, number> = { boxtruck: 22, pickup: 17, van: 17, flatbed: 21, forklift: 13 };

const TRUCK_COLOURS = ["#2f6fb5", "#c8432f"] as const;
const OUTSIDE_X = 1600 + LENGTH.boxtruck / 2 + 40;
const PARKED_TRUCK_X = TRUCK_TAIL_X + LENGTH.boxtruck / 2;
/** The forklift waits by the dock door; it goes out of sight through the door at `INSIDE_X`. */
const FORK_PARK_X = 150;
const FORK_INSIDE_X = -70;
/** Where the forklift stops with its fork tips at the truck's tail. */
const FORK_PICK_X = TRUCK_TAIL_X - 4 - LENGTH.forklift / 2 - 30;

// The delivery's timeline, in seconds into the cycle.
const T_ARRIVE = 40;
const ARRIVE_S = 22;
const DOORS_S = 3;
const TRIP_S = 15;
const T_TRIPS = T_ARRIVE + ARRIVE_S + 2 + DOORS_S;
const T_DONE = T_TRIPS + CRATES * TRIP_S + 2;
const LEAVE_S = 14;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (t: number) => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
/** Position along an eased move and its speed (units per second). */
function move(from: number, to: number, t: number, duration: number): { x: number; speed: number } {
  const k = clamp01(t / duration);
  const x = from + (to - from) * easeInOut(k);
  const speed = k <= 0 || k >= 1 ? 0 : ((to - from) * 6 * k * (1 - k)) / duration;
  return { x, speed };
}

/** Which delivery `nowMs` falls in and how far into it, in seconds. */
export function cycleAt(nowMs: number): { index: number; t: number } {
  const s = nowMs / 1000;
  const index = Math.floor(s / CYCLE_S);
  return { index, t: s - index * CYCLE_S };
}

export const truckColour = (index: number): string => TRUCK_COLOURS[((index % 2) + 2) % 2]!;

/** A damped nod after a stop that ended `since` seconds ago. */
const nod = (since: number) => (since < 0 || since > 1.6 ? 0 : Math.sin(since * 9) * Math.exp(-since * 3.2) * 2.2);
/** A light bounce while rolling, faster with speed. */
const roll = (s: number, speed: number, seed: number) =>
  speed === 0 ? 0 : Math.sin(s * (6 + Math.abs(speed) / 40) + seed) * Math.min(1, Math.abs(speed) / 120) * 0.9;

/** The delivery truck now, or null while it is away. */
export function deliveryTruck(nowMs: number): VehiclePose | null {
  const { index, t } = cycleAt(nowMs);
  const s = nowMs / 1000;
  const base = {
    id: "delivery",
    kind: "boxtruck" as const,
    y: LANE_Y,
    dir: 1 as const,
    colour: truckColour(index),
    lift: 0,
  };
  const wheelAt = (x: number) => (x - OUTSIDE_X) / WHEEL_R.boxtruck;
  if (t < T_ARRIVE || t >= T_DONE + LEAVE_S) return null;
  if (t < T_ARRIVE + ARRIVE_S) {
    // Reversing in: it rolls back slowly at the end and stops.
    const m = move(OUTSIDE_X, PARKED_TRUCK_X, t - T_ARRIVE, ARRIVE_S);
    const k = (t - T_ARRIVE) / ARRIVE_S;
    return {
      ...base,
      x: m.x,
      speed: m.speed,
      wheel: wheelAt(m.x),
      bob: roll(s, m.speed, 1),
      braking: k > 0.6,
      reversing: true,
      engine: true,
      doors: 0,
      load: CRATES,
    };
  }
  if (t < T_DONE) {
    const doorsOpen = clamp01((t - (T_ARRIVE + ARRIVE_S + 2)) / DOORS_S);
    const doorsShut = clamp01((t - (T_DONE - DOORS_S)) / DOORS_S);
    const taken = Math.min(CRATES, Math.max(0, Math.floor((t - T_TRIPS + TRIP_S * 0.45) / TRIP_S)));
    return {
      ...base,
      x: PARKED_TRUCK_X,
      speed: 0,
      wheel: wheelAt(PARKED_TRUCK_X),
      bob: nod(t - (T_ARRIVE + ARRIVE_S)),
      braking: true,
      reversing: false,
      engine: true,
      doors: doorsOpen * (1 - doorsShut),
      load: CRATES - taken,
    };
  }
  // Driving out forwards, picking up speed.
  const k = clamp01((t - T_DONE) / LEAVE_S);
  const x = PARKED_TRUCK_X + (OUTSIDE_X - PARKED_TRUCK_X) * k * k;
  const speed = ((OUTSIDE_X - PARKED_TRUCK_X) * 2 * k) / LEAVE_S;
  return {
    ...base,
    x,
    speed,
    wheel: wheelAt(x),
    bob: roll(s, speed, 2),
    braking: false,
    reversing: false,
    engine: true,
    doors: 0,
    load: 0,
  };
}

/** The forklift now: parked by the dock, or on one of its trips to the truck's tail and back. */
export function forklift(nowMs: number): VehiclePose {
  const { t } = cycleAt(nowMs);
  const s = nowMs / 1000;
  const pose = (x: number, speed: number, load: number, lift: number, reversing: boolean): VehiclePose => ({
    id: "forklift",
    kind: "forklift",
    x,
    y: LANE_Y,
    dir: 1,
    colour: "#e9b824",
    speed,
    wheel: x / WHEEL_R.forklift,
    bob: roll(s, speed, 3) * 0.6,
    braking: speed === 0 && load > 0,
    reversing,
    engine: speed !== 0 || (t >= T_TRIPS && t < T_DONE),
    doors: 0,
    load,
    lift,
  });
  const trip = Math.floor((t - T_TRIPS) / TRIP_S);
  if (t < T_TRIPS || trip >= CRATES) return pose(FORK_PARK_X, 0, 0, 0, false);
  const u = t - T_TRIPS - trip * TRIP_S;
  const start = trip === 0 ? FORK_PARK_X : FORK_INSIDE_X;
  // Out to the tail (4 s), forks up with a crate (1.5 s), back through the dock door (5 s),
  // a moment inside, and (after the last crate) out again to the parking spot.
  if (u < 4) {
    const m = move(start, FORK_PICK_X, u, 4);
    return pose(m.x, m.speed, 0, 0, false);
  }
  if (u < 5.5) return pose(FORK_PICK_X, 0, (u - 4) / 1.5 > 0.4 ? 1 : 0, clamp01((u - 4) / 1.2), false);
  if (u < 10.5) {
    const m = move(FORK_PICK_X, FORK_INSIDE_X, u - 5.5, 5);
    return pose(m.x, m.speed, 1, 1, true);
  }
  if (trip < CRATES - 1 || u < 12) return pose(FORK_INSIDE_X, 0, 0, 0, false);
  const m = move(FORK_INSIDE_X, FORK_PARK_X, u - 12, 3);
  return pose(m.x, m.speed, 0, 0, false);
}

/** The vehicles that never move, on their parking blocks. */
export function parkedVehicles(nowMs: number): VehiclePose[] {
  const { index } = cycleAt(nowMs);
  const still = (id: string, kind: VehicleKind, x: number, y: number, dir: 1 | -1, colour: string): VehiclePose => ({
    id,
    kind,
    x,
    y,
    dir,
    colour,
    speed: 0,
    wheel: 0,
    bob: 0,
    braking: false,
    reversing: false,
    engine: false,
    doors: 0,
    load: kind === "boxtruck" ? CRATES : 0,
    lift: 0,
  });
  return [
    still("pickup", "pickup", 640, 268, 1, "#e9e4d8"),
    still("van", "van", 900, 262, -1, "#f4f6f8"),
    still("flatbed", "flatbed", 1210, 268, 1, "#3f7d52"),
    // The other colour from the one on the road now.
    still("yard-truck", "boxtruck", 1200, 538, -1, truckColour(index + 1)),
  ];
}

/** Every vehicle in `room` now, farthest (smallest ground line) first. Only the garage has any. */
export function vehiclesIn(room: LobbyRoomId, nowMs: number): VehiclePose[] {
  if (room !== "garage") return [];
  const out = parkedVehicles(nowMs);
  out.push(forklift(nowMs));
  const truck = deliveryTruck(nowMs);
  if (truck) out.push(truck);
  return out.sort((a, b) => a.y - b.y);
}

/** Today's deliveries from `fromMs`: the next `count` arrival times, for the delivery board. */
export function nextDeliveries(fromMs: number, count: number): { at: number; colour: string; index: number }[] {
  const { index, t } = cycleAt(fromMs);
  const first = t < T_ARRIVE ? index : index + 1;
  const out: { at: number; colour: string; index: number }[] = [];
  for (let i = first; out.length < count; i++)
    out.push({ at: (i * CYCLE_S + T_ARRIVE) * 1000, colour: truckColour(i), index: i });
  return out;
}

/** What the yard is doing now, in words, for the delivery board. */
export function yardStatus(nowMs: number): string {
  const { t } = cycleAt(nowMs);
  if (t < T_ARRIVE) return "Waiting for the next truck";
  if (t < T_ARRIVE + ARRIVE_S) return "Truck reversing in";
  if (t < T_DONE) return "Unloading at the dock";
  if (t < T_DONE + LEAVE_S) return "Truck leaving";
  return "Waiting for the next truck";
}
