import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * Shoe racks and mirrors (v2.35): where they stand. Both are local `prop` objects; what they do is
 * in plaza-ui (`world-wardrobe.tsx`), their still art in `room-art-wardrobe.ts`.
 *
 * - `shoerack`: the big rack at the reception lobby's entrance (a low dark-wood rack with a grey
 *   cushioned bench on top, a basket of guest sandals, a doormat and an umbrella stand), copied
 *   from the real office's entrance. `shoerack-small`: the rest area's garden door and the garden
 *   gate. Using one opens the quick shoe swap.
 * - `mirror`: a full-length wall mirror in a wooden frame. `vanity`: a small round mirror over the
 *   pantry counter. Their glass shows a live reflection of whoever stands in front.
 *
 * Placements are kept here, apart from the room tables, so a room's layout can move without
 * touching them and the room tables only spread `wardrobeObjects(id)` into their objects. The
 * contracts tests check every `stand` is on free floor, off doors, and that E picks it there.
 */

export const SHOE_RACK_BINDS = ["shoerack", "shoerack-small"] as const;
export const MIRROR_BINDS = ["mirror", "vanity"] as const;
/**
 * The gym's row of lockers (v2.36). It opens the same outfit panel as the mirrors (the try-on and
 * save one in world-wardrobe.tsx), so you can change into or out of your workout clothes there.
 */
export const LOCKER_BINDS = ["locker"] as const;

/** Rooms where the optional auto-swap puts slippers on (and takes them off again when you leave). */
export const COSY_ROOMS: readonly LobbyRoomId[] = ["rest", "garden", "musholla"];

/** A rack or mirror (a local `prop`); like `thing` in lobby-rooms.ts, but kept here so the two files never import each other. */
const item = (
  bind: (typeof SHOE_RACK_BINDS)[number] | (typeof MIRROR_BINDS)[number] | (typeof LOCKER_BINDS)[number],
  label: string,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
): RoomObject => ({ id: bind, kind: "prop", bind, label, x, y, w, h, stand });

const WARDROBE: Partial<Record<LobbyRoomId, readonly RoomObject[]>> = {
  // The reception lobby (layout 3): the rack against the glass front, right of the entrance and its
  // planter, the mirror on the top wall between the mailbox and the warehouse door.
  hallway: [
    item("shoerack", "Shoe rack", [1390, 662, 206, 70], { x: 1478, y: 632 }),
    item("mirror", "Mirror", [232, 14, 48, 84], { x: 232, y: 168 }),
  ],
  rest: [
    // Between the doors to the cafe and the garden.
    item("shoerack-small", "Shoe rack", [560, 684, 112, 50], { x: 616, y: 650 }),
    item("mirror", "Mirror", [696, 14, 48, 84], { x: 720, y: 168 }),
  ],
  // Just inside the gate from the rest area.
  garden: [item("shoerack-small", "Shoe rack", [46, 300, 104, 46], { x: 98, y: 376 })],
  // Over the counter, between the coffee machine and the water dispenser.
  pantry: [item("vanity", "Vanity mirror", [150, 30, 40, 48], { x: 170, y: 172 })],
  // The musholla's entrance (v2.36): shoes come off here, left of the door's mat.
  musholla: [item("shoerack-small", "Shoe rack", [50, 592, 112, 50], { x: 106, y: 566 })],
  // The gym's locker row on the right wall, over the bench seats; used from the aisle below the bench.
  gym: [item("locker", "Locker", [986, 540, 258, 122], { x: 1116, y: 690 })],
};

/** The shoe racks and mirrors of room `id`, spread into its `objects`. */
export const wardrobeObjects = (id: LobbyRoomId): readonly RoomObject[] => WARDROBE[id] ?? [];

export const isShoeRack = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && (SHOE_RACK_BINDS as readonly (string | undefined)[]).includes(object.bind);
export const isLocker = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && (LOCKER_BINDS as readonly (string | undefined)[]).includes(object.bind);
export const isMirror = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && (MIRROR_BINDS as readonly (string | undefined)[]).includes(object.bind);
