import { curvedPlace, curvedStand } from "./lobby-curve.ts";
import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Sticky note pads (v2.35): where they lie. Each is a local `prop` with bind `stickypad`; what it
 * does is in plaza-ui (`world-stickies.tsx`: the panel, the curling top sheet, the flutter), its
 * still art in `room-art-stickies.ts`. Using one opens the Stickies panel, which shows the person's
 * real stickies from the host (`HostLobbyTools.StickyNotes`, in Space its own stickies widget);
 * Plaza alone has no stickies and says so.
 *
 * Placements are kept here, apart from the room tables (like lobby-phone.ts), so a room's layout
 * can move without touching them; the room tables only spread `stickyPadObjects(id)` into their
 * objects. The contracts tests check every `stand` is on free floor, off doors, and that E picks
 * the pad there.
 */

export const STICKY_PAD_BIND = "stickypad";

/** A pad (a local `prop`); like `thing` in lobby-rooms.ts, but kept here so the two files never import each other. */
const pad = (
  id: string,
  label: string,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
): RoomObject => ({ id, kind: "prop", bind: STICKY_PAD_BIND, label, x, y, w, h, stand });

/**
 * On an office or library desk anchored at `x`, `y` (lobby-rooms.ts `DESK_CHAIR_RISE`): in the
 * gadget corner left of the middle (where `deskGadget` puts its gadgets, so only desks without one
 * get a pad), used from the floor in front of the desk.
 */
const deskPad = (id: string, x: number, y: number): RoomObject =>
  pad(id, "Sticky notes", [x - 34, y - 54, 18, 14], { x: x - 42, y: y + 4 });

const curvePad = (id: string, at: Parameters<typeof curvedPlace>[0]): RoomObject => {
  const { x, y } = curvedPlace(at, -25);
  return pad(id, "Sticky notes", [x - 34, y - 54, 18, 14], curvedStand(at, 42));
};

const PADS: Partial<Record<LobbyRoomId, readonly RoomObject[]>> = {
  // On the right wing of the reception counter, mirroring the phone on the left wing; used from
  // the floor in front of it.
  hallway: [pad("stickies", "Reception sticky notes", [760, 228, 18, 14], { x: 776, y: 334 })],
  // Three desks without a gadget: one in the front row, two along the curved desk.
  office: [deskPad("stickies-1", 416, 320), curvePad("stickies-2", "b5"), curvePad("stickies-3", "c4")],
  // On the meeting table's right side between the notepads of the first and second chairs; used
  // from between those chairs.
  meeting: [pad("stickies", "Sticky notes", [496, 282, 16, 14], { x: 554, y: 289 })],
  "meeting-valve": [pad("stickies", "Sticky notes", [448, 282, 16, 14], { x: 506, y: 289 })],
  "meeting-pipe": [pad("stickies", "Sticky notes", [448, 282, 16, 14], { x: 506, y: 289 })],
  // The end desk of the library's front row (chair at 488, 232, the desk below it: anchor 488, 294).
  library: [deskPad("stickies", 488, 294)],
};

/** The sticky note pads of room `id`, spread into its `objects`. */
export const stickyPadObjects = (id: LobbyRoomId): readonly RoomObject[] => PADS[id] ?? [];

export const isStickyPad = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && object.bind === STICKY_PAD_BIND;
