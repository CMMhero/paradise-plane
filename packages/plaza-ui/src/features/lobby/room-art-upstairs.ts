import { MEETING_CHAIRS, type LobbyRoomDef, type RoomObject, type Seat } from "@plaza/contracts";
import { acSlots, ceilingServices } from "./room-art-ground";
import { benchAt, bikeAt, crossAt, rowerAt, squatAt } from "./gym-geometry";
import { bigPlant, hash, plant, rug, shade, sheen, type Paint } from "./room-art-kit";

/**
 * The still art of the v2.35 rooms upstairs: the gym (Level 3) and the glass meeting room
 * (Level 1), and the art of their machines and meeting objects (looked up by `bind` through
 * room-art-props.ts, like every playful object). The moving parts (belts, flywheels, a bag on its
 * chain) are drawn live in gym-props.ts.
 */

const STEEL = "#b5bcc1";
const STEEL_DARK = "#5f6870";
const INK = "#22262c";
const RUBBER = "#2b2e33";

/** A frame tube from (x0, y0) to (x1, y1). */
const tube = (p: Paint, x0: number, y0: number, x1: number, y1: number, width = 4, colour = STEEL_DARK) =>
  p.stroke(colour, width, (c) => {
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
  });

// ---------------------------------------------------------------------------------------------
// Gym machines (prop art by bind)
// ---------------------------------------------------------------------------------------------

function bike(p: Paint, o: RoomObject) {
  // Side on, facing right: the wheel, cranks and pedals turn live (gym-props.ts).
  const { cx, cy, gy, wx, wy } = bikeAt(o);
  p.contact(cx + 9, gy, 30, 5, 0.34);
  p.box(cx - 15, gy - 4, 13, 4, INK, 2);
  p.box(wx - 2, gy - 4, 14, 4, INK, 2);
  tube(p, cx - 9, gy - 4, cx - 1, cy, 3.6);
  tube(p, cx, cy, wx, wy, 3.4);
  // The seat post and saddle, the stem, the bars and their little screen.
  tube(p, cx, cy, cx - 6, cy - 9, 3.6, STEEL);
  p.box(cx - 13, cy - 11.5, 13, 4, { v: ["#3a3f46", "#1b1f27"] }, 2);
  tube(p, wx, wy, cx + 12, cy - 19, 3.6, "#c8432f");
  tube(p, cx + 12, cy - 19, cx + 15, cy - 21, 3, STEEL);
  p.box(cx + 14, cy - 29, 9, 6, "#1b1f27", 1.5);
  p.box(cx + 15, cy - 28, 7, 4, "#7ee0ff", 1);
  p.ellipse(wx, wy, 10.5, 10.5, { v: ["#4a5058", INK] });
  p.ellipse(wx, wy, 7.6, 7.6, "#e5533d");
}

function crosstrainer(p: Paint, o: RoomObject) {
  // Side on, facing right; the wheel, the foot rails and the two arms move live.
  const { cx, gy, wx, wy } = crossAt(o);
  p.contact(cx + 14, gy, 38, 5, 0.34);
  p.box(cx - 16, gy - 4, 62, 4, INK, 2);
  tube(p, wx - 2, gy - 4, wx - 5, wy - 32, 4);
  p.box(wx - 12, wy - 40, 13, 9, "#1b1f27", 2);
  p.box(wx - 10.5, wy - 38.5, 10, 5.5, "#7ee0ff", 1);
  p.ellipse(wx, wy, 12, 12, { v: ["#4a5058", INK] });
  p.ellipse(wx, wy, 8.5, 8.5, "#4f9fd6");
}

function rower(p: Paint, o: RoomObject) {
  const { foot, rail, gy, wx, wy } = rowerAt(o);
  p.contact(o.x + o.w / 2, gy, o.w * 0.5, 5, 0.32);
  // The rail on its legs; the seat slides on it live. The fan's cage stands at the front.
  p.box(o.x + 12, gy - 9, 4, 9, INK, 1.5);
  p.box(o.x + 4, rail + 4, foot - o.x, 5, { v: [STEEL, STEEL_DARK] }, 2.5);
  p.box(foot - 2, gy - 4, 34, 4, INK, 2);
  p.box(foot + 4, rail - 2, 14, 11, { v: ["#3a3f46", INK] }, 3);
  p.ellipse(wx, wy, 14, 14, { v: ["#4a5058", INK] });
  p.ellipse(wx, wy, 10, 10, "#2f6fb5");
  p.box(wx - 6, wy - 23, 11, 7, "#1b1f27", 1.5);
  p.box(wx - 5, wy - 22, 9, 4.5, "#7ee0ff", 1);
}

