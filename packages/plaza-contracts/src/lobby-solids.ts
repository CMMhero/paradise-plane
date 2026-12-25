import { curvedDeskGround, terraceGround } from "./lobby-curve.ts";
import { MEETING_PLANS, type MeetingRoomId } from "./lobby-meeting.ts";
import type { LobbyRoomDef, LobbyRoomId, Seat } from "./lobby.ts";
import { SOLE, type WalkBlock } from "./lobby-motion.ts";
import type { RoomObject } from "./lobby-objects.ts";
import { flightBlocks, WELL_WALLS } from "./lobby-stairs.ts";

/**
 * What stands on the floor and cannot be walked through (v2.48), one source for the browser and the server.
 *
 * Everything here is written as `ground`: the strip of floor a thing stands on, as it is painted, never its tall
 * picture. So you walk behind a tree's crown, a lamp or a shelf and stop where its foot is. `blockOf` turns that into
 * the room's `blocks`, which keep out a person's centre: their soles are `SOLE` below it and their body reaches
 * `BODY` to either side, so shoes stop at the edge of what is drawn, on every side of it.
 *
 * Seats and objects bring their own ground by kind (`SEAT_GROUND`, `OBJECT_GROUND`), so a new chair or machine is
 * solid by itself. What a room's painter adds (plants, tables, crates) is listed per room in `DECOR_GROUND`.
 * What is drawn on the floor but not solid says why in `WALK_OVER`; plaza-ui `solids.test.ts` holds the two
 * against what the painters draw.
 *
 * This file imports no values from lobby.ts, so lobby.ts can import it.
 */

export type Ground = { x: number; y: number; w: number; h: number };

/** How near a person's centre comes to the side of a thing: a shoulder may lean over it. */
export const BODY = 5;
/** Shoes stop this far in front of a thing rather than on its edge. */
const TOE = 3;

export const blockOf = ({ x, y, w, h }: Ground): WalkBlock => ({
  x: x - BODY,
  y: y - SOLE,
  w: w + BODY * 2,
  h: h + TOE,
});

type OnSeat = (seat: Seat, room: LobbyRoomId) => readonly Ground[];
const at =
  (dx: number, dy: number, w: number, h: number): OnSeat =>
  ({ x, y }) => [{ x: x + dx, y: y + dy, w, h }];
const across = (seat: Seat) => seat.facing === "left" || seat.facing === "right";
const sofaDown = at(-31, -8, 62, 28);
const sofaLeft = at(-22, -17, 46, 50);
const sofaRight = at(-24, -17, 46, 50);
const benchDown = at(-33, 2, 66, 17);
const benchLeft = at(-12, -15, 30, 44);
const benchRight = at(-18, -15, 30, 44);
const chairBase = at(-13, 4, 26, 14);
const boardChair = at(-16, -2, 32, 22);
const cafeChair = at(-14, -5, 28, 14);
const stool = at(-12, 2, 24, 10);
const bed = at(-34, -36, 68, 95);
const slung = at(-46, 2, 92, 21);
const frame = at(-69, -16, 138, 42);

/** The floor each kind of seat stands on. Null: nothing to bump into (a mark on the floor, a spot before a door). */
export const SEAT_GROUND: Readonly<Record<Seat["kind"], OnSeat | null>> = {
  // The chair, and the desk in front of it.
  desk: ({ x, y }) => [
    { x: x - 12, y: y + 4, w: 24, h: 12 },
    { x: x - 34, y: y + 18, w: 68, h: 26 },
  ],
  sofa: (seat, room) =>
    (seat.facing === "left" ? sofaLeft : seat.facing === "right" ? sofaRight : sofaDown)(seat, room),
  bench: (seat, room) =>
    (seat.facing === "left" ? benchLeft : seat.facing === "right" ? benchRight : benchDown)(seat, room),
  // A prayer rug is a place to sit too, and lies flat.
  stool: (seat, room) =>
    seat.id.startsWith("rug-") ? [] : (room === "cafe" && across(seat) ? cafeChair : stool)(seat, room),
  chair: (seat, room) => (room.startsWith("meeting") ? boardChair : chairBase)(seat, room),
  bed,
  hammock: (seat, room) => (room === "garden" ? slung : frame)(seat, room),
  podium: null,
  stall: null,
  urinal: null,
};

