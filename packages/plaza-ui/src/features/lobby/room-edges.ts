import { doorSide, isNeighbour, roomById, type LobbyRoomDef } from "@plaza/contracts";

/** How far over the edge the camera may look, where the next room is. Not at the front: the bar is there. */
export const EDGE_LOOK = 60;
export type Edges = { left: number; right: number; top: number };

const edges = new WeakMap<LobbyRoomDef, Edges>();
export function edgesOf(room: LobbyRoomDef): Edges {
  let found = edges.get(room);
  if (!found) {
    found = { left: 0, right: 0, top: 0 };
    for (const door of room.doors) {
      const side = doorSide(room, door);
      if (side !== "bottom" && isNeighbour(room, roomById(door.to), door)) found[side] = EDGE_LOOK;
    }
    edges.set(room, found);
  }
  return found;
}
