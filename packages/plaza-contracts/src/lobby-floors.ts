import { z } from "zod";
import type { LobbyRoomId } from "./lobby.ts";

/**
 * The lobby building's floors. Every room sits on one floor (`ROOM_FLOOR`, the one table to edit
 * when a room moves). Rooms on a floor link to each other by doors; floors link by the lift: a
 * lift object (see lobby-objects.ts) in each floor's `landing` room opens a floor picker and takes
 * you to the landing of the floor you pick, coming out at that room's lift.
 *
 * This file holds data only and imports no values from lobby.ts, so lobby.ts can import it.
 */

/** Bottom floor first. Ids are only ever added; a new floor also needs its row in `FLOOR_INFO`. */
export const LOBBY_FLOOR_IDS = ["ground", "l1", "l2", "l3"] as const;
export const LobbyFloorId = z.enum(LOBBY_FLOOR_IDS);
export type LobbyFloorId = z.infer<typeof LobbyFloorId>;

export type LobbyFloor = {
  id: LobbyFloorId;
  name: string;
  /** On the lift's buttons: G, 1, 2, 3. */
  short: string;
  blurb: string;
  /** The room the lift opens into on this floor. It must have a `lift` object. */
  landing: LobbyRoomId;
};

/** Each floor's details. A floor id without a row here fails the type check. */
const FLOOR_INFO: Readonly<Record<LobbyFloorId, Omit<LobbyFloor, "id">>> = {
  ground: {
    name: "Ground floor",
    short: "G",
    blurb: "The reception lobby, the warehouse, the garage yard, the archive and the restrooms.",
    landing: "hallway",
  },
  l1: {
    name: "Level 1",
    short: "1",
    blurb: "Monitor office, the Valve meeting room, training room, the focus library and the server room.",
    landing: "office",
  },
  l2: {
    name: "Level 2",
    short: "2",
    blurb: "The lounge by the lift, the pantry and the Flange and Pipe meeting rooms.",
    landing: "lounge",
  },
  l3: {
    name: "Level 3",
    short: "3",
    blurb: "The top: rest area, the cafe with its terrace, the roof garden, the gym and the musholla.",
    landing: "rest",
  },
};

/** Bottom floor first (`LOBBY_FLOOR_IDS` order): the lift panel lists them top floor first. */
export const LOBBY_FLOORS: readonly LobbyFloor[] = LOBBY_FLOOR_IDS.map((id) => ({ id, ...FLOOR_INFO[id] }));

/**
 * Which floor each room is on. The order inside a floor is the order the room picker lists them.
 * Adding a room id to `LOBBY_ROOM_IDS` without a row here fails the type check.
 */
export const ROOM_FLOOR: Readonly<Record<LobbyRoomId, LobbyFloorId>> = {
  hallway: "ground",
  warehouse: "ground",
  garage: "ground",
  archive: "ground",
  "restroom-men": "ground",
  "restroom-women": "ground",
  stairwell: "ground",
  office: "l1",
  "meeting-valve": "l1",
  training: "l1",
  library: "l1",
  server: "l1",
  // v2.48, as in the real building: the canteen, the roof garden and the gym are together at the top.
  lounge: "l2",
  pantry: "l2",
  meeting: "l2",
  "meeting-pipe": "l2",
  rest: "l3",
  cafe: "l3",
  garden: "l3",
  gym: "l3",
  musholla: "l3",
};

export const floorOf = (room: LobbyRoomId): LobbyFloorId => ROOM_FLOOR[room];

export const floorById = (id: LobbyFloorId): LobbyFloor => LOBBY_FLOORS.find((floor) => floor.id === id)!;

/** The rooms on `floor`, in `ROOM_FLOOR` order. */
export const roomsOnFloor = (floor: LobbyFloorId): LobbyRoomId[] =>
  (Object.keys(ROOM_FLOOR) as LobbyRoomId[]).filter((room) => ROOM_FLOOR[room] === floor);

const isRoomId = (value: string | null): value is LobbyRoomId => value !== null && Object.hasOwn(ROOM_FLOOR, value);

/**
 * The room a lobby link asks for: `?room=warehouse`, or `?floor=l1` for that floor's landing.
 * A room wins over a floor; anything unknown is ignored (null).
 */
export function roomFromQuery(search: string): LobbyRoomId | null {
  const params = new URLSearchParams(search);
  const room = params.get("room");
  if (isRoomId(room)) return room;
  const floor = LobbyFloorId.safeParse(params.get("floor"));
  return floor.success ? floorById(floor.data).landing : null;
}
