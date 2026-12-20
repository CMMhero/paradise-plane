import type { LobbyFacing, LobbyRoomDef, LobbyRoomId, RoomDoor, Seat, SeatKind } from "./lobby.ts";
import type { ObjectKind, RoomObject } from "./lobby-objects.ts";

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
const GARDEN_WALK = { minX: 34, minY: 60, maxX: 1438, maxY: 926 };
const OFFICE_WALK = { minX: 34, minY: 124, maxX: 1438, maxY: 870 };
const TRAINING_WALK = { minX: 34, minY: 124, maxX: 1246, maxY: 806 };
const WAREHOUSE_WALK = { minX: 34, minY: 124, maxX: 1566, maxY: 998 };

/** A lift in the top wall whose doors open at `x` (its centre). */
const liftAt = (x: number, minY: number) => ({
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

/** A small gadget on the desk whose chair is at `x`, `y`; used from the aisle to its left. */
const deskGadget = (kind: "prop" | "toggle", bind: string, label: string, x: number, y: number): RoomObject =>
  thing(kind, bind, label, [x - 32, y - 56, 16, 18], { x: x - 48, y: y + 30 });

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
    // On Level 2, off the warehouse's right wall.
    doors: [bottomDoor("warehouse", { x: 400, w: 160 }, PANTRY_WALK.maxY)],
    seats: [...tableOfFour("table-a-", 300, 350), ...tableOfFour("table-b-", 620, 350)],
    areas: [
      { id: "counter", name: "Counter", emoji: "☕", x: 40, y: 104, w: 640, h: 110, link: null },
      { id: "tables", name: "Tables", emoji: "🍽️", x: 210, y: 260, w: 500, h: 200, link: null },
    ],
    objects: [
      { id: "coffee", kind: "coffee", x: 84, y: 54, w: 56, h: 60, stand: { x: 112, y: 176 } },
      { id: "water", kind: "water", x: 200, y: 44, w: 44, h: 104, stand: { x: 222, y: 180 } },
      { id: "microwave", kind: "microwave", x: 300, y: 70, w: 68, h: 42, stand: { x: 334, y: 176 } },
      { id: "vending", kind: "vending", x: 812, y: 30, w: 80, h: 120, stand: { x: 852, y: 188 } },
      wallClock("clock", 760, 52, 172),
      lightSwitch(24, { x: 60, y: 200 }),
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
    // Level 3's landing: the lift opens here, and the door leads out to the roof garden.
    doors: [bottomDoor("garden", { x: 500, w: 160 }, REST_WALK.maxY)],
    seats: [
      ...seatRow("bed-", "bed", "up", 214, [110, 250, 390, 530, 670]),
      { id: "hammock-1", x: 940, y: 270, kind: "hammock", facing: "down" },
      { id: "hammock-2", x: 940, y: 450, kind: "hammock", facing: "down" },
      ...seatRow("sofa-", "sofa", "up", 560, [140, 196, 252]),
      ...seatRow("beanbag-", "sofa", "up", 600, [760, 860]),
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
      // The gym corner.
      thing("exercise", "treadmill", "Treadmill", [340, 350, 60, 86], { x: 370, y: 395 }),
      thing("exercise", "punchbag", "Punching bag", [470, 320, 30, 80], { x: 485, y: 430 }),
      thing("exercise", "yoga", "Yoga mat", [560, 380, 50, 90], { x: 585, y: 425 }),
      thing("exercise", "pullup", "Pull-up bar", [660, 330, 60, 80], { x: 690, y: 400 }),
    ],
    pomodoro: false,
  },
  {
    id: "garden",
    name: "Garden",
    emoji: "🌳",
    blurb: "Fresh air up on the roof: trees, flowers, a pond with benches and a picnic table.",
    capacity: 48,
    layout: 1,
    size: { width: 1472, height: 960 },
    walk: GARDEN_WALK,
    spawn: { x: 72, y: 580, w: 120, h: 60 },
    doors: [sideDoor("rest", "left", GARDEN_WALK, 420)],
    seats: [
      ...seatRow("bench-n", "bench", "down", 360, [710, 810]),
      ...seatRow("bench-s", "bench", "up", 626, [710, 810]),
      { id: "picnic-w1", x: 1150, y: 250, kind: "bench", facing: "right" },
      { id: "picnic-e1", x: 1270, y: 250, kind: "bench", facing: "left" },
      { id: "picnic-w2", x: 1150, y: 310, kind: "bench", facing: "right" },
      { id: "picnic-e2", x: 1270, y: 310, kind: "bench", facing: "left" },
      { id: "hammock", x: 330, y: 250, kind: "hammock", facing: "down" },
      { id: "bench-e", x: 1320, y: 760, kind: "bench", facing: "left" },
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
    layout: 1,
    size: { width: 1472, height: 896 },
    walk: OFFICE_WALK,
    spawn: { x: 90, y: 230, w: 120, h: 50 },
    doors: [sideDoor("training", "right", OFFICE_WALK, 400), sideDoor("library", "left", OFFICE_WALK, 400)],
    seats: [320, 460, 600].flatMap((y, row) =>
      seatRow(`desk-${"abc"[row]}`, "desk", "up", y, [320, 416, 512, 720, 816, 912]),
    ),
    areas: [
      { id: "screens", name: "Wall screens", emoji: "📺", x: 290, y: 110, w: 900, h: 90, link: null },
      {
        id: "desks",
        name: "Desks",
        emoji: "🍅",
        x: 270,
        y: 230,
        w: 700,
        h: 400,
        link: { path: "/focus", label: "Open the focus timer" },
      },
    ],
    objects: [
      liftAt(144, OFFICE_WALK.minY),
      ...[420, 740, 1060].map((x, i) => ({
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
      wallClock("clock-1", 580, 50, 172),
      wallClock("clock-2", 900, 50, 172),
      wallClock("clock-digital", 248, 48, 172, "digital"),
      lightSwitch(60, { x: 60, y: 180 }),
      thing("prop", "fern", "Office fern", [1400, 174, 40, 70], { x: 1380, y: 270 }),
      thing("camera", "cctv-wall", "Security monitors", [60, 560, 150, 70], { x: 135, y: 700 }),
      // Gadgets on the desks.
      deskGadget("toggle", "fan", "Desk fan", 320, 320),
      deskGadget("prop", "lavalamp", "Lava lamp", 512, 320),
      deskGadget("prop", "newton", "Newton's cradle", 816, 320),
      deskGadget("prop", "spinner", "Fidget spinner", 416, 460),
      deskGadget("prop", "calendar", "Desk calendar", 720, 460),
      deskGadget("prop", "snowglobe", "Snow globe", 912, 460),
      deskGadget("prop", "radio", "Desk radio", 320, 600),
      deskGadget("prop", "miniplant", "Mini plant", 912, 600),
      deskGadget("prop", "inbox", "Inbox tray", 512, 600),
    ],
    pomodoro: false,
  },
  {
    id: "training",
    name: "Training Room",
    emoji: "🎓",
    blurb: "Rows of seats facing the big screen and a whiteboard. Step on the stage to present.",
    capacity: 40,
    layout: 1,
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
        x: 480,
        y: 8,
        w: 320,
        h: 88,
        stand: { x: 640, y: 200 },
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
      // A second TV for watching a training video together (lobby-watch.ts).
      thing("tv", "tv", "Training TV", [360, 20, 100, 48], { x: 410, y: 170 }, "tv-training"),
    ],
    pomodoro: false,
  },
  {
    id: "warehouse",
    name: "Warehouse",
    emoji: "🏭",
    blurb: "Racks of pipes, flanges, elbows, fittings and valves, and the stock terminal.",
    capacity: 32,
    layout: 1,
    size: { width: 1600, height: 1024 },
    walk: WAREHOUSE_WALK,
    spawn: { x: 90, y: 230, w: 120, h: 50 },
    doors: [sideDoor("pantry", "right", WAREHOUSE_WALK, 400)],
    seats: seatRow("bench-", "bench", "up", 900, [180, 260]),
    areas: [
      { id: "racks", name: "Racks", emoji: "📦", x: 340, y: 230, w: 940, h: 520, link: null },
      { id: "bay", name: "Loading bay", emoji: "🚚", x: 1300, y: 720, w: 260, h: 260, link: null },
    ],
    objects: [
      liftAt(144, WAREHOUSE_WALK.minY),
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
    ],
    pomodoro: false,
  },
];
