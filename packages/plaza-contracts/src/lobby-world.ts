import { LOBBY_FLOORS, floorById, floorOf, type LobbyFloor, type LobbyFloorId } from "./lobby-floors.ts";
import { LOBBY_ROOMS, roomById, type LobbyRoomDef, type LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Helpers that need both the rooms and the floors. Kept apart from lobby-floors.ts, which holds
 * data only so lobby.ts can import it.
 */

/** The room's lift, or null when it has none. */
export const liftOf = (room: Pick<LobbyRoomDef, "objects">): RoomObject | null =>
  room.objects.find((object) => object.kind === "lift") ?? null;

/**
 * Where riding `lift` in `from` to `floor` goes: that floor's landing room. Null when the object
 * is not a lift of `from`, or the person is already on that floor.
 */
export function liftDestination(from: LobbyRoomDef, liftId: string, floor: LobbyFloorId): LobbyRoomId | null {
  const lift = from.objects.find((object) => object.id === liftId);
  if (!lift || lift.kind !== "lift" || floorOf(from.id) === floor) return null;
  return floorById(floor).landing;
}

/** Where someone stepping out of the lift in `room` stands, facing out of it. */
export function liftArrival(room: LobbyRoomDef): { arrive: { x: number; y: number }; facing: "down" } | null {
  const lift = liftOf(room);
  return lift ? { arrive: lift.stand, facing: "down" } : null;
}

/** The floors bottom up, each with its rooms in `ROOM_FLOOR` order, for the room picker and the lift. */
export function roomsByFloor(): { floor: LobbyFloor; rooms: LobbyRoomDef[] }[] {
  return LOBBY_FLOORS.map((floor) => ({
    floor,
    rooms: LOBBY_ROOMS.filter((room) => floorOf(room.id) === floor.id),
  }));
}

/** The floor a room is on, as a record (name and short label). */
export const floorOfRoom = (room: LobbyRoomId): LobbyFloor => floorById(floorOf(room));

/** Every room the lift serves: one landing per floor. */
export const liftLandings = (): LobbyRoomDef[] => LOBBY_FLOORS.map((floor) => roomById(floor.landing));
