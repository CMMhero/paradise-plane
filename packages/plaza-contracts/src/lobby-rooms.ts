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
const MEETING_WALK = { minX: 34, minY: 124, maxX: 1086, maxY: 678 };
/** The meeting table's chair columns, centred on the table (270 to 850); plaza-ui paints a notepad at each. */
export const MEETING_CHAIRS = [360, 460, 560, 660, 760];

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
  ["exercise", "punchbag", "Punching bag", [780, 300, 30, 80], { x: 766, y: 362 }, "punchbag"],
  ["exercise", "kettlebell", "Kettlebells", [900, 350, 60, 30], { x: 924, y: 410 }, "kettlebell"],
  // The rack behind the bench: curls beside it.
  ["exercise", "dumbbells", "Dumbbells", [270, 262, 160, 32], { x: 256, y: 314 }, "dumbbells"],
  ["exercise", "yoga", "Yoga mat", [140, 560, 50, 90], { x: 165, y: 605 }, "yoga"],
  ["exercise", "yoga", "Yoga mat", [230, 560, 50, 90], { x: 255, y: 605 }, "yoga-2"],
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
  // The two cars in the blue bay by the street door, and the scooter rows nose to the wall.
  { x: 1066, y: 600, w: 452, h: 112 },
  { x: 36, y: 316, w: 330, h: 60 },
  { x: 784, y: 312, w: 556, h: 60 },
  // The dock lane's keep-clear box: the forklift's run from the dock door and the truck's spot.
  { x: 40, y: 800, w: 880, h: 100 },
] as const;

