import { accessObjects } from "./lobby-access.ts";
import type { LobbyRoomDef, LobbyRoomId, Seat } from "./lobby.ts";
import type { RoomObject } from "./lobby-objects.ts";
import { officeKitObjects } from "./lobby-office-kit.ts";
import { paperStackObjects } from "./lobby-paper.ts";
import { lightSwitch, tallPlant, topDoor, wallClock } from "./lobby-rooms.ts";
import { stickyPadObjects } from "./lobby-stickies.ts";

/**
 * The three meeting rooms (v2.48), named as in the real office: Flange, Valve and Pipe. Valve is off the
 * office, Flange and Pipe are side by side off the lounge a floor up. Flange is the large one and is the meeting room there always was: it keeps the id `meeting`, its
 * layout and its seat ids. Valve and Pipe are smaller; Pipe is laid out the other way round.
 *
 * Each has its own screen, share, whiteboard and table things. What they count for is one thing: a visit to any of
 * them is a visit to `meeting` (`recordedRoom`), so no achievement got harder.
 */

export const MEETING_ROOM_IDS = ["meeting", "meeting-valve", "meeting-pipe"] as const;
export type MeetingRoomId = (typeof MEETING_ROOM_IDS)[number];
/** Browsers from before v2.48 do not know these two. */
export const NEW_MEETING_ROOMS: readonly LobbyRoomId[] = ["meeting-valve", "meeting-pipe"];
export const isMeetingRoom = (id: string): id is MeetingRoomId => (MEETING_ROOM_IDS as readonly string[]).includes(id);
/** Its name where there is no room for the whole: "Valve", not "Meeting: V…". */
export const shortRoomName = ({ id, name }: Pick<LobbyRoomDef, "id" | "name">): string =>
  isMeetingRoom(id) ? name.replace("Meeting: ", "") : name;
/** As in "In the Lounge": the meeting rooms go by name, without "the". */
export const theRoom = ({ id, name }: Pick<LobbyRoomDef, "id" | "name">): string =>
  isMeetingRoom(id) ? name : `the ${name}`;
/** The room a visit is written down as. */
export const recordedRoom = (id: LobbyRoomId): LobbyRoomId => (isMeetingRoom(id) ? "meeting" : id);

/** A chair's place along the table, and the table's own room before the first and after the last. */
const CHAIR_STEP = 62;
const TABLE_END = 32;

export type MeetingPlan = {
  id: MeetingRoomId;
  /** On the glass, in orange. */
  title: string;
  width: number;
  height: number;
  /** It runs away from the wall screen, so both sides see it. Chairs sit along both long sides, at `chairs` (y). */
  table: { x: number; y: number; w: number; h: number };
  chairs: readonly number[];
  /** The screen's side the presenter stands on: 1 right, -1 left. The whiteboard is on the other. */
  side: 1 | -1;
  whiteboard: { x: number; y: number; w: number; h: number };
  podium: { x: number; y: number; w: number; h: number };
  credenza: { x: number; y: number; w: number; h: number };
  /** The wall behind the screen that is oak slats, and the stretch that is glass with the room's name. */
  slats: { x: number; w: number };
  glass: { x: number; w: number };
  /** The room's own piece on the slats: its middle. */
  piece: { x: number; y: number };
  /** The way in: a glass door in that stretch, towards the hall before it (its middle). */
  door: number;
  clock: number;
  aircon: number;
  light: number;
  plants: readonly { x: number; y: number }[];
};

function plan(
  id: MeetingRoomId,
  title: string,
  size: { width: number; height: number; tableWidth: number; perSide: number; side: 1 | -1 },
  rest: Pick<MeetingPlan, "credenza" | "glass" | "door" | "clock" | "aircon" | "light" | "plants">,
): MeetingPlan {
  const { width, height, tableWidth: w, perSide, side } = size;
  const cx = width / 2;
  const y = 226;
  const half = w >= 160 ? 186 : 156;
  return {
    id,
    title,
    width,
    height,
    table: { x: cx - w / 2, y, w, h: CHAIR_STEP * (perSide - 1) + TABLE_END * 2 },
    chairs: Array.from({ length: perSide }, (_, i) => y + TABLE_END + i * CHAIR_STEP),
    side,
    whiteboard: { x: side === 1 ? cx - 248 : cx + 164, y: 108, w: 84, h: 116 },
    podium: { x: side === 1 ? cx + 132 : cx - 172, y: 116, w: 40, h: 60 },
    slats: { x: cx - half, w: half * 2 },
    piece: { x: cx - side * 132, y: 50 },
    ...rest,
  };
}

