import { doorAt, inUseRange, objectById, roomById, type LobbyRoomId, type RoomDoor } from "@plaza/contracts";
import { roomEntryPoint, roomRoute, type Hop } from "./map-model";

/**
 * A walk across the building started from the map: "take me to the gym". It plans the doors and
 * lifts once (`roomRoute`), then, frame by frame in the room you are in, walks to the next door or
 * lift and asks for it. The browser's own room-change cooldown (door-gate.ts, the session) decides
 * when a request may go out, so the journey just keeps asking and never floods: a refused or
 * waiting request is retried on a later frame. Any key, the stick or a tap elsewhere cancels it.
 *
 * Pure apart from one module-level store, so the planning and the per-frame decision are tested
 * without a canvas.
 */

type Point = { x: number; y: number };

export type JourneyTarget = {
  room: LobbyRoomId;
  /** Where to end up in that room; null: the room's arrival area. */
  at: Point | null;
  /** What the person picked, for the toast ("Walking to the Gym"). */
  label: string;
};

export type Journey = {
  target: JourneyTarget;
  startedAt: number;
  /** The way from where you came into this room: kept while you walk through it, so it never changes its mind. */
  plan?: { room: LobbyRoomId; route: Hop[] | null };
};

/** A journey nobody finished this long after it began is given up (a full room, a stuck route). */
export const JOURNEY_MAX_MS = 90_000;
/** Close enough to a door or lift's spot to ask for it. */
export const DOOR_ASK_RANGE = 36;

let current: Journey | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

export const journeyNow = (): Journey | null => current;
export const subscribeJourney = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Starts a journey from `from`. False when no route exists (nothing starts). */
export function startJourney(target: JourneyTarget, from: LobbyRoomId, now: number): boolean {
  if (roomRoute(from, target.room) === null) return false;
  current = { target, startedAt: now };
  emit();
  return true;
}

export function cancelJourney(): void {
  if (!current) return;
  current = null;
  emit();
}

/** What the frame loop should do this frame. */
export type JourneyAction =
  | { kind: "none" }
  /** Walk to this point of the room you are in (once: ask again only when the room or the target changes). */
  | { kind: "walk"; to: Point; key: string }
  | { kind: "door"; door: RoomDoor }
  | { kind: "lift"; object: string; floor: Extract<Hop, { kind: "lift" }>["floor"] }
  | { kind: "done" }
  | { kind: "cancel" };

export type JourneyInput = {
  room: LobbyRoomId;
  pos: Point;
  now: number;
  /** A request is in flight, or the fade is up: nothing is asked. */
  travelling: boolean;
};

const reached = (a: Point, b: Point, range: number) => Math.hypot(a.x - b.x, a.y - b.y) <= range;

/**
 * The next thing to do. Re-plans from wherever you are, so a journey survives being pushed into a
 * different room (a second tab, a reconnect) and is dropped only when there is no way any more.
 */
export function journeyAction(journey: Journey, input: JourneyInput): JourneyAction {
  const { target } = journey;
  if (input.now - journey.startedAt > JOURNEY_MAX_MS) return { kind: "cancel" };
  if (journey.plan?.room !== input.room)
    journey.plan = { room: input.room, route: roomRoute(input.room, target.room, input.pos) };
  const { route } = journey.plan;
  if (route === null) return { kind: "cancel" };
  if (route.length === 0) {
    const end = target.at ?? roomEntryPoint(roomById(target.room));
    return reached(input.pos, end, 14) ? { kind: "done" } : { kind: "walk", to: end, key: `${input.room}:end` };
  }
  if (input.travelling) return { kind: "none" };
  const hop = route[0]!;
  const room = roomById(input.room);
  if (hop.kind === "door") {
    const door = room.doors.find((candidate) => candidate.id === hop.door);
    if (!door) return { kind: "cancel" };
    // Standing in its area (or right at it): ask. The area is where a walk into the door ends.
    if (doorAt(room, input.pos, DOOR_ASK_RANGE)?.id === door.id) return { kind: "door", door };
    return {
      kind: "walk",
      to: { x: door.x + door.w / 2, y: door.y + door.h / 2 },
      key: `${input.room}:door:${door.id}`,
    };
  }
  const lift = objectById(room, hop.object);
  if (!lift) return { kind: "cancel" };
  if (inUseRange(lift, input.pos)) return { kind: "lift", object: lift.id, floor: hop.floor };
  return { kind: "walk", to: { x: lift.stand.x, y: lift.stand.y }, key: `${input.room}:lift:${lift.id}` };
}