export const WORLD_ROOMS: readonly LobbyRoomDef[] = [
  {
    id: "pantry",
    name: "Pantry",
    emoji: "🫖",
    blurb: "Coffee machine, water, a microwave and a snack machine.",
    capacity: 24,
    layout: 1,
    size: { width: 960, height: 640 },
    walk: PANTRY_WALK,
    spawn: { x: 400, y: 540, w: 160, h: 36 },
    // On Level 2, off the lounge's left wall.
    doors: [bottomDoor("lounge", { x: 400, w: 160 }, PANTRY_WALK.maxY)],
    seats: [...tableOfFour("table-a-", 300, 350), ...tableOfFour("table-b-", 620, 350)],
    areas: [
      { id: "counter", name: "Counter", emoji: "☕", x: 40, y: 104, w: 640, h: 110, link: null },
      { id: "tables", name: "Tables", emoji: "🍽️", x: 210, y: 260, w: 500, h: 200, link: null },
    ],
    objects: [
      ...paperStackObjects("pantry"),
      { id: "coffee", kind: "coffee", x: 84, y: 54, w: 56, h: 60, stand: { x: 112, y: 176 } },
      { id: "water", kind: "water", x: 200, y: 44, w: 44, h: 104, stand: { x: 222, y: 180 } },
      { id: "microwave", kind: "microwave", x: 300, y: 70, w: 68, h: 42, stand: { x: 334, y: 176 } },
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
    layout: 1,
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
      ...seatRow("beanbag-", "sofa", "down", 600, [760, 860]),
    ],
    areas: [
      { id: "beds", name: "Nap beds", emoji: "🛏️", x: 60, y: 140, w: 680, h: 160, link: null },
      { id: "hammocks", name: "Hammocks", emoji: "🌴", x: 840, y: 190, w: 220, h: 330, link: null },
      { id: "sofas", name: "Sofas", emoji: "🛋️", x: 80, y: 470, w: 260, h: 150, link: null },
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
    layout: 1,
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
      { id: "bench-e", x: 1320, y: 760, kind: "bench", facing: "left" },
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
    // 2: v2.43 moved seats or added blocks.
    layout: 2,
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
    seats: [320, 460, 600].flatMap((y, row) =>
      seatRow(`desk-${"abc"[row]}`, "desk", "down", y - DESK_CHAIR_RISE, [320, 416, 512, 720, 816, 912]),
    ),
    areas: [
      { id: "screens", name: "Wall screens", emoji: "📺", x: 290, y: 110, w: 900, h: 90, link: null },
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
      // v2.36: the row moved 30 right so the digital clock clears the lift's call button.
      ...[450, 770, 1090].map((x, i) => ({
        id: `wall-${i + 1}`,
        kind: "screen" as const,
        variant: "wall" as const,
        label: `Wall screen ${i + 1}`,
        bind: `office-wall-${i + 1}`,
        x: x - 120,
        y: 12,
        w: 240,
        h: 80,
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
        y: 594,
        w: 48,
        h: 42,
        stand: { x: 1200, y: 724 },
      },
      wallClock("clock-1", 610, 50, 172),
      wallClock("clock-2", 930, 50, 172),
      wallClock("clock-digital", 272, 48, 172, "digital"),
      lightSwitch(60, { x: 60, y: 180 }),
      thing("prop", "fern", "Office fern", [1400, 174, 40, 70], { x: 1380, y: 270 }),
      thing("camera", "cctv-wall", "Security monitors", [60, 560, 150, 70], { x: 135, y: 700 }),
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
      aquarium("aquarium", "Desk aquarium", "desk", [1236, 290, 76, 80], { x: 1274, y: 420 }),
    ],
    blocks: [
      // The aquarium's cabinet.
      { x: 1236, y: 350, w: 76, h: 22 },
      // The supervisor's console desk (its monitors are the `console` object).
      { x: 1096, y: 640, w: 220, h: 40 },
      // The slat screens past the desks (plaza-ui `slatScreen`), the band running between them.
      { x: 290, y: 722, w: 270, h: 14 },
      { x: 682, y: 722, w: 270, h: 14 },
    ],
    pomodoro: false,
  },
  {
    id: "training",
    name: "Training Room",
    emoji: "🎓",
    blurb: "Rows of seats facing the big TV and a whiteboard. Step up to the lectern to share your screen.",
    capacity: 40,
    // 2: the lectern's block on the stage (v2.35).
    layout: 2,
    size: { width: 1280, height: 832 },
    walk: TRAINING_WALK,
    spawn: { x: 80, y: 580, w: 100, h: 60 },
    doors: [sideDoor("office", "left", TRAINING_WALK, 400)],
    seats: [
      { id: "stage", x: 900, y: 214, kind: "podium", facing: "down" },
      ...[370, 460, 550, 640].flatMap((y, row) =>
        seatRow(`row-${"abcd"[row]}`, "chair", "up", y, [420, 500, 580, 700, 780, 860]),
      ),
    ],
    areas: [
      { id: "stage", name: "Stage", emoji: "🎤", x: 380, y: 110, w: 620, h: 150, link: null },
      { id: "seats", name: "Seats", emoji: "🪑", x: 380, y: 310, w: 540, h: 380, link: null },
    ],
    objects: [
      {
        id: "projector",
        kind: "screen",
        variant: "projector",
        label: "Presenter screen",
        bind: "training-screen",
        // Narrowed and moved left in v2.35 to make room for the big TV.
        x: 360,
        y: 8,
        w: 200,
        h: 84,
        stand: { x: 460, y: 200 },
      },
      {
        id: "whiteboard",
        kind: "screen",
        variant: "whiteboard",
        label: "Whiteboard",
        bind: "training-whiteboard",
        x: 140,
        y: 18,
        w: 200,
        h: 74,
        stand: { x: 240, y: 180 },
      },
      wallClock("clock", 1100, 50, 172),
      lightSwitch(1170, { x: 1170, y: 160 }),
      thing("toggle", "blinds", "Blinds", [880, 12, 72, 34], { x: 980, y: 150 }),
      thing("prop", "planes", "Paper planes", [1150, 300, 22, 12], { x: 1160, y: 370 }),
      // Anyone in the room can draw on it; everyone sees the strokes (lobby-play.ts).
      thing("doodle", "drawing", "Drawing board", [120, 250, 160, 96], { x: 200, y: 380 }, "doodle"),
      // The big wall TV over the stage (v2.35, 2.4x the old one): watch a training video together
      // (lobby-watch.ts), or the room's share screen when someone presents (lobby-share.ts
      // `SHARE_SCREENS`). Its bottom edge stops above the walkable floor, so nobody stands in it.
      thing("tv", "training-display", "Training TV", [580, 2, 240, 104], { x: 700, y: 196 }, "tv-training"),
      {
        // The presenter's lectern, stage right: opens the Share panel for the big TV.
        id: "lectern",
        kind: "meetingpodium",
        label: "Lectern",
        bind: "training-lectern",
        x: 930,
        y: 150,
        w: 32,
        h: 56,
        stand: { x: 896, y: 196 },
      },
    ],
    // The lectern's body: walked round, not through.
    blocks: [{ x: 930, y: 180, w: 32, h: 26 }],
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
        x: 900,
        y: 16,
        w: 200,
        h: 76,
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
    layout: 1,
    size: { width: 1280, height: 832 },
    walk: GYM_WALK,
    spawn: { x: 1060, y: 430, w: 80, h: 60 },
    // Level 3, off the rest area's left wall.
    doors: [sideDoor("rest", "right", GYM_WALK, 400)],
    // In front of the lockers, facing the room (v2.43).
    seats: seatRow("bench-", "bench", "down", 730, [1020, 1140]),
    areas: [
      { id: "cardio", name: "Cardio", emoji: "🏃", x: 360, y: 110, w: 530, h: 130, link: null },
      { id: "weights", name: "Weights", emoji: "🏋️", x: 80, y: 260, w: 900, h: 190, link: null },
      { id: "stretch", name: "Stretch mats", emoji: "🧘", x: 100, y: 520, w: 360, h: 190, link: null },
      { id: "lockers", name: "Lockers", emoji: "🔐", x: 940, y: 520, w: 300, h: 270, link: null },
    ],
    objects: [
      thing("tv", "tv", "Gym TV", [140, 20, 100, 48], { x: 190, y: 172 }, "tv-gym"),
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
    blocks: [{ x: 960, y: 600, w: 260, h: 60 }],
    pomodoro: false,
  },
  {
    id: "meeting",
    name: "Meeting Room",
    emoji: "🤝",
    blurb: "Glass walls, a long table and the big screen for sharing. Step to the head of the table to present.",
    capacity: 24,
    // 2: v2.43 moved seats or added blocks.
    layout: 2,
    size: { width: 1120, height: 704 },
    walk: MEETING_WALK,
    spawn: { x: 480, y: 600, w: 160, h: 36 },
    // Level 1, down the office's aisle.
    doors: [bottomDoor("office", { x: 480, w: 160 }, MEETING_WALK.maxY)],
    // Centred on the table (v2.43: they sat 30 left of it).
    seats: [
      ...seatRow("north-", "chair", "down", 296, MEETING_CHAIRS),
      ...seatRow("south-", "chair", "up", 466, MEETING_CHAIRS),
    ],
    areas: [{ id: "table", name: "Meeting table", emoji: "🤝", x: 260, y: 270, w: 700, h: 230, link: null }],
    objects: [
      ...paperStackObjects("meeting"),
      {
        id: "screen",
        kind: "meetingscreen",
        label: "Meeting screen",
        bind: "meeting-screen",
        x: 400,
        y: 10,
        w: 320,
        h: 80,
        stand: { x: 560, y: 196 },
      },
      {
        // The head of the table, facing everyone: the presenter stands here.
        id: "podium",
        kind: "meetingpodium",
        label: "Presenter spot",
        bind: "meeting-podium",
        x: 870,
        y: 350,
        w: 40,
        h: 60,
        stand: { x: 920, y: 380 },
      },
      ...[410, 710].map((x, i): RoomObject => ({
        id: `share-${i + 1}`,
        kind: "sharescreen",
        label: "Table screen",
        bind: "meeting-share",
        x: x - 16,
        y: 336,
        w: 32,
        h: 20,
        stand: { x, y: 296 },
      })),
      {
        id: "whiteboard",
        kind: "screen",
        variant: "whiteboard",
        label: "Whiteboard",
        bind: "meeting-whiteboard",
        x: 130,
        y: 18,
        w: 180,
        h: 74,
        stand: { x: 220, y: 180 },
      },
      wallClock("clock", 880, 50, 172),
      lightSwitch(1010, { x: 1010, y: 172 }),
      // A pad of sticky notes on the table that opens your stickies (lobby-stickies.ts).
      ...stickyPadObjects("meeting"),
      ...officeKitObjects("meeting"),
    ],
    // The table: walked round, not over.
    blocks: [{ x: 270, y: 330, w: 580, h: 100 }],
    pomodoro: false,
  },
];