export const MEETING_PLANS: Readonly<Record<MeetingRoomId, MeetingPlan>> = {
  meeting: plan(
    "meeting",
    "FLANGE",
    { width: 896, height: 704, tableWidth: 160, perSide: 5, side: 1 },
    {
      credenza: { x: 728, y: 552, w: 130, h: 60 },
      glass: { x: 22, w: 224 },
      door: 88,
      clock: 660,
      aircon: 744,
      light: 800,
      plants: [{ x: 836, y: 420 }],
    },
  ),
  "meeting-valve": plan(
    "meeting-valve",
    "VALVE",
    { width: 832, height: 608, tableWidth: 128, perSide: 3, side: 1 },
    {
      credenza: { x: 664, y: 466, w: 130, h: 60 },
      glass: { x: 22, w: 208 },
      door: 86,
      clock: 612,
      aircon: 692,
      light: 770,
      plants: [{ x: 772, y: 190 }],
    },
  ),
  "meeting-pipe": plan(
    "meeting-pipe",
    "PIPE",
    { width: 832, height: 608, tableWidth: 128, perSide: 3, side: -1 },
    {
      credenza: { x: 38, y: 466, w: 130, h: 60 },
      glass: { x: 602, w: 208 },
      door: 746,
      clock: 220,
      aircon: 140,
      light: 50,
      plants: [{ x: 60, y: 190 }],
    },
  ),
};

function meetingRoom(id: MeetingRoomId, name: string, emoji: string, blurb: string): LobbyRoomDef {
  const { width, height, table, chairs, whiteboard, podium, side, clock, light } = MEETING_PLANS[id];
  const cx = width / 2;
  const walk = { minX: 34, minY: 124, maxX: width - 34, maxY: height - 26 };
  const [left, right] = [table.x - 26, table.x + table.w + 26];
  /** Between two chairs, on the floor beside the table: where the things on it are used from. */
  const between = (i: number) => chairs[i]! + CHAIR_STEP / 2;
  const laptops = [
    [table.x + 32, between(0), left],
    [table.x + table.w - 32, between(chairs.length - 2), right],
  ] as const;
  const objects: RoomObject[] = [
    // Ways into Plaza's pages (lobby-access.ts).
    ...accessObjects(id),
    ...paperStackObjects(id),
    {
      id: "screen",
      kind: "meetingscreen",
      label: "Meeting screen",
      bind: "meeting-screen",
      x: cx - 80,
      y: 8,
      w: 160,
      h: 90,
      stand: { x: cx, y: 176 },
    },
    {
      // Beside the screen at the table's head, facing everyone: the presenter stands here.
      id: "podium",
      kind: "meetingpodium",
      label: "Presenter spot",
      bind: "meeting-podium",
      ...podium,
      stand: { x: podium.x + 18, y: 160 },
    },
    ...laptops.map(([x, y, at], i): RoomObject => ({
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
      // Portrait, on a stand beside the screen (v2.47).
      ...whiteboard,
      stand: { x: whiteboard.x + 42, y: 268 },
    },
    wallClock("clock", clock, 50, 172),
    lightSwitch(light, { x: light === 50 ? 60 : light, y: 172 }),
    ...(id === "meeting"
      ? [tallPlant(60, 640, 1), tallPlant(830, 200, -1, "plant-2")]
      : [side === 1 ? tallPlant(60, height - 64, 1) : tallPlant(width - 60, height - 64, -1)]),
    // A pad of sticky notes on the table that opens your stickies (lobby-stickies.ts).
    ...stickyPadObjects(id),
    ...officeKitObjects(id),
  ];
  return {
    id,
    name,
    emoji,
    blurb,
    capacity: id === "meeting" ? 24 : 14,
    // Flange, 3: v2.47 turned the table towards the screen and cut the room down to fit it. 4: v2.48 moved the door.
    layout: id === "meeting" ? 4 : 1,
    size: { width, height },
    walk,
    spawn: { x: cx - 80, y: walk.maxY - 78, w: 160, h: 36 },
    // Through the glass, from the office (Valve) or the lounge (the other two) before it.
    doors: [topDoor(id === "meeting-valve" ? "office" : "lounge", MEETING_PLANS[id].door, walk.minY)],
    // Facing each other across the table, the screen at its head. The ids stay from when they sat north and south.
    seats: [
      ...chairs.map((y, i): Seat => ({ id: `north-${i + 1}`, x: left, y, kind: "chair", facing: "right" })),
      ...chairs.map((y, i): Seat => ({ id: `south-${i + 1}`, x: right, y, kind: "chair", facing: "left" })),
    ],
    areas: [],
    objects,
    pomodoro: false,
  };
}

export const MEETING_ROOMS: readonly LobbyRoomDef[] = [
  meetingRoom(
    "meeting",
    "Meeting: Flange",
    "🤝",
    "The large meeting room: glass walls, a long table for ten and the big screen for sharing.",
  ),
  meetingRoom("meeting-valve", "Meeting: Valve", "🤝", "A meeting room for six, with its own screen to share on."),
  meetingRoom(
    "meeting-pipe",
    "Meeting: Pipe",
    "🤝",
    "A meeting room for six beside Flange, with its own screen to share on.",
  ),
];
