import type { LobbyFacing, LobbyRoomDef, LobbyRoomId, RoomDoor, Seat, SeatKind } from "./lobby.ts";
import type { ObjectKind, RoomObject } from "./lobby-objects.ts";
import { aquarium } from "./lobby-aquarium.ts";
import { wardrobeObjects } from "./lobby-wardrobe.ts";
import { phoneObjects } from "./lobby-phone.ts";
import { paperStackObjects } from "./lobby-paper.ts";
import { stickyPadObjects } from "./lobby-stickies.ts";
import { officeKitObjects } from "./lobby-office-kit.ts";
import { GOLF_OBJECTS, GOLF_SEATS } from "./lobby-golf.ts";

/**
 * The rooms added with the world foundation (v2.31): pantry, rest area, garden, monitor office,
 * training room and warehouse (v2.32 spread them over four floors), plus the geometry helpers every room definition uses. lobby.ts
 * spreads `WORLD_ROOMS` into `LOBBY_ROOMS`; which floor each is on lives in lobby-floors.ts.
 *
 * Lobby units throughout; the art draws one tile per 32 units. The top wall's floor edge is
 * `walk.minY - 26`: wall things (screens, lifts, the counter's back) are drawn above it.
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

/** How deep a door's floor area is. */
export const DOOR_DEPTH = 18;
/** How far in front of a door people arriving through it stand. */
const ARRIVE_GAP = 44;

export const seatRow = (prefix: string, kind: SeatKind, facing: LobbyFacing, y: number, xs: number[]): Seat[] =>
  xs.map((x, i) => ({ id: `${prefix}${i + 1}`, x, y, kind, facing }));

/** A door in the bottom wall: the strip of floor above the door mat, `spawn.x` to `spawn.x + spawn.w`. */
export const bottomDoor = (to: LobbyRoomId, spawn: { x: number; w: number }, maxY: number): RoomDoor => ({
  id: to,
  to,
  x: spawn.x,
  y: maxY - DOOR_DEPTH,
  w: spawn.w,
  h: DOOR_DEPTH,
  arrive: { x: spawn.x + spawn.w / 2, y: maxY - DOOR_DEPTH - ARRIVE_GAP },
  facing: "up",
});

/** A door in the top wall centred on `x`, 112 wide; people arriving stand below it facing down. */
export const topDoor = (to: LobbyRoomId, x: number, minY: number): RoomDoor => ({
  id: to,
  to,
  x: x - 56,
  y: minY,
  w: 112,
  h: DOOR_DEPTH,
  arrive: { x, y: minY + DOOR_DEPTH + ARRIVE_GAP },
  facing: "down",
});

/** A door in the left or right wall, `h` tall from `y`. People arriving face into the room. */
export const sideDoor = (
  to: LobbyRoomId,
  side: "left" | "right",
  walk: LobbyRoomDef["walk"],
  y: number,
  h = 120,
): RoomDoor => {
  const x = side === "left" ? walk.minX : walk.maxX - DOOR_DEPTH;
  return {
    id: to,
    to,
    x,
    y,
    w: DOOR_DEPTH,
    h,
    arrive: { x: side === "left" ? x + DOOR_DEPTH + ARRIVE_GAP : x - ARRIVE_GAP, y: y + h / 2 },
    facing: side === "left" ? "right" : "left",
  };
};

/** Which wall a door is in: tall doors are in a side wall, wide ones in the top or bottom wall. */
export function doorSide(room: Pick<LobbyRoomDef, "walk">, door: RoomDoor): "top" | "bottom" | "left" | "right" {
  if (door.h > door.w) return door.x + door.w / 2 < (room.walk.minX + room.walk.maxX) / 2 ? "left" : "right";
  return door.y <= room.walk.minY ? "top" : "bottom";
}

/** Four stools round a small table centred on `x`, `y`. */
const tableOfFour = (prefix: string, x: number, y: number): Seat[] => [
  { id: `${prefix}w`, x: x - 56, y, kind: "stool", facing: "right" },
  { id: `${prefix}e`, x: x + 56, y, kind: "stool", facing: "left" },
  { id: `${prefix}n`, x, y: y - 50, kind: "stool", facing: "down" },
  { id: `${prefix}s`, x, y: y + 50, kind: "stool", facing: "up" },
];

const PANTRY_WALK = { minX: 34, minY: 124, maxX: 926, maxY: 614 };
const REST_WALK = { minX: 34, minY: 124, maxX: 1118, maxY: 742 };
// v2.35 widened the garden by 640 to the east for the mini golf course (lobby-golf.ts).
const GARDEN_WALK = { minX: 34, minY: 60, maxX: 2078, maxY: 926 };
const OFFICE_WALK = { minX: 34, minY: 124, maxX: 1438, maxY: 870 };
const TRAINING_WALK = { minX: 34, minY: 124, maxX: 1246, maxY: 806 };
const WAREHOUSE_WALK = { minX: 34, minY: 124, maxX: 1566, maxY: 998 };
const GARAGE_WALK = { minX: 34, minY: 124, maxX: 1566, maxY: 934 };
const GYM_WALK = { minX: 34, minY: 124, maxX: 1246, maxY: 806 };
const MEETING_WALK = { minX: 34, minY: 124, maxX: 862, maxY: 678 };
/**
 * The meeting table (v2.47): it runs away from the wall screen, so both sides see it. Its chairs sit
 * at `MEETING_CHAIRS` (y) along both long sides; plaza-ui paints the table and a notepad at each.
 */