function benchpress(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const { cx, rack } = benchAt(o);
  p.contact(cx, y + h - 6, w * 0.5, 7, 0.32);
  // Uprights with hooks (the bar rests on them or is in someone's hands, live), the padded bench between.
  for (const ux of [x + 16, x + w - 21]) {
    p.box(ux, rack - 14, 5, h - 14, { h: [STEEL, STEEL_DARK] }, 2, 2);
    p.box(ux - 1.5, rack + 1.5, 8, 3, INK, 1.5);
  }
  p.box(cx - 12, y + h - 12, 5, 10, INK, 2);
  p.box(cx + 7, y + h - 12, 5, 10, INK, 2);
  p.box(cx - 15, y + 6, 30, h - 14, { v: ["#c8432f", "#9a2f20"] }, 7, 3);
  p.box(cx - 12, y + 8, 24, h - 20, { v: ["#d65a45", "#b23a29"] }, 5);
}

function squat(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  const { rack } = squatAt(o);
  p.contact(x + w / 2, y + h - 2, w * 0.6, 7, 0.32);
  p.box(x - 4, y + h - 9, w + 8, 9, RUBBER, 2);
  p.box(x + 4, y, w - 8, 5, { v: ["#55555e", "#2f2f35"] }, 2, 2);
  for (const ux of [x + 4, x + w - 10]) {
    p.box(ux, y, 6, h - 6, { h: ["#2f2f35", "#55555e"] }, 2, 3);
    for (let hy = y + 10; hy < y + h - 14; hy += 9) p.rect(ux + 2, hy, 2, 2, "#9aa3ab");
    p.box(ux - 2, rack + 1.5, 10, 3, "#c8432f", 1.5);
  }
}

function kettlebell(p: Paint, { x, y, w, h }: RoomObject) {
  p.box(x, y + h - 8, w, 8, RUBBER, 2);
  // The yellow one is live: on the rack or in someone's hands.
  for (const [i, colour] of ["#e9b824", "#2f9e6e", "#c8432f"].entries()) {
    if (i === 0) continue;
    const kx = x + 10 + i * 20;
    const r = 6 + i;
    p.contact(kx, y + h - 6, r + 2, 3, 0.3);
    p.ellipse(kx, y + h - 6 - r, r, r, { v: [shade(colour, 0.15), colour, shade(colour, -0.2)] });
    p.stroke(shade(colour, -0.25), 2.2, (c) => c.arc(kx, y + h - 6 - r * 2, r * 0.6, Math.PI, Math.PI * 2));
  }
}

// ---------------------------------------------------------------------------------------------
// Meeting room objects
// ---------------------------------------------------------------------------------------------

function meetingScreen(p: Paint, { x, y, w, h }: RoomObject) {
  p.shadow(x, y, w, h, 3);
  p.box(x - 4, y - 4, w + 8, h + 8, { v: ["#2b2f36", "#14171c"] }, 6);
  p.box(x, y, w, h, { v: ["#1d3b55", "#102434"] }, 3);
  sheen(p, x, y, w, h, 0.12);
  p.box(x + w / 2 - 12, y + h + 2, 24, 4, "#14171c", 2);
  p.ellipse(x + w - 8, y + h, 1.6, 1.6, "#5ad18f");
}

function meetingPodium(p: Paint, { x, y, w, h }: RoomObject) {
  // A presenter's mat at the head of the table with a slim lectern and a clicker on it.
  p.box(x - 6, y + h - 14, w + 12, 16, { v: ["#3a4a5c", "#2b3846"] }, 6);
  p.box(x + w - 6, y + 6, 18, 36, { v: ["#c99a68", "#8a5a2b"] }, 3, 3);
  p.box(x + w - 8, y + 2, 22, 7, "#d9b98c", 2);
  p.box(x + w - 2, y + 3, 6, 3, "#2b2b2b", 1);
}

