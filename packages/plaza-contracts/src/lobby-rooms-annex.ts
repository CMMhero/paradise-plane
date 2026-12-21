import type { LobbyRoomDef } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";
import { lightSwitch, sideDoor, thing, wallClock } from "./lobby-rooms.ts";

/**
 * The two back rooms added late in v2.35:
 *
 * - The server room, on Level 1 behind the office's right wall: a glass-walled cage of rack
 *   cabinets whose LEDs blink with the Plaza host's real load, and the operator's console outside
 *   the glass that opens the Server status panel (`GET /api/lobby/server-stats`).
 * - The archive, on the ground floor behind the warehouse's left wall: a bank of mobile compact
 *   shelving you crank open (relayed to the room as a `prop` play), stacks of archive boxes and
 *   folders, and the index terminal that opens the Archive panel.
 *
 * lobby.ts spreads `ANNEX_ROOMS` into `LOBBY_ROOMS`; the floors live in lobby-floors.ts. Lobby units
 * throughout; the top wall's floor edge is `walk.minY - 26`.
 *
 * This file imports only types from lobby.ts, so lobby.ts can import it.
 */

const SERVER_WALK = { minX: 34, minY: 124, maxX: 1054, maxY: 678 };
const ARCHIVE_WALK = { minX: 34, minY: 124, maxX: 1118, maxY: 742 };

/** One rack object: two cabinets side by side, seen from the cold aisle in front. */
export const SERVER_RACK_SIZE = { w: 128, h: 76 } as const;
/** The rack objects' top-left corners: two rows of four, eight objects, sixteen cabinets. */
export const SERVER_RACKS: readonly { x: number; y: number }[] = [160, 380].flatMap((y) =>
  [330, 480, 630, 780].map((x) => ({ x, y })),
);
/** The glass cage round the racks: its left wall (with the cage door between `doorY0` and `doorY1`) and front. */
export const SERVER_CAGE = { x: 246, doorY0: 290, doorY1: 430, frontY: 624, right: SERVER_WALK.maxX } as const;

/** The compact shelving bank: units run front to back, side by side, with their crank wheels at the front. */
export const ARCHIVE_SHELVING = { x: 70, y: 130, w: 540, h: 340, units: 9 } as const;

const serverRacks = (): RoomObject[] =>
  SERVER_RACKS.map(({ x, y }, i) =>
    thing(
      "prop",
      "server-rack",
      `Rack ${String.fromCharCode(65 + Math.floor(i / 4))}${(i % 4) + 1}`,
      [x, y, SERVER_RACK_SIZE.w, SERVER_RACK_SIZE.h],
      { x: x + SERVER_RACK_SIZE.w / 2, y: y + SERVER_RACK_SIZE.h + 40 },
      `rack-${i + 1}`,
    ),
  );

export const ANNEX_ROOMS: readonly LobbyRoomDef[] = [
  {
    id: "server",
    name: "Server Room",
    emoji: "🗄️",
    blurb: "Rack cabinets behind glass, blinking with the server's real load, and the status console.",
    capacity: 16,
    layout: 1,
    size: { width: 1088, height: 704 },
    walk: SERVER_WALK,
    spawn: { x: 80, y: 220, w: 100, h: 40 },
    // Level 1, through the office's right wall; the cage door lines up with it.
    doors: [sideDoor("office", "left", SERVER_WALK, 300)],
    seats: [],
    areas: [
      { id: "cage", name: "Rack cage", emoji: "🗄️", x: 260, y: 130, w: 790, h: 490, link: null },
      { id: "noc", name: "Console", emoji: "🖥️", x: 40, y: 440, w: 200, h: 230, link: null },
    ],
    objects: [
      ...serverRacks(),
      {
        // The operator's console outside the glass: opens the Server status panel.
        id: "console",
        kind: "terminal",
        label: "Server console",
        bind: "server-console",
        x: 112,
        y: 462,
        w: 56,
        h: 44,
        stand: { x: 140, y: 590 },
      },
      {
        // The status wall over the console: live gauges for everyone who walks in.
        id: "status-wall",
        kind: "screen",
        variant: "wall",
        label: "Status wall",
        bind: "server-wall",
        x: 50,
        // Below the cable ladder along the top of the wall.
        y: 20,
        w: 180,
        h: 72,
        stand: { x: 140, y: 170 },
      },
      wallClock("clock", 340, 48, 150, "digital"),
      // Left of the fire suppression panel (the gas cylinder hangs at the right end of the wall).
      lightSwitch(912, { x: 912, y: 150 }),
    ],
    blocks: [
      ...SERVER_RACKS.map(({ x, y }) => ({ x, y, w: SERVER_RACK_SIZE.w, h: SERVER_RACK_SIZE.h })),
      // The glass: the cage's left wall either side of its door, and its front.
      { x: SERVER_CAGE.x, y: 124, w: 10, h: SERVER_CAGE.doorY0 - 124 },
      { x: SERVER_CAGE.x, y: SERVER_CAGE.doorY1, w: 10, h: SERVER_CAGE.frontY - SERVER_CAGE.doorY1 },
      { x: SERVER_CAGE.x, y: SERVER_CAGE.frontY, w: SERVER_CAGE.right - SERVER_CAGE.x, h: 10 },
      // The cooling unit and the UPS on the cage's right.
      { x: 960, y: 400, w: 84, h: 160 },
      // The console desk.
      { x: 56, y: 496, w: 170, h: 44 },
    ],
    pomodoro: false,
  },
  {
    id: "archive",
    name: "Archive",
    emoji: "🗃️",
    blurb: "Mobile compact shelving to crank open, archive boxes, folders and the index terminal.",
    capacity: 16,
    layout: 1,
    size: { width: 1152, height: 768 },
    walk: ARCHIVE_WALK,
    spawn: { x: 960, y: 560, w: 80, h: 40 },
    // Ground floor, through the warehouse's left wall.
    doors: [sideDoor("warehouse", "right", ARCHIVE_WALK, 420)],
    seats: [],
    areas: [
      { id: "shelving", name: "Compact shelving", emoji: "🗄️", x: 60, y: 120, w: 560, h: 440, link: null },
      { id: "boxes", name: "Archive boxes", emoji: "📦", x: 900, y: 120, w: 220, h: 620, link: null },
    ],
    objects: [
      // The whole bank down to its crank wheels: turning one opens a new aisle for everyone (a `prop`
      // play). Its footprint covers the bank so the live units are never culled or tapped through.
      thing(
        "prop",
        "compactor",
        "Mobile shelving",
        [ARCHIVE_SHELVING.x, ARCHIVE_SHELVING.y, ARCHIVE_SHELVING.w, ARCHIVE_SHELVING.h + 26],
        { x: 340, y: 540 },
        "compactor",
      ),
      {
        id: "index",
        kind: "terminal",
        label: "Archive index",
        bind: "archive-index",
        x: 860,
        y: 166,
        w: 52,
        h: 44,
        stand: { x: 886, y: 300 },
      },
      wallClock("clock", 900, 50, 150),
      // Left of the retention notice.
      lightSwitch(620, { x: 640, y: 160 }),
    ],
    blocks: [
      ARCHIVE_SHELVING,
      // The index desk.
      { x: 820, y: 200, w: 150, h: 46 },
      // Archive boxes stacked along the right wall and in the bottom corners.
      { x: 1000, y: 130, w: 110, h: 270 },
      { x: 900, y: 620, w: 210, h: 110 },
      { x: 50, y: 620, w: 250, h: 110 },
      // The folder table.
      { x: 660, y: 560, w: 150, h: 70 },
    ],
    pomodoro: false,
  },
];