export const MEETING_TABLE = { x: 368, y: 226, w: 160, h: 312 } as const;
export const MEETING_CHAIRS = [258, 320, 382, 444, 506];

/** A lift in the top wall whose doors open at `x` (its centre). */
export const liftAt = (x: number, minY: number) => ({
  id: "lift",
  kind: "lift" as const,
  x: x - 48,
  y: 8,
  w: 96,
  h: minY - 34,
  stand: { x, y: minY + 48 },
});

/** A wall clock centred on `x`, `y` (analog: round; digital: an LED panel), read from `standY` below it. */
export const wallClock = (
  id: string,
  x: number,
  y: number,
  standY: number,
  bind: "analog" | "digital" = "analog",
): RoomObject =>
  bind === "analog"
    ? { id, kind: "clock", bind, label: "Wall clock", x: x - 15, y: y - 15, w: 30, h: 30, stand: { x, y: standY } }
    : { id, kind: "clock", bind, label: "Digital clock", x: x - 50, y: y - 18, w: 100, h: 36, stand: { x, y: standY } };

/** The room's light switch on the top wall at `x`. Lights are shared by the room (a `toggle`). */
export const lightSwitch = (x: number, stand: { x: number; y: number }): RoomObject => ({
  id: "lights",
  kind: "toggle",
  bind: "lights",
  label: "Light switch",
  x: x - 6,
  y: 40,
  w: 12,
  h: 18,
  stand,
});

/** A thing to play with: `bind` picks its art and what it does (plaza-ui `world-props.ts`). */
export const thing = (
  kind: Extract<ObjectKind, "prop" | "exercise" | "play" | "toggle" | "camera" | "doodle" | "tv">,
  bind: string,
  label: string,
  [x, y, w, h]: readonly [number, number, number, number],
  stand: { x: number; y: number },
  id = bind,
): RoomObject => ({ id, kind, bind, label, x, y, w, h, stand });

/**
 * v2.43: desk chairs face the room, so the sitter is seen from the front. A desk is anchored at
 * `x`, `y` (its top spans `y - 58` to `y - 24`, where it always was); its chair, facing down, sits
 * this far above the anchor, behind the desk. plaza-ui `deskTop` draws the desk from the chair.
 */
export const DESK_CHAIR_RISE = 82;
/** Where a desk thing is used from: the floor in front of the desk anchored at `x`, `y`, left of the middle. */
export const deskStand = (x: number, y: number) => ({ x: x - 48, y: y + 4 });

/** A small gadget on the desk anchored at `x`, `y`; used from the floor in front, left of the chair. */
const deskGadget = (kind: "prop" | "toggle", bind: string, label: string, x: number, y: number): RoomObject =>
  thing(kind, bind, label, [x - 32, y - 56, 16, 18], deskStand(x, y));

/** The warehouse's racks: two per row, three rows. `stand` is the aisle in front of each. */
const RACKS: readonly { bind: string; label: string; x: number; y: number }[] = [
  { bind: "pipes", label: "Pipes rack", x: 360, y: 260 },
  { bind: "flanges", label: "Flanges rack", x: 860, y: 260 },
  { bind: "elbows", label: "Elbows rack", x: 360, y: 460 },
  { bind: "fittings", label: "Fittings rack", x: 860, y: 460 },
  { bind: "valves", label: "Valves rack", x: 360, y: 660 },
  { bind: "gaskets", label: "Gaskets and bolts rack", x: 860, y: 660 },
];
/** A wall screen's box: 16:9 glass inside a 5-unit bezel (plaza-ui `screenArea`). */
export const WALL_SCREEN = { w: 146, h: 86 } as const;
export const RACK_SIZE = { w: 400, h: 64 } as const;
/** The tall crate rack on the warehouse's left wall, below the archive door (plaza-ui paints it here). */
export const WAREHOUSE_CRATE_RACK = { x: 36, y: 570, w: 72, h: 300 } as const;

type Rect = readonly [number, number, number, number];

/**
 * The gym's machines: kind, bind (picks the art and what it does), label, footprint, stand spot
 * and id. `stand` is on the machine itself (beside the bag, at the foot of the bench): you walk there
 * before a set, and plaza-ui `gym-props.ts` puts the figure on the machine from it. The first four ids came from the rest area's gym corner and stay as they were.
 */
