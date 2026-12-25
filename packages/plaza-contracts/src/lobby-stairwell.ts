import type { LobbyRoomDef, RoomDoor } from "./lobby.ts";
import { sideDoor } from "./lobby-rooms.ts";
import { WELL, WELL_FLIGHTS, WELL_FLOORS, WELL_HEIGHT } from "./lobby-stairs.ts";

/**
 * The fire stairs' room (v2.48, see lobby-stairs.ts): bare concrete, one landing per floor of the lift with a fire
 * door each, and at the bottom a way out to the garage yard. An ordinary way to get around: no alarm, no wait.
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

const walk = { minX: 34, minY: WELL.top, maxX: WELL.width - 34, maxY: WELL_HEIGHT - 26 };
const doors: RoomDoor[] = [
  ...WELL_FLOORS.map(({ room, y }, i): RoomDoor => ({
    // Each floor's door is across from the flight that comes up to it.
    ...sideDoor(room, i % 2 === 0 ? "right" : "left", walk, y + 18, 68),
    kind: "fire",
  })),
  { ...sideDoor("garage", "right", walk, WELL_FLOORS[3]!.y + 18, 68), kind: "fire" },
];

export const STAIRWELL: LobbyRoomDef = {
  id: "stairwell",
  name: "Fire Stairs",
  emoji: "🏃",
  blurb:
    "Concrete steps from the ground to the roof, with a fire door on every floor and a way out to the garage yard.",
  capacity: 32,
  layout: 1,
  size: { width: WELL.width, height: WELL_HEIGHT },
  walk,
  spawn: { x: 180, y: WELL_FLOORS[3]!.y + 40, w: 80, h: 30 },
  doors,
  seats: [],
  areas: [],
  objects: [],
  flights: WELL_FLIGHTS,
  pomodoro: false,
};