type OnObject = (o: RoomObject) => readonly Ground[];
/** The lowest `deep` of the picture. */
const foot =
  (deep: number, side = 0, up = 0): OnObject =>
  ({ x, y, w, h }) => [{ x: x + side, y: y + h - deep - up, w: w - side * 2, h: deep }];
/** A post under the middle, `w` wide, its foot `up` over the picture's lower edge. */
const post =
  (w: number, up = 0): OnObject =>
  (o) => [{ x: o.x + o.w / 2 - w / 2, y: o.y + o.h - 7 - up, w, h: 7 }];
/** Part of the picture, as offsets from its corner. */
const part =
  (...boxes: readonly (readonly [dx: number, dy: number, w: number, h: number])[]): OnObject =>
  ({ x, y }) =>
    boxes.map(([dx, dy, w, h]) => ({ x: x + dx, y: y + dy, w, h }));

/**
 * The floor each object stands on, by `bind` or kind. Machines you get on are solid where you are not:
 * the console of a treadmill, not its belt. Those with no row hang on a wall, lie flat or stand on a table.
 */
export const OBJECT_GROUND: Readonly<Record<string, OnObject>> = {
  // Against the wall and round the rooms.
  vending: foot(34),
  water: (o) => (o.h < 80 ? [{ x: o.x + 5, y: o.y + 41, w: o.w - 10, h: 15 }] : foot(30)(o)),
  filter: foot(30),
  fridge: foot(36),
  printer: foot(16),
  filecabinet: foot(17),
  jukebox: foot(20),
  vitrine: foot(26),
  albumshelf: foot(22),
  packbox: foot(18),
  cabinet: foot(22),
  photobooth: foot(34),
  piano: foot(20, 6, -8),
  shoerack: foot(26),
  "shoerack-small": foot(20),
  locker: foot(32),
  stock: part([18, 46, 28, 14]),
  facescan: part([7, 52, 16, 12]),
  sanitizerstand: foot(6, 2),
  gokiosk: foot(8, 4),
  // The shop: the shelf's foot, the counter and the staff's floor between them.
  cashier: foot(106, 2, 2),
  umbrella: part([0, 92, 20, 7]),
  // Tanks on their cabinets.
  feature: foot(38),
  desk: foot(28),
  fishtank: foot(32),
  // Games you stand round.
  pingpong: foot(58),
  foosball: foot(34, 4, -6),
  // A tall plant, watered from beside its pot.
  fern: ({ x, y }) => [{ x: x + 6, y: y + 58, w: 28, h: 13 }],
  // The garden.
  planter: foot(20),
  pondfeed: post(8),
  feeder: post(8),
  vane: post(10),
  gnome: foot(6, 2),
  minigolf: foot(12),
  golfcard: post(12, -12),
  // The warehouse and the server room.
  shelf: foot(38),
  "server-rack": foot(38),
  // Pipo's feet (lobby-mascots.ts).
  "mascot-pipo": foot(8, 6),
  // The gym.
  treadmill: part([2, 14, 56, 14]),
  bike: part([27, 48, 24, 18]),
  crosstrainer: part([34, 62, 28, 16]),
  rower: part([100, 26, 26, 16]),
  benchpress: part([2, 28, 96, 40]),
  squat: part([0, 76, 14, 22], [74, 76, 14, 22]),
  pullup: part([0, 60, 9, 22], [51, 60, 9, 22]),
  punchbag: part([10, 68, 44, 10]),
  kettlebell: foot(12),
  dumbbells: foot(14),
};