const GYM_MACHINES: readonly [
  Extract<ObjectKind, "exercise">,
  string,
  string,
  Rect,
  { x: number; y: number },
  string,
][] = [
  ["exercise", "treadmill", "Treadmill", [380, 130, 60, 86], { x: 410, y: 180 }, "treadmill"],
  ["exercise", "treadmill", "Treadmill", [470, 130, 60, 86], { x: 500, y: 180 }, "treadmill-2"],
  ["exercise", "treadmill", "Treadmill", [560, 130, 60, 86], { x: 590, y: 180 }, "treadmill-3"],
  ["exercise", "bike", "Exercise bike", [656, 142, 52, 68], { x: 667, y: 189 }, "bike-1"],
  ["exercise", "bike", "Exercise bike", [736, 142, 52, 68], { x: 747, y: 189 }, "bike-2"],
  ["exercise", "crosstrainer", "Cross-trainer", [812, 132, 64, 80], { x: 831, y: 191 }, "crosstrainer"],
  ["exercise", "rower", "Rowing machine", [96, 316, 128, 44], { x: 169, y: 340 }, "rower"],
  ["exercise", "benchpress", "Bench press", [300, 300, 100, 70], { x: 350, y: 374 }, "benchpress"],
  ["exercise", "squat", "Squat rack", [480, 280, 90, 100], { x: 525, y: 352 }, "squat"],
  ["exercise", "pullup", "Pull-up and dip station", [640, 300, 60, 84], { x: 670, y: 364 }, "pullup"],
  ["exercise", "punchbag", "Punching bag", [820, 300, 30, 80], { x: 806, y: 362 }, "punchbag"],
  ["exercise", "kettlebell", "Kettlebells", [656, 552, 60, 30], { x: 680, y: 612 }, "kettlebell"],
  // The rack behind the bench: curls beside it.
  ["exercise", "dumbbells", "Dumbbells", [270, 262, 160, 32], { x: 256, y: 314 }, "dumbbells"],
  ["exercise", "yoga", "Yoga mat", [170, 575, 50, 90], { x: 195, y: 620 }, "yoga"],
  ["exercise", "yoga", "Yoga mat", [380, 575, 50, 90], { x: 405, y: 620 }, "yoga-2"],
];

/**
 * The garage's parked vehicles and fixed things, walked round (plaza-ui vehicles.ts draws a vehicle
 * on each parking block). The dock's keep-clear box is where the delivery truck parks to unload,
 * painted with hatching, so nobody stands where it parks or where the forklift runs.
 */
export const GARAGE_BLOCKS = [
  // Fuel pump island.
  { x: 396, y: 150, w: 70, h: 110 },
  // Parking bays along the back wall: pickup, van, flatbed.
  { x: 525, y: 150, w: 230, h: 122 },
  { x: 790, y: 140, w: 220, h: 132 },
  { x: 1060, y: 150, w: 300, h: 122 },
  // Tool bench.
  { x: 1420, y: 140, w: 136, h: 64 },
  // The second box truck, parked in the yard.
  { x: 1010, y: 420, w: 380, h: 122 },
  // The two cars in the blue bay by the street door, and the scooter row nose to the wall.
  { x: 1066, y: 600, w: 452, h: 112 },
  { x: 784, y: 312, w: 556, h: 60 },
  // The dock lane's keep-clear box: the forklift's run from the dock door and the truck's spot.
  { x: 40, y: 800, w: 880, h: 100 },
] as const;