function shareScreen(p: Paint, { x, y, w, h }: RoomObject) {
  // A laptop open on the table.
  p.box(x, y + h * 0.45, w, h * 0.55, { v: ["#d8dde1", "#9aa3ab"] }, 2, 1);
  p.box(x + 2, y, w - 4, h * 0.5, "#1b1f27", 2);
  p.box(x + 4, y + 2, w - 8, h * 0.5 - 4, { v: ["#3c64b1", "#2a4a86"] }, 1);
  sheen(p, x + 4, y + 2, w - 8, h * 0.5 - 4, 0.18);
}

/** How far the training TV's glass sits inside its object box (training-tv.tsx draws into it). */
export const TRAINING_TV_BEZEL = 7;

function trainingDisplay(p: Paint, { x, y, w, h }: RoomObject) {
  // The training room's big wall TV: a soft blue glow on the wall behind it, a rounded black
  // bezel with a lighter rim, a dark glass and a small brand bar and power light under it.
  p.glow(x + w / 2, y + h / 2, w * 0.62, "#9cc4ff", 0.22, 0.55);
  p.shadow(x, y, w, h, 4);
  p.box(x, y, w, h, { v: ["#30343c", "#15181d"] }, 9);
  p.box(x + 2, y + 2, w - 4, h - 4, { v: ["#1f2329", "#0d0f13"] }, 7);
  const b = TRAINING_TV_BEZEL;
  p.box(x + b, y + b, w - b * 2, h - b * 2, { v: ["#152435", "#0a121b"] }, 3);
  sheen(p, x + b, y + b, w - b * 2, h - b * 2, 0.08);
  p.rect(x + 9, y + 1.2, w - 18, 1, "rgba(255,255,255,0.22)");
  p.box(x + w / 2 - 9, y + h - 4.6, 18, 2, "#3a3f47", 1);
  p.ellipse(x + w - 12, y + h - 3.6, 1.2, 1.2, "#5ad18f");
}

function trainingLectern(p: Paint, { x, y, w, h }: RoomObject) {
  // A wooden lectern facing the seats, a slanted top with a laptop and a gooseneck microphone.
  p.contact(x + w / 2, y + h - 1, w * 0.62, 4, 0.32);
  p.box(x + 2, y + 18, w - 4, h - 18, { v: ["#c99a68", "#8a5a2b"] }, [2, 2, 3, 3], 3);
  p.rect(x + 6, y + 26, w - 12, 1.2, "rgba(255,255,255,0.25)");
  p.box(x, y + 10, w, 10, { v: ["#e0bf90", "#b88a58"] }, 3);
  p.box(x + 6, y + 6, w - 12, 7, "#1b1f27", 1.5);
  p.box(x + 7, y + 7, w - 14, 4.5, { v: ["#3c64b1", "#2a4a86"] }, 1);
  p.stroke("#2b2b2b", 1.4, (c) => {
    c.moveTo(x + w - 6, y + 12);
    c.quadraticCurveTo(x + w - 2, y + 2, x + w - 9, y);
  });
  p.ellipse(x + w - 9.5, y, 1.8, 1.4, "#2b2b2b");
}

/** Art for the v2.35 objects, by bind (room-art-props.ts spreads this into its table). */
export const UPSTAIRS_THINGS: Record<string, (p: Paint, object: RoomObject) => void> = {
  bike,
  crosstrainer,
  rower,
  benchpress,
  squat,
  kettlebell,
  "meeting-screen": meetingScreen,
  "meeting-podium": meetingPodium,
  "meeting-share": shareScreen,
  "training-display": trainingDisplay,
  "training-lectern": trainingLectern,
};

/** A padded office chair at a meeting table (the meeting room's `chair` seats). */
export function meetingChair(p: Paint, seat: Seat) {
  const { x, y } = seat;
  const back = seat.facing === "down" ? y - 20 : y + 10;
  p.contact(x, y + 16, 16, 5, 0.3);
  p.box(x - 14, back, 28, 12, { v: ["#4a4f58", "#2f333a"] }, 5, 2);
  p.box(x - 13, y - 8, 26, 18, { v: ["#5a606a", "#3e434b"] }, 6, 2);
  p.rect(x - 1, y + 10, 2, 6, STEEL_DARK);
  p.box(x - 10, y + 15, 20, 3, INK, 1.5);
}