const WALL = "hangs on the wall";
const LAID = "stands on furniture that is solid itself";
const FLAT = "lies flat on the floor";
const OWN = "solid with the room's decor (`DECOR_GROUND`)";
const why = (reason: string, ...things: readonly string[]) => Object.fromEntries(things.map((one) => [one, reason]));

/** The objects with no ground of their own, by `bind` or kind, and why they are not in anybody's way. */
export const WALK_OVER: Readonly<Record<string, string>> = {
  ...why(
    WALL,
    "lift",
    "sanitizer",
    "directory",
    "hall-notices",
    "analog",
    "digital",
    "whats-new",
    "mailbox",
    "painting",
  ),
  ...why(WALL, "wallcalendar", "cctv", "mirror", "lights", "dartboard", "tv", "wiki", "book", "cafe-menu", "vanity"),
  ...why(WALL, "firstaid", "blinds", "tips", "office-wall-1", "office-wall-2", "office-wall-3", "office-board"),
  ...why(WALL, "training-screen", "training-display", "fingerprint", "warehouse-board", "garage-board", "gym-board"),
  ...why(WALL, "meeting-screen", "server-wall", "kiblat", "quranshelf", "prayertimes", "wudhu", "handdryer"),
  ...why(WALL, "papertowel", "urinal", "changingtable"),
  ...why(WALL, "staffwall", "levelchart", "saplab", "seasonposter", "trophyshelf", "displaytablet"),
  ...why(LAID, "deskphone", "stickypad", "candyjar", "paperstack", "rubik", "remote", "globe", "laptop", "coffee"),
  ...why(LAID, "piggy", "microwave", "espresso", "sink", "fan", "lavalamp", "newton", "spinner", "calendar"),
  ...why(LAID, "snowglobe", "radio", "miniplant", "inbox", "work-console", "planes", "meeting-share", "bathduck"),
  ...why(LAID, "server-console", "archive-index"),
  ...why(FLAT, "yoga", "rccar"),
  ...why(OWN, "reception", "arcade", "garden-links", "cctv-wall", "training-whiteboard", "drawing", "training-lectern"),
  ...why(OWN, "evcharger", "carwash", "carlift", "meeting-podium", "meeting-whiteboard", "compactor", "stalldoor"),
  duck: "floats on the pond, which is solid",
  vacuum: "a low dock and a small robot that goes round people: one can always step over it",
};

/** A plant in a pot, a trough of them, a shrub, a bin: where the art puts their feet. */
const pot = (x: number, y: number): Ground => ({ x: x - 10, y: y + 8, w: 20, h: 11 });
const trough = (x: number, y: number, w: number): Ground => ({ x, y: y + 13, w, h: 16 });
const shrub = (x: number, y: number): Ground => ({ x: x - 24, y, w: 48, h: 14 });
const box = (x: number, y: number, w: number, h: number): Ground => ({ x, y, w, h });

/** The screen of wood slats that closes the office's sofa corner off from the desks, by its front foot. */
export const OFFICE_SCREEN = { x: 1112, y: 640, w: 172 } as const;

/** A meeting room's table, whiteboard, credenza, lectern and plants (lobby-meeting.ts). */
function meetingGround(id: MeetingRoomId): Ground[] {
  const { table, whiteboard, credenza, podium, plants } = MEETING_PLANS[id];
  return [
    box(table.x + 2, table.y + 18, table.w - 4, table.h - 8),
    box(whiteboard.x + 4, whiteboard.y + 122, 76, 13),
    box(credenza.x, credenza.y + 32, credenza.w, 28),
    box(podium.x + 30, 144, 28, 16),
    ...plants.map(({ x, y }) => pot(x, y)),
  ];
}