export const WORLD_ROOMS: readonly LobbyRoomDef[] = [
  {
    id: "pantry",
    name: "Pantry",
    emoji: "🫖",
    blurb: "Coffee your way, filtered water, a microwave and a snack machine.",
    capacity: 24,
    // 2: v2.47 centred the tables on the room.
    layout: 2,
    size: { width: 960, height: 640 },
    walk: PANTRY_WALK,
    spawn: { x: 400, y: 540, w: 160, h: 36 },
    // On Level 2, off the lounge's left wall.
    doors: [bottomDoor("lounge", { x: 400, w: 160 }, PANTRY_WALK.maxY)],
    seats: [...tableOfFour("table-a-", 330, 370), ...tableOfFour("table-b-", 630, 370)],
    areas: [
      { id: "counter", name: "Counter", emoji: "☕", x: 40, y: 104, w: 640, h: 110, link: null },
      { id: "tables", name: "Tables", emoji: "🍽️", x: 220, y: 270, w: 520, h: 200, link: null },
    ],
    objects: [
      ...paperStackObjects("pantry"),
      { id: "coffee", kind: "coffee", x: 84, y: 54, w: 56, h: 60, stand: { x: 112, y: 176 } },
      // v2.47: the filter took the bottle cooler's gap between the counters; the coolers stay in the rest area and the gym.
      { id: "filter", kind: "filter", x: 202, y: 44, w: 44, h: 104, stand: { x: 222, y: 180 } },
      { id: "microwave", kind: "microwave", x: 300, y: 70, w: 68, h: 42, stand: { x: 334, y: 176 } },
      // On the counter right of the sink, under the cabinets.
      { id: "espresso", kind: "espresso", x: 624, y: 47, w: 72, h: 58, stand: { x: 660, y: 176 } },
      { id: "vending", kind: "vending", x: 812, y: 30, w: 80, h: 120, stand: { x: 852, y: 188 } },
      wallClock("clock", 760, 52, 172),
      lightSwitch(24, { x: 60, y: 200 }),
      ...wardrobeObjects("pantry"),
      // Office kit: sanitizer, first aid (lobby-office-kit.ts).
      ...officeKitObjects("pantry"),
    ],
    pomodoro: false,
  },
  {
    id: "rest",
    name: "Rest Area",
    emoji: "😴",
    blurb: "Beds, hammocks and sofas. Lie down for a nap; you show as away.",
    capacity: 24,
    // 2: v2.47 brought the bean bags into the middle.
    layout: 2,
    size: { width: 1152, height: 768 },
    walk: REST_WALK,
    spawn: { x: 500, y: 668, w: 160, h: 36 },
    // Level 3's landing: the lift opens here, the bottom door leads out to the roof garden and the
    // left one into the gym (the gym corner moved there in v2.35, ids and all).
    doors: [
      bottomDoor("garden", { x: 500, w: 160 }, REST_WALK.maxY),
      sideDoor("gym", "left", REST_WALK, 320),
      // v2.36: the musholla, through the right wall below the hammocks.
      sideDoor("musholla", "right", REST_WALK, 560),
    ],
    seats: [
      ...seatRow("bed-", "bed", "up", 214, [110, 250, 390, 530, 670]),
      { id: "hammock-1", x: 940, y: 270, kind: "hammock", facing: "down" },
      { id: "hammock-2", x: 940, y: 450, kind: "hammock", facing: "down" },
      // v2.43: the sofa faces the room over its coffee table; the bean bags face the room too.
      ...seatRow("sofa-", "sofa", "down", 560, [140, 196, 252]),
      ...seatRow("beanbag-", "sofa", "down", 452, [530, 640]),
    ],
    areas: [
      { id: "beds", name: "Nap beds", emoji: "🛏️", x: 60, y: 140, w: 680, h: 160, link: null },
      { id: "hammocks", name: "Hammocks", emoji: "🌴", x: 846, y: 204, w: 188, h: 296, link: null },
      { id: "sofas", name: "Sofas", emoji: "🛋️", x: 76, y: 500, w: 240, h: 136, link: null },
    ],
    objects: [
      liftAt(920, REST_WALK.minY),
      { id: "water", kind: "water", x: 1000, y: 44, w: 44, h: 104, stand: { x: 1022, y: 180 } },
      lightSwitch(40, { x: 60, y: 160 }),
      thing("toggle", "blinds", "Blinds", [280, 12, 72, 34], { x: 316, y: 160 }),
      thing("toggle", "fan", "Desk fan", [466, 128, 16, 18], { x: 470, y: 170 }),
      thing("prop", "tips", "Tip board", [760, 20, 80, 28], { x: 760, y: 168 }),
      ...wardrobeObjects("rest"),
      ...officeKitObjects("rest"),
    ],
    pomodoro: false,
  },
  {
    id: "garden",
    name: "Garden",
    emoji: "🌳",
    blurb: "Fresh air up on the roof: trees, flowers, a pond with benches, a picnic table and mini golf.",
    capacity: 48,
    // 2: v2.47 moved the east bench to the end of the flower beds.
    layout: 2,
    size: { width: 2112, height: 960 },
    walk: GARDEN_WALK,
    spawn: { x: 72, y: 580, w: 120, h: 60 },
    doors: [sideDoor("rest", "left", GARDEN_WALK, 420)],
    seats: [
      ...seatRow("bench-n", "bench", "down", 360, [710, 810]),
      // v2.43: the south benches face the flower beds, backs to the pond, so their sitters face us.
      ...seatRow("bench-s", "bench", "down", 626, [710, 810]),
      { id: "picnic-w1", x: 1150, y: 250, kind: "bench", facing: "right" },
      { id: "picnic-e1", x: 1270, y: 250, kind: "bench", facing: "left" },
      { id: "picnic-w2", x: 1150, y: 310, kind: "bench", facing: "right" },
      { id: "picnic-e2", x: 1270, y: 310, kind: "bench", facing: "left" },
      { id: "hammock", x: 330, y: 250, kind: "hammock", facing: "down" },
      { id: "bench-e", x: 1086, y: 800, kind: "bench", facing: "left" },
      ...GOLF_SEATS,
    ],
    areas: [
      { id: "pond", name: "Pond", emoji: "🪷", x: 580, y: 330, w: 360, h: 330, link: null },
      { id: "picnic", name: "Picnic table", emoji: "🧺", x: 1100, y: 190, w: 220, h: 180, link: null },
      { id: "grove", name: "Hammock grove", emoji: "🌴", x: 200, y: 150, w: 260, h: 200, link: null },
      { id: "flowers", name: "Flower beds", emoji: "🌷", x: 400, y: 760, w: 640, h: 140, link: null },
    ],
    objects: [
      {
        id: "fountain",
        kind: "water",
        label: "Drinking fountain",
        x: 1166,
        y: 600,
        w: 36,
        h: 56,
        stand: { x: 1184, y: 690 },
      },
      {
        // Your quick links, pinned up by the gate.
        id: "links-board",
        kind: "screen",
        variant: "board",
        label: "Garden board",
        bind: "garden-links",
        x: 100,
        y: 46,
        w: 120,
        h: 66,
        stand: { x: 160, y: 150 },
      },
      thing("prop", "planter", "Herb planter", [470, 680, 120, 40], { x: 530, y: 750 }),
      thing("prop", "pondfeed", "Fish food", [936, 446, 20, 30], { x: 960, y: 500 }),
      thing("prop", "duck", "Rubber duck", [640, 436, 20, 16], { x: 570, y: 490 }),
      thing("prop", "feeder", "Bird feeder", [470, 150, 20, 60], { x: 480, y: 250 }),
      thing("prop", "gnome", "Gnome", [1342, 586, 16, 22], { x: 1350, y: 640 }),
      thing("prop", "vane", "Weather vane", [1330, 90, 30, 70], { x: 1345, y: 200 }),
      thing("exercise", "yoga", "Yoga mat", [980, 640, 50, 90], { x: 1005, y: 685 }),
      ...wardrobeObjects("garden"),
      ...GOLF_OBJECTS,
    ],
    blocks: [
      // The pond: water is walked round, not through.
      { x: 610, y: 410, w: 300, h: 160 },
      // Tree trunks.
      { x: 228, y: 226, w: 24, h: 18 },
      { x: 412, y: 226, w: 24, h: 18 },
      { x: 1008, y: 136, w: 24, h: 18 },
      { x: 148, y: 770, w: 24, h: 18 },
      { x: 1288, y: 470, w: 24, h: 18 },
    ],
    pomodoro: false,
  },
  {
    id: "office",
    name: "Monitor Office",
    emoji: "🖥️",
    blurb: "Rows of desks under big wall screens, like the monitoring room.",
    capacity: 40,
    // 3: v2.47 moved the supervisor's console and the aquarium and added the breakout sofas.
    layout: 3,
    size: { width: 1472, height: 896 },
    walk: OFFICE_WALK,
    spawn: { x: 90, y: 230, w: 120, h: 50 },
    doors: [
      sideDoor("training", "right", OFFICE_WALK, 400),
      sideDoor("library", "left", OFFICE_WALK, 400),
      // Down the aisle runner to the glass meeting room (v2.35).
      bottomDoor("meeting", { x: 540, w: 160 }, OFFICE_WALK.maxY),
      // Past the console, through the right wall into the server room (lobby-rooms-annex.ts).
      sideDoor("server", "right", OFFICE_WALK, 640),
    ],
    // Desks anchored on rows 320, 460 and 600; the chairs sit behind them, facing the room (v2.43).
    seats: [320, 460, 600]
      .flatMap((y, row) =>
        seatRow(`desk-${"abc"[row]}`, "desk", "down", y - DESK_CHAIR_RISE, [320, 416, 512, 720, 816, 912]),
      )
      .concat(
        // The breakout corner by the aquarium.
        seatRow("breakout-", "sofa", "down", 700, [1168, 1228]),
      ),
    areas: [
      { id: "screens", name: "Wall screens", emoji: "📺", x: 340, y: 110, w: 552, h: 90, link: null },
      {
        id: "desks",
        name: "Desks",
        emoji: "🍅",
        x: 270,
        y: 200,
        w: 700,
        h: 400,
        link: { path: "/focus", label: "Open the focus timer" },
      },
    ],
    objects: [
      ...paperStackObjects("office"),
      liftAt(144, OFFICE_WALK.minY),
      // v2.47: 16:9 screens, one over each block of desks and one over the aisle, a clock between them.
      ...[416, 616, 816].map((x, i) => ({
        id: `wall-${i + 1}`,
        kind: "screen" as const,
        variant: "wall" as const,
        label: `Wall screen ${i + 1}`,
        bind: `office-wall-${i + 1}`,
        x: x - WALL_SCREEN.w / 2,
        y: 7,
        ...WALL_SCREEN,
        stand: { x, y: 180 },
      })),
      {
        id: "board",
        kind: "screen",
        variant: "board",
        label: "Team board",
        bind: "office-board",
        x: 1250,
        y: 18,
        w: 140,
        h: 74,
        stand: { x: 1320, y: 180 },
      },
      {
        // The supervisor's console: new work items, the wiki, links and the department's work.
        id: "console",
        kind: "terminal",
        label: "Work console",
        bind: "work-console",
        x: 1176,
        y: 294,
        w: 48,
        h: 42,
        stand: { x: 1200, y: 424 },
      },
      wallClock("clock-1", 516, 50, 172),
      wallClock("clock-2", 716, 50, 172),
      wallClock("clock-digital", 272, 48, 172, "digital"),
      lightSwitch(60, { x: 60, y: 180 }),
      thing("prop", "fern", "Office fern", [1400, 174, 40, 70], { x: 1380, y: 270 }),
      thing("camera", "cctv-wall", "Security monitors", [60, 552, 150, 104], { x: 135, y: 712 }),
      // Gadgets on the desks (by desk anchor).
      deskGadget("toggle", "fan", "Desk fan", 320, 320),
      deskGadget("prop", "lavalamp", "Lava lamp", 512, 320),
      deskGadget("prop", "newton", "Newton's cradle", 816, 320),
      deskGadget("prop", "spinner", "Fidget spinner", 416, 460),
      deskGadget("prop", "calendar", "Desk calendar", 720, 460),
      deskGadget("prop", "snowglobe", "Snow globe", 912, 460),
      deskGadget("prop", "radio", "Desk radio", 320, 600),
      deskGadget("prop", "miniplant", "Mini plant", 912, 600),
      deskGadget("prop", "inbox", "Inbox tray", 512, 600),
      // A desk phone that calls coworkers through the host (lobby-phone.ts).
      ...phoneObjects("office"),
      // Pads of sticky notes that open your stickies (lobby-stickies.ts).
      ...stickyPadObjects("office"),
      // Office kit: sanitizer, first aid, candy, the printer, a filing cabinet (lobby-office-kit.ts).
      ...officeKitObjects("office"),
      // A small tank on a low cabinet past the desks (lobby-aquarium.ts).
      aquarium("aquarium", "Desk aquarium", "desk", [1022, 620, 76, 80], { x: 1060, y: 752 }),
    ],
    blocks: [
      // The aquarium's cabinet.
      { x: 1022, y: 680, w: 76, h: 22 },
      // The supervisor's console desk (its monitors are the `console` object).
      { x: 1096, y: 340, w: 220, h: 40 },
      // The security monitors' desk.
      { x: 60, y: 630, w: 150, h: 26 },
    ],
    pomodoro: false,
  },
  {
    id: "training",
    name: "Training Room",
    emoji: "🎓",
    blurb: "Rows of seats facing the big TV and a whiteboard. Step up to the lectern to share your screen.",
    capacity: 40,
    // 2: the lectern's block on the stage (v2.35). 3: v2.47 put both portrait boards on the stage.
    layout: 3,
    size: { width: 1280, height: 832 },
    walk: TRAINING_WALK,
    spawn: { x: 80, y: 580, w: 100, h: 60 },
    doors: [sideDoor("office", "left", TRAINING_WALK, 400)],
    seats: [
      { id: "stage", x: 904, y: 214, kind: "podium", facing: "down" },
      ...[370, 460, 550, 640].flatMap((y, row) =>
        seatRow(`row-${"abcd"[row]}`, "chair", "up", y, [420, 500, 580, 700, 780, 860]),
      ),
    ],
    areas: [
      { id: "stage", name: "Stage", emoji: "🎤", x: 290, y: 112, w: 700, h: 166, link: null },
      { id: "seats", name: "Seats", emoji: "🪑", x: 380, y: 310, w: 540, h: 380, link: null },
    ],
    objects: [
      {
        id: "projector",
        kind: "screen",
        variant: "projector",
        label: "Presenter screen",
        bind: "training-screen",
        // Its picture is 16:9 inside the roller case and the margins (v2.47).
        x: 392,
        y: 8,
        w: 123,
        h: 84,
        stand: { x: 400, y: 200 },
      },
      {
        id: "whiteboard",
        kind: "screen",
        variant: "whiteboard",
        label: "Whiteboard",
        bind: "training-whiteboard",
        // Portrait, on a stand at the TV's left (v2.47); the drawing board stands at its right.
        x: 436,
        y: 106,
        w: 84,
        h: 116,
        stand: { x: 478, y: 266 },
      },
      wallClock("clock", 1130, 50, 172),
      lightSwitch(1170, { x: 1170, y: 160 }),
      thing("toggle", "blinds", "Blinds", [1010, 12, 72, 34], { x: 1046, y: 150 }),
      thing("prop", "planes", "Paper planes", [1192, 300, 22, 12], { x: 1190, y: 370 }),
      // Anyone in the room can draw on it; everyone sees the strokes (lobby-play.ts).
      thing("doodle", "drawing", "Drawing board", [758, 102, 88, 122], { x: 802, y: 266 }, "doodle"),
      // The big wall TV over the stage (v2.35, 2.4x the old one): watch a training video together
      // (lobby-watch.ts), or the room's share screen when someone presents (lobby-share.ts
      // `SHARE_SCREENS`). Its bottom edge stops above the walkable floor, so nobody stands in it.
      thing("tv", "training-display", "Training TV", [545, 2, 190, 113], { x: 640, y: 200 }, "tv-training"),
      {
        // The presenter's lectern, stage right: opens the Share panel for the big TV.
        id: "lectern",
        kind: "meetingpodium",
        label: "Lectern",
        bind: "training-lectern",
        x: 938,
        y: 180,
        w: 32,
        h: 56,
        stand: { x: 900, y: 224 },
      },
    ],
    // The lectern's body: walked round, not through.
    blocks: [
      { x: 938, y: 210, w: 32, h: 26 },
      // The two boards on their stands.
      { x: 436, y: 220, w: 84, h: 20 },
      { x: 758, y: 222, w: 88, h: 20 },
    ],
    pomodoro: false,
  },
  {
    id: "warehouse",
    name: "Warehouse",
    emoji: "🏭",
    blurb: "Racks of pipes, flanges, elbows, fittings and valves, the stock terminal and the loading bay.",
    capacity: 32,
    // 2: v2.43 moved seats or added blocks.
    layout: 2,
    size: { width: 1600, height: 1024 },
    walk: WAREHOUSE_WALK,
    spawn: { x: 90, y: 230, w: 120, h: 50 },
    // On the ground floor since v2.35: in from the lobby's top-left door, out through the loading
    // bay's door to the garage yard.
    // The left wall's door leads into the archive (lobby-rooms-annex.ts).
    doors: [
      topDoor("hallway", 144, WAREHOUSE_WALK.minY),
      sideDoor("garage", "right", WAREHOUSE_WALK, 770, 140),
      sideDoor("archive", "left", WAREHOUSE_WALK, 420),
    ],
    // Against the pallets, looking out over the floor (v2.43: facing the room, not a rack's back).
    seats: seatRow("bench-", "bench", "down", 900, [180, 260]),
    areas: [
      { id: "racks", name: "Racks", emoji: "📦", x: 340, y: 230, w: 940, h: 520, link: null },
      { id: "bay", name: "Loading bay", emoji: "🚚", x: 1300, y: 720, w: 260, h: 260, link: null },
    ],
    objects: [
      // Beside the door in from the lobby: its light strip is over that door (plaza-ui world-machines.ts).
      { id: "fingerprint", kind: "fingerprint", x: 50, y: 46, w: 22, h: 32, stand: { x: 61, y: 172 } },
      ...RACKS.map(({ bind, label, x, y }) => ({
        id: `rack-${bind}`,
        kind: "shelf" as const,
        label,
        bind,
        x,
        y,
        w: RACK_SIZE.w,
        h: RACK_SIZE.h,
        stand: { x: x + RACK_SIZE.w / 2, y: y + RACK_SIZE.h + 44 },
      })),
      {
        id: "terminal",
        kind: "terminal",
        label: "Stock terminal",
        bind: "stock",
        x: 1380,
        y: 150,
        w: 64,
        h: 60,
        stand: { x: 1412, y: 254 },
      },
      {
        id: "board",
        kind: "screen",
        variant: "board",
        label: "Stock board",
        bind: "warehouse-board",
        x: 928,
        y: 8,
        w: 143,
        h: 84,
        stand: { x: 1000, y: 180 },
      },
    ],
    blocks: [
      ...RACKS.map(({ x, y }) => ({ x, y, w: RACK_SIZE.w, h: RACK_SIZE.h })),
      // The forklift.
      { x: 1330, y: 800, w: 90, h: 60 },
      // The tall crate rack on the left wall, below the archive door (v2.43: it ran across it).
      WAREHOUSE_CRATE_RACK,
    ],
    pomodoro: false,
  },
  {
    id: "garage",
    name: "Garage",
    emoji: "🚚",
    blurb: "The yard behind the warehouse: delivery trucks, the pickup, the van and the forklift at work.",
    capacity: 32,
    // 2: v2.43 moved seats or added blocks.
    layout: 2,
    size: { width: 1600, height: 960 },
    walk: GARAGE_WALK,
    spawn: { x: 200, y: 210, w: 120, h: 40 },
    // Ground floor: in from the lobby's top-right door, and a side door to the warehouse's loading
    // bay. Trucks come in reversing through the roller door in the right wall (plaza-ui vehicles.ts).
    doors: [topDoor("hallway", 260, GARAGE_WALK.minY), sideDoor("warehouse", "left", GARAGE_WALK, 400)],
    // Backs to the parking bays, watching the yard (v2.43).
    seats: seatRow("bench-", "bench", "down", 400, [620, 720]),
    areas: [
      { id: "dock", name: "Loading dock", emoji: "🚚", x: 40, y: 700, w: 480, h: 220, link: null },
      { id: "bays", name: "Parking bays", emoji: "🅿️", x: 500, y: 130, w: 880, h: 160, link: null },
      { id: "workshop", name: "Workshop", emoji: "🔧", x: 1400, y: 120, w: 166, h: 150, link: null },
    ],
    objects: [
      {
        // Today's deliveries: the same timetable the trucks drive (plaza-ui vehicles.ts).
        id: "board",
        kind: "screen",
        variant: "board",
        label: "Delivery board",
        bind: "garage-board",
        x: 330,
        y: 22,
        w: 60,
        h: 52,
        stand: { x: 360, y: 172 },
      },
      // By the door in: the workshop wall is the pegboard's.
      wallClock("clock", 90, 50, 172),
      lightSwitch(150, { x: 150, y: 172 }),
    ],
    blocks: GARAGE_BLOCKS,
    pomodoro: false,
  },
  {
    id: "gym",
    name: "Gym",
    emoji: "🏋️",
    blurb: "Treadmills, bikes, a rower, weights, a punching bag and mats for a stretch.",
    capacity: 32,
    // 2: v2.47 pushed the lockers to the wall and moved the kettlebells to the turf.
    layout: 2,
    size: { width: 1280, height: 832 },
    walk: GYM_WALK,
    spawn: { x: 1060, y: 430, w: 80, h: 60 },
    // Level 3, off the rest area's left wall.
    doors: [sideDoor("rest", "right", GYM_WALK, 400)],
    // In front of the lockers, facing the room (v2.43).
    seats: seatRow("bench-", "bench", "down", 730, [1056, 1176]),
    areas: [
      { id: "cardio", name: "Cardio", emoji: "🏃", x: 360, y: 110, w: 530, h: 130, link: null },
      { id: "weights", name: "Weights", emoji: "🏋️", x: 80, y: 260, w: 900, h: 190, link: null },
      { id: "stretch", name: "Stretch mats", emoji: "🧘", x: 100, y: 520, w: 360, h: 190, link: null },
      { id: "lockers", name: "Lockers", emoji: "🔐", x: 976, y: 530, w: 270, h: 230, link: null },
    ],
    objects: [
      thing("tv", "tv", "Gym TV", [104, 9, 134, 80], { x: 171, y: 172 }, "tv-gym"),
      {
        id: "board",
        kind: "screen",
        variant: "board",
        label: "Leaderboard",
        bind: "gym-board",
        x: 920,
        y: 18,
        w: 130,
        h: 74,
        stand: { x: 985, y: 172 },
      },
      // Hung a little low, under the AC cassette (wall-items.test.ts).
      wallClock("clock", 1090, 54, 172),
      { id: "water", kind: "water", label: "Water cooler", x: 1150, y: 44, w: 44, h: 104, stand: { x: 1172, y: 184 } },
      lightSwitch(60, { x: 60, y: 172 }),
      // The rest area's old gym corner keeps its ids: treadmill, punchbag, yoga, pullup.
      ...GYM_MACHINES.map(([kind, bind, label, box, stand, id]) => thing(kind, bind, label, box, stand, id)),
      // The locker row opens the outfit panel (lobby-wardrobe.ts).
      ...wardrobeObjects("gym"),
      ...officeKitObjects("gym"),
    ],
    blocks: [{ x: 984, y: 600, w: 260, h: 60 }],
    pomodoro: false,
  },
  {
    id: "meeting",
    name: "Meeting Room",
    emoji: "🤝",
    blurb: "Glass walls, a long table and the big screen for sharing. Step to the head of the table to present.",
    capacity: 24,
    // 3: v2.47 turned the table towards the screen and cut the room down to fit it.
    layout: 3,
    size: { width: 896, height: 704 },
    walk: MEETING_WALK,
    spawn: { x: 368, y: 600, w: 160, h: 36 },
    // Level 1, down the office's aisle.
    doors: [bottomDoor("office", { x: 368, w: 160 }, MEETING_WALK.maxY)],
    // Facing each other across the table, the screen at its head. The ids stay from when they sat north and south.
    seats: [
      ...MEETING_CHAIRS.map((y, i): Seat => ({ id: `north-${i + 1}`, x: 342, y, kind: "chair", facing: "right" })),
      ...MEETING_CHAIRS.map((y, i): Seat => ({ id: `south-${i + 1}`, x: 554, y, kind: "chair", facing: "left" })),
    ],
    areas: [{ id: "table", name: "Meeting table", emoji: "🤝", x: 280, y: 196, w: 336, h: 376, link: null }],
    objects: [
      ...paperStackObjects("meeting"),
      {
        id: "screen",
        kind: "meetingscreen",
        label: "Meeting screen",
        bind: "meeting-screen",
        x: 368,
        y: 8,
        w: 160,
        h: 90,
        stand: { x: 448, y: 176 },
      },
      {
        // Beside the screen at the table's head, facing everyone: the presenter stands here.
        id: "podium",
        kind: "meetingpodium",
        label: "Presenter spot",
        bind: "meeting-podium",
        x: 580,
        y: 116,
        w: 40,
        h: 60,
        stand: { x: 598, y: 160 },
      },
      ...(
        [
          [400, 289, 342],
          [496, 475, 554],
        ] as const
      ).map(([x, y, at], i): RoomObject => ({
        id: `share-${i + 1}`,
        kind: "sharescreen",
        label: "Table screen",
        bind: "meeting-share",
        x: x - 16,
        y: y - 12,
        w: 32,
        h: 20,
        stand: { x: at, y },
      })),
      {
        id: "whiteboard",
        kind: "screen",
        variant: "whiteboard",
        label: "Whiteboard",
        bind: "meeting-whiteboard",
        // Portrait, on a stand left of the screen (v2.47).
        x: 200,
        y: 108,
        w: 84,
        h: 116,
        stand: { x: 242, y: 268 },
      },
      wallClock("clock", 660, 50, 172),
      lightSwitch(800, { x: 800, y: 172 }),
      // A pad of sticky notes on the table that opens your stickies (lobby-stickies.ts).
      ...stickyPadObjects("meeting"),
      ...officeKitObjects("meeting"),
    ],
    // The table: walked round, not over.
    blocks: [
      MEETING_TABLE,
      // The whiteboard on its stand.
      { x: 200, y: 222, w: 84, h: 20 },
    ],
    pomodoro: false,
  },
];
