import { doorSide } from "./lobby-rooms.ts";
import type { LobbyRoomDef, LobbyRoomId, RoomDoor } from "./lobby.ts";

/**
 * The building's floor plans (v2.48): where each room lies on its floor, in lobby units, as if the floor were one
 * big map cut into screens. Rooms that share a door share that wall, at the same place along it, so going out on the
 * right brings you in on the left of the next room at the same height.
 *
 * The lift is at (0, 0) of every floor (its doors' middle, the back wall's top), so the floors lie over each other as
 * in a building. The fire stairs are just left of it on every floor; their room runs up behind that wall and is on no
 * plan, nor is what the lift and the stairs do: they go up and down.
 *
 * Move a door and its room moves here too: `lobby-plan.test.ts` holds the doors to it. The map, the way the camera
 * slides through a door and what is seen through one all read it.
 */
export const ROOM_PLAN: Readonly<Partial<Record<LobbyRoomId, { x: number; y: number }>>> = {
  // Ground. The warehouse and the garage lie behind the lobby, the archive behind the warehouse.
  hallway: { x: -960, y: 0 },
  warehouse: { x: -2080, y: -1024 },
  garage: { x: -480, y: -960 },
  archive: { x: -3232, y: -1024 },
  "restroom-men": { x: 960, y: 0 },
  "restroom-women": { x: 960, y: 380 },
  // Level 1. The library to the left of the office, training and the servers to the right, Valve before it.
  office: { x: -144, y: 0 },
  library: { x: -1264, y: -100 },
  training: { x: 1328, y: -412 },
  server: { x: 1328, y: 420 },
  "meeting-valve": { x: 390, y: 896 },
  // Level 2. The pantry left of the lounge, Pipe and Flange before it.
  lounge: { x: -124, y: 0 },
  pantry: { x: -1084, y: 115 },
  "meeting-pipe": { x: -400, y: 832 },
  meeting: { x: 432, y: 832 },
  // Level 3. Cafe, garden and gym in a row; the rest area behind the cafe and the garden, the musholla beside it.
  rest: { x: -920, y: 0 },
  musholla: { x: 232, y: 64 },
  cafe: { x: -1495, y: 768 },
  garden: { x: -71, y: 768 },
  gym: { x: 2041, y: 911 },
};

type Placed = Pick<LobbyRoomDef, "id" | "size" | "walk">;
type WallSide = ReturnType<typeof doorSide>;
/** The wall you come in by after going out of one. */
export const OPPOSITE: Readonly<Record<WallSide, WallSide>> = {
  left: "right",
  right: "left",
  top: "bottom",
  bottom: "top",
};

/** `p` of `room` on the plan of its floor, or null for a room that is on none. */
export function onPlan(room: Pick<LobbyRoomDef, "id">, p: { x: number; y: number }): { x: number; y: number } | null {
  const at = ROOM_PLAN[room.id];
  return at ? { x: at.x + p.x, y: at.y + p.y } : null;
}

/** Where a door is on the plan: the middle of the opening, in the wall it goes through. */
export function doorOnPlan(room: Placed, door: RoomDoor): { x: number; y: number } | null {
  const side = doorSide(room, door);
  return onPlan(room, {
    x: side === "left" ? 0 : side === "right" ? room.size.width : door.x + door.w / 2,
    y: side === "top" ? 0 : side === "bottom" ? room.size.height : door.y + door.h / 2,
  });
}

/** Whether `door` of `from` goes through a wall shared with `to`: not the lift's or the fire stairs' way. */
export const isNeighbour = (from: Placed, to: Pick<LobbyRoomDef, "id">, door: RoomDoor): boolean =>
  door.kind !== "fire" && door.to === to.id && ROOM_PLAN[from.id] !== undefined && ROOM_PLAN[to.id] !== undefined;