/** What each room's painter stands on the floor besides its seats and objects. */
export const DECOR_GROUND: Readonly<Record<LobbyRoomId, readonly Ground[]>> = {
  hallway: [
    // The reception: the counter and the staff's side of it.
    box(495, 141, 330, 152),
    // Bins by the lift, the gates' posts and the security desk.
    box(870, 154, 20, 14),
    box(1030, 154, 20, 14),
    ...[840, 920, 1000, 1080].map((x) => box(x - 8, 578, 16, 20)),
    box(656, 516, 132, 40),
    // The waiting area's low table and its two lamps.
    box(1288, 448, 136, 44),
    box(1468, 408, 30, 17),
    box(1468, 540, 30, 17),
    pot(1563, 156),
    // The figure-eight fountain's planter.
    box(566, 698, 108, 28),
    trough(1240, 702, 120),
    trough(34, 316, 56),
    trough(34, 604, 56),
  ],
  lounge: [
    // The TV's bench, the hearth, the coffee table, the board-game table.
    box(216, 96, 168, 17),
    box(596, 100, 168, 22),
    box(234, 256, 132, 46),
    box(266, 652, 68, 44),
    // The arcade cabinets, the lamp by the fire.
    ...[936, 1000, 1064, 1128].map((x) => box(x, 162, 48, 24)),
    box(819, 258, 22, 10),
    pot(470, 112),
    pot(1236, 112),
    pot(60, 790),
    pot(1236, 600),
  ],
  library: [
    // The study table, the free-standing shelves, the nook's lamp tables.
    box(708, 236, 84, 146),
    box(695, 504, 202, 32),
    box(695, 634, 202, 32),
    box(940, 284, 30, 18),
    box(940, 394, 30, 18),
    pot(900, 110),
    pot(1070, 110),
    pot(200, 640),
    pot(1060, 700),
  ],
  cafe: [
    box(40, 116, 420, 34),
    ...(
      [
        [620, 180],
        [840, 180],
        [620, 300],
        [840, 300],
        [620, 420],
        [840, 420],
        [400, 300],
        [400, 420],
      ] as const
    ).map(([x, y]) => box(x - 20, y, 40, 25)),
    // The planters behind the booth, its long table.
    trough(62, 470, 110),
    trough(178, 470, 110),
    box(66, 562, 218, 21),
    // The terrace: the glass wall either side of its opening, the round tables, the parasol.
    ...terraceGround(),
    pot(972, 110),
    pot(40, 690),
    pot(972, 690),
  ],
  pantry: [
    box(40, 112, 160, 36),
    box(248, 112, 460, 36),
    // The round tables: broad at the middle, narrow at the ends.
    ...[330, 630].map((x) => box(x - 26, 362, 52, 40)),
    box(724, 134, 26, 16),
    pot(60, 600),
    pot(900, 600),
  ],
  rest: [
    ...[180, 320, 460, 600].map((x) => box(x - 14, 164, 28, 18)),
    box(566, 450, 38, 20),
    box(134, 598, 122, 22),
    box(1055, 354, 22, 10),
    pot(60, 700),
    pot(1080, 160),
  ],
  garden: [
    // The pond inside its ring of stones, wide in the middle.
    box(646, 404, 228, 174),
    box(606, 436, 308, 114),
    box(590, 468, 346, 46),
    // Tree trunks, then the palms' thinner ones.
    ...[228, 412].map((x) => box(x, 243, 24, 17)),
    ...(
      [
        [1008, 136],
        [148, 770],
        [1288, 470],
      ] as const
    ).map(([x, y]) => box(x + 4, y + 10, 16, 10)),
    ...(
      [
        [80, 120],
        [520, 110],
        [1400, 160],
        [1390, 520],
        [384, 556],
        [1180, 880],
      ] as const
    ).map(([x, y]) => shrub(x, y)),
    // The terrace's table, the hose cabinet, the notice board's legs, the picnic table, the flower beds.
    box(236, 412, 40, 14),
    box(36, 264, 40, 26),
    box(604, 104, 112, 9),
    box(1174, 244, 72, 94),
    box(420, 808, 180, 29),
    box(640, 808, 180, 29),
    box(880, 808, 160, 29),
    // The golf course: the mill, the rocks and shrubs of its sand garden, its sign.
    box(1784, 766, 62, 36),
    box(1660, 430, 30, 16),
    box(1825, 502, 34, 18),
    shrub(1780, 410),
    shrub(1849, 430),
    shrub(1650, 520),
    box(1746, 532, 12, 9),
  ],
  office: [
    // The benches between the desks, one run per row, and the long curved desk.
    ...[238, 378, 518].map((y) => box(278, y + 40, 276, 24)),
    ...curvedDeskGround(),
    box(OFFICE_SCREEN.x, OFFICE_SCREEN.y - 8, OFFICE_SCREEN.w, 8),
    // The binder cabinet, the console desk, the security monitors' desk, the coffee table, bins.
    box(1040, 126, 160, 17),
    box(1096, 292, 220, 34),
    box(60, 628, 150, 28),
    box(1152, 758, 92, 22),
    box(562, 478, 16, 10),
    box(562, 618, 16, 10),
  ],
  training: [
    // The boards on their stands, the lectern, the water table.
    box(440, 230, 76, 13),
    box(762, 232, 80, 13),
    box(940, 216, 28, 20),
    box(1164, 318, 72, 24),
    pot(1220, 780),
    pot(60, 780),
  ],
  warehouse: [
    box(36, 590, 72, 280),
    box(384, 896, 314, 22),
    box(744, 896, 314, 22),
    // The pile of long crates and the cartons on their pallet.
    box(1434, 656, 106, 20),
    box(1484, 708, 55, 20),
    box(1326, 824, 92, 36),
    pot(1540, 200),
  ],
  garage: [
    // The barrier before the pump, the posts at the ends of the first and last bay.
    box(382, 270, 116, 22),
    box(763, 250, 8, 18),
    box(1365, 250, 8, 18),
    // Fuel pump, the bays along the back wall, the tool bench.
    box(400, 226, 62, 36),
    box(527, 196, 226, 70),
    box(792, 192, 216, 70),
    box(1062, 196, 296, 70),
    box(1420, 172, 136, 34),
    // The box truck in the yard, the two cars, the scooters.
    box(1012, 474, 376, 62),
    box(1070, 652, 444, 58),
    box(786, 334, 552, 38),
    // The dock lane, kept clear for the forklift and the truck.
    box(42, 817, 876, 80),
    // The working corners: charging, washing, the lift.
    box(335, 392, 22, 12),
    box(386, 360, 168, 42),
    box(324, 680, 34, 14),
    box(388, 612, 210, 80),
    box(702, 684, 20, 12),
    box(748, 600, 192, 96),
    box(944, 628, 36, 66),
    // The generator, pallets, tyres, a drum, two cones by the street door.
    box(62, 678, 108, 26),
    box(184, 664, 70, 18),
    box(1424, 268, 44, 18),
    box(1486, 262, 30, 13),
    box(1540, 598, 16, 5),
    box(1540, 638, 16, 5),
    pot(60, 160),
  ],
  gym: [box(912, 638, 66, 21), pot(1220, 300), pot(1220, 780), pot(940, 760)],
  meeting: meetingGround("meeting"),
  "meeting-valve": meetingGround("meeting-valve"),
  "meeting-pipe": meetingGround("meeting-pipe"),
  server: [
    // The glass cage: its left side either side of the door, and its front.
    box(251, 141, 1, 146),
    box(251, 450, 1, 178),
    box(251, 622, 798, 8),
    // Cooling, power, the operator's desk, the bin.
    box(964, 486, 78, 72),
    box(972, 244, 60, 18),
    box(58, 526, 166, 26),
    box(202, 646, 24, 14),
  ],
  archive: [
    // The shelving bank on its rails, the index desk, the boxes, the folder table.
    box(66, 150, 548, 338),
    box(822, 222, 146, 24),
    box(1002, 206, 104, 194),
    box(902, 662, 208, 66),
    box(662, 590, 146, 40),
  ],
  musholla: [
    // The low tiled wall round the wudhu area.
    box(789, 141, 6, 190),
    box(789, 392, 260, 12),
    pot(60, 150),
    pot(220, 640),
  ],
  stairwell: WELL_WALLS,
  "restroom-men": [box(72, 112, 236, 24), box(666, 118, 248, 78), box(414, 144, 20, 14), pot(1028, 336)],
  "restroom-women": [
    box(72, 112, 236, 24),
    box(442, 118, 392, 78),
    box(864, 112, 146, 24),
    box(414, 144, 20, 14),
    pot(1092, 336),
  ],
};
/** The mop sign beside the wet patch (lobby-restrooms.ts `WET_FLOOR`). */
const MOP_SIGN = box(602, 288, 26, 9);

