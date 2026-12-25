import { curvedPlace, curvedStand } from "./lobby-curve.ts";
import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Desk phones (v2.35): where they stand. Each is a local `prop` with bind `deskphone`; what it does
 * is in plaza-ui (`world-phone.tsx`: the panel, the lifted handset, the ring), its still art in
 * `room-art-phone.ts`. Using one opens the phone panel, which places a real voice or video call
 * through the host's chat calls (`HostLobbyTools.phone`); Plaza alone has no calls and says so.
 *
 * Placements are kept here, apart from the room tables (like lobby-wardrobe.ts), so a room's
 * layout can move without touching them; the room tables only spread `phoneObjects(id)` into their
 * objects. The contracts tests check every `stand` is on free floor, off doors, and that E picks
 * the phone there.
 */

export const DESK_PHONE_BIND = "deskphone";

/** A phone (a local `prop`); like `thing` in lobby-rooms.ts, but kept here so the two files never import each other. */
const phone = (
  id: string,
  label: string,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
): RoomObject => ({ id, kind: "prop", bind: DESK_PHONE_BIND, label, x, y, w, h, stand });

const curved = curvedPlace("a4", -23);
const PHONES: Partial<Record<LobbyRoomId, readonly RoomObject[]>> = {
  // On the counter of the reception desk, left of the monitor; used from the floor in front of
  // the desk's left wing (the receptionist's own spot is the middle).
  hallway: [phone("phone", "Reception phone", [540, 226, 22, 16], { x: 544, y: 334 })],
  // On the curved desk's first place, where the desk gadgets sit; used from the aisle to its left.
  office: [phone("phone", "Desk phone", [curved.x - 37, curved.y - 54, 22, 16], curvedStand("a4"))],
};

/** The desk phones of room `id`, spread into its `objects`. */
export const phoneObjects = (id: LobbyRoomId): readonly RoomObject[] => PHONES[id] ?? [];

export const isDeskPhone = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && object.bind === DESK_PHONE_BIND;