// ---------------------------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------------------------

/** Motivational wall art: a bold card with a stripe and a little figure. */
function poster(p: Paint, x: number, y: number, colour: string) {
  p.box(x, y, 44, 58, "#2b2b2b", 3, 2);
  p.box(x + 3, y + 3, 38, 52, { v: [shade(colour, 0.1), colour] }, 2);
  p.box(x + 7, y + 40, 30, 4, "#f4f1ea", 2);
  p.box(x + 7, y + 47, 20, 3, "rgba(255,255,255,0.7)", 1.5);
  p.ellipse(x + 22, y + 14, 5, 5, "#f4f1ea");
  p.stroke("#f4f1ea", 3, (c) => {
    c.moveTo(x + 22, y + 19);
    c.lineTo(x + 22, y + 30);
    c.moveTo(x + 12, y + 22);
    c.lineTo(x + 32, y + 22);
    c.moveTo(x + 22, y + 30);
    c.lineTo(x + 14, y + 37);
    c.moveTo(x + 22, y + 30);
    c.lineTo(x + 30, y + 37);
  });
}

/** The gym's two posters (x, y, colour) either side of the mirror wall. */
const GYM_POSTERS = [
  [260, 20, "#e5533d"],
  [1204, 24, "#2f6fb5"],
] as const;
const posterBox = ([x, y]: readonly [number, number, string]) => ({ x, y, w: 44, h: 58 });

export function paintGym(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  // The mirror wall (x 340 to 880) is left bare for the mirrors; posters either side.
  ceilingServices(
    p,
    width,
    acSlots(room, [100, 1120], [{ x: 340, y: 0, w: 540, h: 98 }, ...GYM_POSTERS.map(posterBox)]),
  );
  for (const [x, y, colour] of GYM_POSTERS) poster(p, x, y, colour);
  // Floor markings on the rubber: a sprint lane and the weights area's border.
  for (let x = 120; x < 900; x += 40) p.rect(x, 474, 22, 4, "#e9b824");
  p.stroke("rgba(244,241,234,0.45)", 2.5, (c) => c.roundRect(80, 262, 900, 194, 6));
  p.stroke("rgba(244,241,234,0.45)", 2.5, (c) => c.roundRect(370, 120, 520, 120, 6));
  // The stretch area: a soft mat and two more rolled-out mats, foam rollers.
  rug(p, 110, 530, 380, 180, ["#3f4a73", "#4b5786", "#56639a", "#c9d6f2"], 12);
  for (const [x, colour] of [
    [320, "#e879a8"],
    [400, "#2f9e6e"],
  ] as const) {
    p.box(x, 560, 50, 90, colour, 5, 1);
    p.box(x + 3, 563, 44, 84, shade(colour, 0.08), 4);
  }
  for (const y of [670, 690]) p.box(330, y, 70, 14, { v: ["#5fa8a0", "#3d7a74"] }, 7, 2);
  // The dumbbell rack behind the bench press.
  p.contact(350, 296, 80, 6, 0.3);
  p.box(270, 262, 160, 30, { v: ["#3a3f46", "#22262c"] }, 4, 3);
  // The first two pairs are live: on the rack or in someone's hands (gym-props.ts).
  for (let i = 2; i < 8; i++) {
    const dx = 280 + i * 18;
    const r = 4 + (i % 4);
    p.ellipse(dx, 270 - r * 0.2, 3, r, "#1e1f22");
    p.ellipse(dx + 10, 270 - r * 0.2, 3, r, "#1e1f22");
    p.rect(dx, 269, 10, 2, STEEL);
  }
  // Lockers with a bench in front and a towel shelf beside them.
  p.contact(1090, 662, 140, 10, 0.3);
  for (let i = 0; i < 6; i++) {
    const lx = 962 + i * 43;
    p.box(lx, 540, 41, 120, { v: [i % 2 ? "#4f8fd5" : "#3f7ec4", "#2f62a0"] }, 3, 3);
    for (let s = 0; s < 3; s++) p.rect(lx + 8, 552 + s * 5, 24, 2, "rgba(0,0,0,0.25)");
    p.box(lx + 32, 596, 4, 12, "#d8dde1", 1.5);
    p.box(lx + 14, 630, 12, 6, "#f4f1ea", 1);
  }
  p.box(880, 588, 66, 70, { v: ["#c99a68", "#94643c"] }, 3, 3);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 3; i++)
      p.box(886 + i * 20, 594 + row * 21, 16, 15, ["#f4f1ea", "#9fd3e8", "#f2d06b"][(i + row) % 3]!, 4);
  // Light pools and plants.
  for (const x of [300, 640, 1000]) for (const y of [300, 620]) p.glow(x, y, 140, "#eef4ff", 0.18, 0.6);
  bigPlant(p, 60, 760);
  plant(p, 1220, 300);
  plant(p, 1220, 780);
  plant(p, 860, 760);
}

