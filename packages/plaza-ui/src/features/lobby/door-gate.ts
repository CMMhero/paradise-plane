import { doorAt, type LobbyRoomDef, type RoomDoor } from "@plaza/contracts";

/**
 * When walking into a door counts. Walking into a door's floor area takes you through it, but only
 * once you have been somewhere else first: on arriving in a room (through a door, the lift, a
 * reconnect) the gate is shut until you have stepped out of every door area, and it stays shut for
 * `DOOR_COOLDOWN_MS` whatever you do. Without it, someone who arrived standing in or next to a door
 * (or holding a key, or with a tapped walk left over from the last room) was bounced straight on
 * into the neighbouring room.
 *
 * Pure and per room: lobby-canvas.tsx keeps one per arrival and asks it every frame.
 */

/** After arriving, no door fires for this long. */
export const DOOR_COOLDOWN_MS = 800;
/** Out of a door area means this far out of it, so standing on its edge does not count as leaving. */
export const DOOR_REARM_MARGIN = 6;

export type DoorGate = {
  /** Shut until `armedAt`, then until the person has been out of every door area. */
  armedAt: number;
  /** Left every door area since arriving. */
  cleared: boolean;
};

export const createDoorGate = (now: number): DoorGate => ({ armedAt: now + DOOR_COOLDOWN_MS, cleared: false });

/** Shuts the gate again, as on arriving. */
export function resetDoorGate(gate: DoorGate, now: number): void {
  gate.armedAt = now + DOOR_COOLDOWN_MS;
  gate.cleared = false;
}

/**
 * The door to go through this frame, or null. `moving`: the person walked this frame (standing in
 * a door never takes you through). A door that fires shuts the gate, so a door answered `full` or
 * `far` is not asked again until the person steps out and back in.
 */
export function doorToEnter(
  gate: DoorGate,
  room: LobbyRoomDef,
  pos: { x: number; y: number },
  moving: boolean,
  now: number,
): RoomDoor | null {
  if (!gate.cleared) {
    if (!doorAt(room, pos, DOOR_REARM_MARGIN)) gate.cleared = true;
    return null;
  }
  if (now < gate.armedAt || !moving) return null;
  const door = doorAt(room, pos);
  if (!door) return null;
  resetDoorGate(gate, now);
  return door;
}
