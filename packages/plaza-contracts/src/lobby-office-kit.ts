import type { LobbyRoomId } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";

/**
 * The office kit (v2.35): hand sanitizers, first aid kits, candy jars, printers and filing
 * cabinets, where they stand. Each is a local `prop` whose `bind` picks its art and what it does
 * in plaza-ui (`world-office-kit.ts`: the live motion, the sayings and the shared replays; still art
 * in `room-art-office-kit.ts`). A use runs at once in the browser and goes to the room as a `prop`
 * play (lobby-props.ts), so everyone in the room sees the pump, the door, the page coming out.
 *
 * Placements are kept here, apart from the room tables (like lobby-phone.ts), so a room's layout can
 * move without touching them; the room tables only spread `officeKitObjects(id)` into their objects.
 * Tests check every `stand` is on free floor, off doors (and out of the door range E prefers), and
 * that E picks the thing there.
 */

export const OFFICE_KIT_BINDS = {
  /** A wall-mounted gel dispenser. */
  sanitizer: "sanitizer",
  /** The same dispenser on a floor stand. */
  sanitizerStand: "sanitizerstand",
  firstAid: "firstaid",
  candyJar: "candyjar",
  printer: "printer",
  fileCabinet: "filecabinet",
} as const;

export type OfficeKitBind = (typeof OFFICE_KIT_BINDS)[keyof typeof OFFICE_KIT_BINDS];

/** The kit's kinds of gadget, for the feat (both dispensers count as one). */
export type OfficeKitKind = "sanitizer" | "firstaid" | "candyjar" | "printer" | "filecabinet";

const BIND_SET: ReadonlySet<string> = new Set(Object.values(OFFICE_KIT_BINDS));

/** A kit gadget (a local `prop`); like `thing` in lobby-rooms.ts, kept here so the two files never import each other. */
const kit = (
  bind: OfficeKitBind,
  id: string,
  label: string,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
): RoomObject => ({ id, kind: "prop", bind, label, x, y, w, h, stand });

const B = OFFICE_KIT_BINDS;
/** Sizes: a wall dispenser, a floor-stand dispenser, the wall cabinet, a jar, a copier, a cabinet. */
const WALL_GEL = { w: 14, h: 26 } as const;
const STAND_GEL = { w: 16, h: 44 } as const;
const AID = { w: 26, h: 24 } as const;
const JAR = { w: 14, h: 18 } as const;
const COPIER = { w: 56, h: 50 } as const;
const CABINET = { w: 34, h: 58 } as const;