export function paintMeeting(p: Paint, room: LobbyRoomDef) {
  const { width, height } = room.size;
  const wallBottom = room.walk.minY - 26;
  ceilingServices(p, width, acSlots(room, [353, 820]));
  // Glass walls: clear panes with a frosted band and steel mullions, the office blurred beyond.
  p.rect(0, 8, width, wallBottom - 38, { v: ["rgba(220,236,244,0.55)", "rgba(190,214,226,0.5)"] });
  for (let x = 0; x < width; x += 140) p.rect(x, 8, 3, wallBottom - 38, "#9aa3ab");
  p.rect(0, 44, width, 12, "rgba(255,255,255,0.55)");
  for (let i = 0; i < 10; i++) p.box(40 + hash(i, 2) * (width - 80), 62, 26, 8, "rgba(60,80,100,0.12)", 3);
  // Speckled carpet under the table.
  rug(p, 200, 250, 720, 280, ["#6d7178", "#787d84", "#82878e", "#d8dde1"], 12);
  // The long table: oak top, a darker edge, a cable tray with the speakerphone puck in the middle.
  p.contact(560, 438, 320, 16, 0.32);
  p.box(270, 330, 580, 100, { v: ["#d4a774", "#b9874f", "#93683f"] }, 14, 6);
  p.box(276, 334, 568, 6, "rgba(255,255,255,0.18)", 3);
  p.box(276, 420, 568, 8, "rgba(60,30,10,0.25)", [0, 0, 12, 12]);
  p.box(480, 372, 160, 14, { v: ["#3a3f46", "#22262c"] }, 6);
  p.ellipse(560, 379, 18, 9, { v: ["#4a4f58", "#22262c"] });
  for (let i = 0; i < 3; i++) p.ellipse(554 + i * 6, 379, 1.4, 1.4, "#5ad18f");
  // Water glasses and notepads along the table.
  for (const x of MEETING_CHAIRS) {
    p.ellipse(x + 18, 346, 4, 4, "rgba(200,230,245,0.85)");
    p.box(x - 10, 400, 18, 14, "#f4f1ea", 1.5);
  }
  // The ceiling projector over the table (seen from below) and its beam towards the screen.
  p.box(546, 240, 28, 16, { v: ["#e6e9ec", "#b5bcc1"] }, 4, 2);
  p.ellipse(560, 240, 4, 3, "#1b1f27");
  p.rect(559, 120, 2, 120, "rgba(90,100,110,0.5)");
  // The credenza with a water jug and glasses by the right wall.
  p.contact(990, 612, 70, 8, 0.3);
  p.box(930, 560, 130, 48, { v: ["#8a5a35", "#6a4024"] }, 4, 4);
  p.box(930, 556, 130, 8, "#b07b4f", 2);
  p.box(946, 534, 18, 24, { h: ["#cfe3f2", "#9fc0d6"] }, 4);
  for (const x of [976, 992, 1008]) p.ellipse(x, 552, 4, 4, "rgba(200,230,245,0.85)");
  p.glow(560, 380, 260, "#fff1d6", 0.22, 0.45);
  bigPlant(p, 60, 640);
  bigPlant(p, 1060, 200);
  plant(p, 60, 180);
  void height;
}
