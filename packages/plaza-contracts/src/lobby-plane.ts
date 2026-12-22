/**
 * The plane that passes over the office now and then (v2.41 easter egg "Lihat ke atas").
 *
 * It is a pure function of the clock, so every browser in the office sees the same flight at the
 * same moment with no traffic, and the server can tell whether one was in the sky when someone
 * claims the deed. The clock is cut into slots of `PLANE_SLOT_MS`; each slot holds exactly one
 * flight that starts `0..PLANE_JITTER_MS` into it (seeded by the slot number), so two flights are
 * 12 to 20 minutes apart and the next one cannot be guessed from the last. Each flight has its
 * own heading, lane and altitude. Nothing here is stored.
 */

/** One flight per slot of 16 minutes. */
export const PLANE_SLOT_MS = 16 * 60_000;
/** A flight starts this much later than its slot, at most (so gaps are 16 min plus or minus 4). */
export const PLANE_JITTER_MS = 4 * 60_000;
/** How long a flight takes to cross the sky: a few seconds in each window. */
export const PLANE_FLIGHT_MS = 10_000;
/** The server and the browser credit "I saw it" this long either side of a flight (latency, clock skew). */
export const PLANE_SLACK_MS = 3_000;

export type PlaneFlight = {
  active: boolean;
  /** The slot number (`floor(ms / PLANE_SLOT_MS)`); every flight has its own. */
  slot: number;
  /** When this slot's flight starts, in epoch ms. */
  startMs: number;
  /** 0 at the start of the crossing to 1 at the end (0 while inactive). */
  progress: number;
  /** Direction of travel in radians, any way round: 0 is east (to the right on screen), y grows down. */
  heading: number;
  /** +1 when the plane crosses a window from left to right, -1 right to left (the sign of cos heading). */
  dir: 1 | -1;
  /** -1 to 1: how far to one side of the middle the ground track runs. */
  lane: number;
  /** 0 to 1: how high in the window the plane flies (0 top). */
  altitude: number;
};

/** A stable 0..1 number for (`slot`, `salt`): integer hash, no state. */
function unit(slot: number, salt: number): number {
  let h = Math.imul(slot ^ 0x9e3779b9, 2654435761) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** When the flight of `slot` starts. */
export const planeStart = (slot: number): number => slot * PLANE_SLOT_MS + Math.floor(unit(slot, 1) * PLANE_JITTER_MS);

/** The flight of `slot`'s fixed numbers (not its progress). */
function describe(out: PlaneFlight, slot: number): void {
  out.slot = slot;
  out.startMs = planeStart(slot);
  out.heading = unit(slot, 2) * Math.PI * 2;
  out.dir = Math.cos(out.heading) >= 0 ? 1 : -1;
  out.lane = unit(slot, 3) * 2 - 1;
  out.altitude = 0.1 + unit(slot, 4) * 0.4;
}

/**
 * Fills `out` with the plane at `ms` and returns it: the allocation-free form for the frame loop.
 * `active` is false (progress 0) outside the crossing, but the rest describes this slot's flight.
 */
export function planeInto(out: PlaneFlight, ms: number): PlaneFlight {
  describe(out, Math.floor(ms / PLANE_SLOT_MS));
  const t = ms - out.startMs;
  out.active = t >= 0 && t < PLANE_FLIGHT_MS;
  out.progress = out.active ? t / PLANE_FLIGHT_MS : 0;
  return out;
}

/** The plane at `ms` (epoch milliseconds), as a fresh object. */
export const planeAt = (ms: number): PlaneFlight =>
  planeInto({ active: false, slot: 0, startMs: 0, progress: 0, heading: 0, dir: 1, lane: 0, altitude: 0 }, ms);

/** The start of the first flight at or after `ms`. */
export function nextPlaneStart(ms: number): number {
  const slot = Math.floor(ms / PLANE_SLOT_MS);
  const here = planeStart(slot);
  return here + PLANE_FLIGHT_MS > ms ? here : planeStart(slot + 1);
}

/** Whether a flight is in the sky at `ms`, give or take `slackMs` (what the deed checks). */
export function planeNear(ms: number, slackMs = PLANE_SLACK_MS): boolean {
  const slot = Math.floor(ms / PLANE_SLOT_MS);
  for (let s = slot; s <= slot + 1; s++) {
    const start = planeStart(s);
    if (ms >= start - slackMs && ms < start + PLANE_FLIGHT_MS + slackMs) return true;
  }
  return false;
}
