import { MEETING_CHAIRS, MEETING_TABLE, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { acSlots, ceilingServices } from "./room-art-ground";
import { openLaptop } from "./prop-desk";
import { conferenceTable, glassOf, sideboard, tablePlace, waterJug } from "./prop-furniture";
import {
  benchpress,
  bike,
  crosstrainer,
  dumbbellRack,
  kettlebells,
  lockerRow,
  rower,
  squat,
  towelShelf,
} from "./prop-gym";
import { lectern } from "./prop-store";
import { gymPoster, wallScreen } from "./prop-walls";
import { celShade } from "./cel";
import { CHROME, glint } from "./prop-kit";
import { bigPlant, plant, rug, type Paint } from "./room-art-kit";

/**
 * The still art of the v2.35 rooms upstairs: the gym (Level 3) and the glass meeting room
 * (Level 1), and the art of their machines and meeting objects (looked up by `bind` through
 * room-art-props.ts, like every playful object). The moving parts (belts, flywheels, a bag on its
 * chain) are drawn live in gym-props.ts.
 */

// ---------------------------------------------------------------------------------------------
// Meeting room objects
// ---------------------------------------------------------------------------------------------

function meetingScreen(p: Paint, { x, y, w, h }: RoomObject) {
  // The object is the glass itself: the bezel stands 4 outside it.
  wallScreen(p, { x: x - 4, y: y - 4, w: w + 8, h: h + 8 }, 4);
}

function meetingPodium(p: Paint, { x, y, w, h }: RoomObject) {
  // A slim lectern at the head of the table; whoever presents stands on the mat before it.
  p.box(x - 6, y + h - 13, w + 12, 16, "rgba(36,22,60,0.2)", 3);
  p.box(x - 6, y + h - 14, w + 12, 15, "#3d4c5e", 3);
  p.stroke("rgba(255,255,255,0.16)", 0.9, (c) => c.roundRect(x - 3.4, y + h - 11.4, w + 6.8, 9.8, 2));
  lectern(p, x + w - 12, y - 2, 28, 46);
}

function shareScreen(p: Paint, { x, y, w, h }: RoomObject) {
  // A laptop open on the table.
  openLaptop(p, x, y, w, h, "chart");
}

/** How far the training TV's glass sits inside its object box (training-tv.tsx draws into it). */
export const TRAINING_TV_BEZEL = 7;

function trainingDisplay(p: Paint, { x, y, w, h }: RoomObject) {
  // The training room's big wall TV, a soft blue light on the wall behind it.
  p.glow(x + w / 2, y + h / 2, w * 0.62, "#9cc4ff", 0.22, 0.55);
  wallScreen(p, { x, y, w, h }, TRAINING_TV_BEZEL);
}

/** The lectern on the stage. */
function trainingLectern(p: Paint, { x, y, w, h }: RoomObject) {
  lectern(p, x, y, w, h);
}

/** Art for the v2.35 objects, by bind (room-art-props.ts spreads this into its table). */
export const UPSTAIRS_THINGS: Record<string, (p: Paint, object: RoomObject) => void> = {
  bike,
  crosstrainer,
  rower,
  benchpress,
  squat,
  kettlebell: kettlebells,
  "meeting-screen": meetingScreen,
  "meeting-podium": meetingPodium,
  "meeting-share": shareScreen,
  "training-display": trainingDisplay,
  "training-lectern": trainingLectern,
};

// ---------------------------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------------------------

/** The gym's two posters (x, y, colour) either side of the mirror wall. */
const GYM_POSTERS = [
  [260, 20, "#d9512f", "stretch", "WARM UP FIRST"],
  [1204, 24, "#2f6fb5", "lift", "LIFT WITH CARE"],
] as const;
/** The mirror wall, between the first-aid kit and the notice board. */
const MIRRORS = { x: 384, y: 14, w: 510, h: 72 };
const posterBox = ([x, y]: (typeof GYM_POSTERS)[number]) => ({ x, y, w: 44, h: 58 });

export function paintGym(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  // The mirror wall: five tall panes side by side in a thin steel channel; posters either side.
  p.shadow(MIRRORS.x, MIRRORS.y, MIRRORS.w, MIRRORS.h, 2);
  p.box(MIRRORS.x, MIRRORS.y, MIRRORS.w, MIRRORS.h, celShade(CHROME, 0.3), 1.4);
  const pane = MIRRORS.w / 5;
  for (let i = 0; i < 5; i++) {
    const x = MIRRORS.x + i * pane + (i ? 0.7 : 1.6);
    const w = pane - (i % 4 ? 1.4 : 2.3);
    // What it gives back: the pale wall opposite over the grey floor.
    p.rect(x, MIRRORS.y + 1.6, w, MIRRORS.h - 3.2, "#c6dbdc");
    p.rect(x, MIRRORS.y + MIRRORS.h - 21, w, 19.4, "#a7b6bb");
    glint(p, x, MIRRORS.y + 1.6, w, MIRRORS.h - 3.2, 0.24);
  }
  ceilingServices(p, width, acSlots(room, [100, 1120], [MIRRORS, ...GYM_POSTERS.map(posterBox)]));
  for (const poster of GYM_POSTERS) gymPoster(p, posterBox(poster), poster[2], poster[3], poster[4]);
  // Floor markings on the rubber: the weights area's border and the cardio row's.
  p.stroke("rgba(244,241,234,0.45)", 2.5, (c) => c.roundRect(80, 250, 900, 206, 6));
  p.stroke("rgba(244,241,234,0.45)", 2.5, (c) => c.roundRect(370, 120, 520, 120, 6));
  // The stretch area: a soft mat under the two yoga mats.
  rug(p, 110, 530, 380, 180, ["#3f4a73", "#4b5786", "#56639a", "#c9d6f2"], 12);
  // The turf: a strip of green for the kettlebells and floor work, with distance lines.
  p.box(536, 530, 300, 180, { v: ["#4c9a5b", "#438c52"] }, 6, 1);
  p.stroke("rgba(244,241,234,0.55)", 2.5, (c) => {
    c.roundRect(543, 537, 286, 166, 4);
    for (let x = 600; x < 820; x += 57) {
      c.moveTo(x, 686);
      c.lineTo(x, 703);
    }
  });
  // The dumbbell rack behind the bench press.
  dumbbellRack(p, 270, 262, 160, 30);
  // Lockers with a bench in front and a towel shelf beside them.
  lockerRow(p, 986, 540, 258, 121);
  towelShelf(p, 912, 588, 66, 71);
  // Light pools and plants.
  for (const x of [300, 640, 1000]) for (const y of [300, 620]) p.glow(x, y, 140, "#eef4ff", 0.18, 0.6);
  bigPlant(p, 60, 760);
  plant(p, 1220, 300);
  plant(p, 1220, 780);
  plant(p, 940, 760);
}

export function paintMeeting(p: Paint, room: LobbyRoomDef) {
  const { width, height } = room.size;
  ceilingServices(p, width, acSlots(room, [160, 760]));
  // A deep blue rug under the table.
  rug(p, 280, 196, 336, 376, ["#43505f", "#4e5c6d", "#586778", "#d8dde1"], 12);
  // The long table: oak top, a darker edge, a cable tray with the speakerphone puck in the middle.
  const { x: tx, y: ty, w: tw, h: th } = MEETING_TABLE;
  const cx = tx + tw / 2;
  conferenceTable(p, tx, ty, tw, th);
  // A notepad and a water glass at each place, on both sides.
  for (const y of MEETING_CHAIRS)
    for (const side of [-1, 1] as const) {
      const px = cx + side * (tw / 2 - 18);
      tablePlace(p, px, y, side);
      glassOf(p, px - side * 17, y - 3);
    }
  // The credenza with a water jug and glasses by the right wall.
  sideboard(p, 728, 552, 130, 60);
  waterJug(p, 752, 564);
  for (const x of [778, 792, 806]) glassOf(p, x, 565);
  p.glow(cx, 380, 260, "#fff1d6", 0.22, 0.45);
  bigPlant(p, 60, 640);
  bigPlant(p, 830, 200);
  plant(p, 60, 180);
  void height;
}