/** Everything solid in `room`, as the floor it stands on. */
export function groundOf(room: Pick<LobbyRoomDef, "id" | "seats" | "objects">): readonly Ground[] {
  return [
    ...DECOR_GROUND[room.id],
    ...(room.id.startsWith("restroom-") ? [MOP_SIGN] : []),
    ...room.seats.flatMap((seat) => SEAT_GROUND[seat.kind]?.(seat, room.id) ?? []),
    ...room.objects.flatMap((o) => ((o.bind && OBJECT_GROUND[o.bind]) || OBJECT_GROUND[o.kind])?.(o) ?? []),
  ];
}

/** A gap nobody fits through: between two arcade cabinets, a chair and its table, a rack and the wall. */
export const SLIT = 9;

/** Solids by a wall go on into it this far, or somebody hugging the wall would slip by along its very edge. */
const INTO_WALL = 20;

/** Closes the gaps under `SLIT` wide between solids that stand side by side, and the seams of those that touch. */
function slitsOf(blocks: readonly WalkBlock[]): WalkBlock[] {
  const thin = (gap: number) => gap >= 0 && gap < SLIT;
  return blocks.flatMap((a) =>
    blocks.flatMap((b) => {
      const left = Math.max(a.x, b.x);
      const right = Math.min(a.x + a.w, b.x + b.w);
      const top = Math.max(a.y, b.y);
      const bottom = Math.min(a.y + a.h, b.y + b.h);
      if (thin(left - right) && a.x < b.x && bottom > top)
        return [{ x: right - 1, y: top, w: left - right + 2, h: bottom - top }];
      if (thin(top - bottom) && a.y < b.y && right > left)
        return [{ x: left, y: bottom - 1, w: right - left, h: top - bottom + 2 }];
      return [];
    }),
  );
}

/** The room with its solids as `blocks`; what lies outside where people can go is left out. */
export function withSolids(room: LobbyRoomDef): LobbyRoomDef {
  const { minX, minY, maxX, maxY } = room.walk;
  const blocks = groundOf(room).flatMap((ground) => {
    const b = blockOf(ground);
    const right = b.x + b.w;
    const bottom = b.y + b.h;
    if (right <= minX || b.x >= maxX || bottom <= minY || b.y >= maxY) return [];
    const x = b.x < minX + SLIT ? minX - INTO_WALL : b.x;
    const y = b.y < minY + SLIT ? minY - INTO_WALL : b.y;
    return [
      {
        x,
        y,
        w: (right > maxX - SLIT ? maxX + INTO_WALL : right) - x,
        h: (bottom > maxY - SLIT ? maxY + INTO_WALL : bottom) - y,
      },
    ];
  });
  return { ...room, blocks: [...blocks, ...slitsOf(blocks), ...flightBlocks(room.flights)] };
}