const KIT: Partial<Record<LobbyRoomId, readonly RoomObject[]>> = {
  hallway: [
    // On the wall right of the lift, clear of the fire door.
    kit(B.sanitizer, "sanitizer-lift", "Hand sanitizer", [1033, 40, WALL_GEL.w, WALL_GEL.h], { x: 1040, y: 172 }),
    // On the reception counter's left wing, between the phone and the monitor.
    kit(B.candyJar, "candy", "Candy jar", [588, 224, JAR.w, JAR.h], { x: 600, y: 334 }),
    // Against the wall under the digital clock, past the directory.
    kit(B.printer, "printer", "Copier", [1150, 96, COPIER.w, COPIER.h], { x: 1178, y: 196 }),
  ],
  lounge: [
    // By the lift since v2.48, between the TV and the light switch.
    kit(B.sanitizer, "sanitizer", "Hand sanitizer", [374, 18, WALL_GEL.w, WALL_GEL.h], { x: 376, y: 156 }),
  ],
  office: [
    // On a floor stand right of the lift, under the digital clock.
    kit(B.sanitizerStand, "sanitizer", "Hand sanitizer", [208, 96, STAND_GEL.w, STAND_GEL.h], { x: 216, y: 190 }),
    // On the wall past the team board.
    kit(B.firstAid, "firstaid", "First aid kit", [1402, 30, AID.w, AID.h], { x: 1384, y: 152 }),
    // On the middle-row desk anchored at 512, 460 (a desk without a gadget or pad), used from in front.
    kit(B.candyJar, "candy", "Candy jar", [480, 404, JAR.w, JAR.h], { x: 464, y: 464 }),
    // The print wall: the office printer, the binder cabinet and the filing cabinet in one line.
    kit(B.printer, "printer", "Office printer", [952, 84, 74, 66], { x: 989, y: 200 }),
    // Beside the low cabinet of ring binders under the wall screens.
    kit(B.fileCabinet, "cabinet", "Filing cabinet", [1214, 90, CABINET.w, CABINET.h], { x: 1231, y: 196 }),
  ],
  library: [
    // A print corner below the desks: the printer beside the filing cabinet.
    kit(B.printer, "printer", "Library printer", [100, 606, COPIER.w, COPIER.h], { x: 128, y: 706 }),
    kit(B.fileCabinet, "cabinet", "Filing cabinet", [48, 598, CABINET.w, CABINET.h], { x: 65, y: 706 }),
  ],
  meeting: [
    // Against the wall right of the clock.
    kit(B.fileCabinet, "cabinet", "Filing cabinet", [700, 96, CABINET.w, CABINET.h], { x: 717, y: 200 }),
  ],
  "meeting-valve": [
    kit(B.fileCabinet, "cabinet", "Filing cabinet", [694, 96, CABINET.w, CABINET.h], { x: 711, y: 200 }),
  ],
  "meeting-pipe": [
    kit(B.fileCabinet, "cabinet", "Filing cabinet", [106, 96, CABINET.w, CABINET.h], { x: 123, y: 200 }),
  ],
  pantry: [
    // On a stand past the door mat, and the first aid cabinet on the wall right of the vending machine.
    kit(B.sanitizerStand, "sanitizer", "Hand sanitizer", [640, 556, STAND_GEL.w, STAND_GEL.h], { x: 648, y: 610 }),
    kit(B.firstAid, "firstaid", "First aid kit", [900, 20, AID.w, AID.h], { x: 913, y: 180 }),
  ],
  cafe: [
    // On the counter between the cups and the box, and on the wall left of the door.
    kit(B.candyJar, "candy", "Candy jar", [190, 86, JAR.w, JAR.h], { x: 197, y: 146 }),
    kit(B.sanitizer, "sanitizer", "Hand sanitizer", [756, 30, WALL_GEL.w, WALL_GEL.h], { x: 762, y: 140 }),
  ],
  gym: [
    // On the wall right of the red exercise poster.
    kit(B.firstAid, "firstaid", "First aid kit", [330, 28, AID.w, AID.h], { x: 343, y: 172 }),
  ],
  rest: [
    // On the wall between the tip board and the lift.
    // By the water cooler: left of the lift it sat on the lift's frame.
    kit(B.sanitizer, "sanitizer", "Hand sanitizer", [1056, 34, WALL_GEL.w, WALL_GEL.h], { x: 1063, y: 168 }),
  ],
};

/** The kit gadgets of room `id`, spread into its `objects`. */
export const officeKitObjects = (id: LobbyRoomId): readonly RoomObject[] => KIT[id] ?? [];

/** Rooms that have any of the kit (the feat's rooms). */
export const OFFICE_KIT_ROOMS = Object.keys(KIT) as LobbyRoomId[];

export const isOfficeKit = (object: Pick<RoomObject, "kind" | "bind">): boolean =>
  object.kind === "prop" && object.bind !== undefined && BIND_SET.has(object.bind);

/** Which kind of gadget a kit bind is (both dispensers are a sanitizer). */
export const officeKitKind = (bind: string): OfficeKitKind | null =>
  !BIND_SET.has(bind) ? null : bind === B.sanitizerStand ? "sanitizer" : (bind as OfficeKitKind);
