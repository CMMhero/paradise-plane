import { MARK_RED, paintParadiseMark } from "./paradise-mark.ts";
import { GARAGE_BLOCKS, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { bigPlant, crate, hash, plant, rgba, rug, shade, sheen, type Paint, type Palette } from "./room-art-kit";
import {
  blueBay,
  floatingStair,
  hazard,
  motorbikeRow,
  navyCarpet,
  parkedCars,
  roadArrow,
  securityDesk,
  slidingGate,
  snakePlanter,
} from "./room-art-site";
import { slotNear, spansIn, wallBoxes, type WallBox } from "./wall-slots";

/**
 * The ground floor's still art since v2.35: the reception lobby (room id `hallway`) and the garage
 * yard, plus the art of the lobby's reception desk and building directory (prop objects, so their
 * footprint and the art stay one table). The receptionist and the vehicles move, so they are drawn
 * live (reception-draw.ts, vehicles-draw.ts).
 *
 * Art direction from the office photos: a light-wood counter with a mint front, white perforated
 * columns with warm light behind them, speckled grey carpet by the desk, cream stone tiles, frameless
 * glass doors with ring pulls, white cassette air conditioners and red sprinkler pipes up top.
 */

const WARM = "#ffcf7a";
const MINT = "#9fd8c4";
const OAK = "#d9b98c";
const STEEL = "#b5bcc1";
const STEEL_DARK = "#5f6870";

/** The red sprinkler main along the top of a wall, with hangers, and white cassette AC units. */
export function ceilingServices(p: Paint, width: number, acAt: readonly number[]) {
  if (!p.rich) return;
  p.box(0, 3, width, 5, { v: ["#e0584a", "#b8342a", "#8e2418"] }, 2.5);
  for (let x = 60; x < width; x += 160) {
    p.rect(x - 1, 0, 2, 4, "#5f6870");
    p.ellipse(x, 10, 2.2, 2.6, "#c8423a");
  }
  for (const x of acAt) {
    p.box(x - 26, 10, 52, 22, { v: ["#ffffff", "#e6e9ec"] }, 3, 2);
    for (let i = 0; i < 4; i++) p.rect(x - 20, 14 + i * 4, 40, 1.4, "rgba(80,90,100,0.28)");
    p.ellipse(x + 18, 27, 1.4, 1.4, "#5ad18f");
  }
}

/** An AC cassette is 52 wide and hangs from y 10 to 32; it keeps this band clear of other wall things. */
const AC_W = 52;
const AC_BAND = [4, 38] as const;

/**
 * Where the room's AC cassettes go: each as near its preferred centre as the wall allows, clear of
 * the room's objects and top doors and of `decor` (the painter's own wall pieces), and of each
 * other. One that finds no room is left off.
 */
export function acSlots(room: LobbyRoomDef, prefer: readonly number[], decor: readonly WallBox[] = []): number[] {
  const taken = spansIn([...wallBoxes(room), ...decor], AC_BAND[0], AC_BAND[1]);
  const out: number[] = [];
  for (const centre of prefer) {
    const x = slotNear(
      centre,
      AC_W,
      [14, room.size.width - 14],
      [...taken, ...out.map((c) => [c - AC_W / 2, c + AC_W / 2] as const)],
    );
    if (x !== null) out.push(x + AC_W / 2);
  }
  return out;
}

/** A white panel full of organic holes with warm light behind it (the office's column partitions). */
function perforated(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, { h: ["#f6f4ef", "#ffffff", "#e9e5dc"] }, 4, 3);
  if (!p.rich) return;
  for (let j = 0; j < Math.floor(h / 9); j++)
    for (let i = 0; i < Math.floor(w / 9); i++) {
      const r = 1.4 + hash(i + x, j) * 2.2;
      p.ellipse(x + 5 + i * 9 + (j % 2) * 3, y + 6 + j * 9, r, r * (0.8 + hash(j, i) * 0.4), "#ffcf86");
    }
  p.glow(x + w / 2, y + h / 2, Math.max(w, h) * 0.7, WARM, 0.35, 1.4);
}

/** Speckled grey carpet (the reception corner), its edge set into the stone floor. */
function speckled(p: Paint, x: number, y: number, w: number, h: number) {
  p.box(x, y, w, h, { v: ["#9a9ea3", "#8b8f95"] }, 6);
  if (!p.rich) return;
  for (let i = 0; i < Math.floor((w * h) / 90); i++)
    p.rect(x + hash(i, 3) * w, y + hash(i, 4) * h, 1.6, 1.6, hash(i, 5) > 0.5 ? "#c4c7cb" : "#6d7176");
  p.grain(x, y, w, h, 0.2);
}

/** A frameless glass door leaf with a big ring pull and a PUSH sticker, `w` wide, `h` tall from `y`. */
function glassLeaf(p: Paint, x: number, y: number, w: number, h: number, ringLeft: boolean) {
  p.box(x, y, w, h, { v: ["rgba(200,230,240,0.55)", "rgba(150,195,210,0.45)"] }, 2);
  p.rect(x, y, w, 1.5, "rgba(255,255,255,0.6)");
  sheen(p, x, y, w, h, 0.22);
  if (!p.rich) return;
  const rx = ringLeft ? x + 10 : x + w - 10;
  p.stroke("#d8dde1", 2.6, (c) => c.arc(rx, y + h * 0.5, 7, 0, Math.PI * 2));
  p.stroke("rgba(80,90,100,0.6)", 1, (c) => c.arc(rx, y + h * 0.5 + 0.8, 7, 0.2, Math.PI - 0.2));
  p.box(rx - 6, y + h * 0.5 - 18, 12, 6, "#3a4a5c", 1.5);
  p.rect(rx - 4, y + h * 0.5 - 16, 8, 1.2, "#f4f1ea");
}

// ---------------------------------------------------------------------------------------------
// The reception lobby
// ---------------------------------------------------------------------------------------------

/** The lobby's floor rows on the directory (top floor first), as colour chips. */
const FLOOR_CHIPS = ["#8b7fe0", "#e07a2f", "#3c64b1", "#2f9e6e"];

export function paintLobby(p: Paint, room: LobbyRoomDef) {
  const { width, height } = room.size;
  // The logo wall and its two light columns (below) take the middle of the wall.
  ceilingServices(p, width, acSlots(room, [145, 1350, 1740], [{ x: 456, y: 6, w: 408, h: 92 }]));
  // The reception corner's carpet, the runner from the entrance to the lift and the waiting rug.
  speckled(p, 440, 110, 440, 300);
  rug(p, 900, 150, 120, 556, ["#a89c88", "#bdb29e", "#c9bfac", "#f4ecdb"], 8);
  rug(p, 1160, 320, 330, 260, ["#3f7d6e", "#4f9282", "#5fa392", "#e8f0d8"], 14);
  // Navy speckled carpet under the shoe rack, as at the office door.
  navyCarpet(p, 1376, 650, 234, 96);
  // The dark entrance mat inside the glass doors.
  p.box(700, height - 70, 520, 44, { v: ["#33373d", "#25282d"] }, 4);
  if (p.rich) for (let x = 708; x < 1212; x += 8) p.rect(x, height - 66, 2, 36, "rgba(255,255,255,0.05)");

  // The logo wall behind the desk: oak slats between two backlit perforated columns.
  p.box(500, 6, 320, 88, { h: ["#c9a676", OAK, "#c79f6c"] }, 3, 2);
  if (p.rich) for (let x = 506; x < 816; x += 10) p.rect(x, 8, 2, 84, "rgba(90,60,30,0.16)");
  p.box(596, 26, 128, 44, "rgba(255,255,255,0.12)", 6);
  // The emblem: the Paradise Perkasa mark on a white plate; the name is drawn live.
  p.box(647, 23, 26, 26, "#fffaf5", 5, 1);
  paintParadiseMark(p, 660, 36, 17, MARK_RED, "#fffaf5");
  perforated(p, 456, 6, 38, 92);
  perforated(p, 826, 6, 38, 92);

  // Stainless bins by the lift.
  for (const x of [870, 1050]) {
    p.contact(x, 168, 10, 4, 0.3);
    p.box(x - 8, 138, 16, 28, { h: ["#8d959c", "#e6eaee", "#9aa3ab"] }, 4);
    p.ellipse(x, 139, 8, 3, "#5f6870");
  }

  // Four round columns: a tall white drum with a base, light from one side.
  for (const [x, y] of [
    [250, 432],
    [250, 652],
    [1706, 432],
    [1706, 652],
  ] as const) {
    p.contact(x, y, 30, 10, 0.32);
    p.box(x - 22, y - 10, 44, 12, { v: ["#d9d4c7", "#b9b2a3"] }, 3);
    p.box(x - 17, y - 130, 34, 122, { h: ["#d8d3c8", "#fbfaf6", "#eeeae2", "#c9c3b6"] }, 6);
    p.box(x - 21, y - 136, 42, 10, { v: ["#ffffff", "#ddd7cc"] }, 3);
  }

  // The waiting area: a low coffee table with magazines, cups and a little plant.
  // v2.43: 30 to the right, between the top sofa and the side sofa on its left.
  p.contact(1310, 476, 100, 12, 0.3);
  p.box(1230, 420, 160, 50, { v: ["#4a3b30", "#3a2e25", "#2a2019"] }, 10, 4);
  p.box(1236, 423, 148, 4, "rgba(255,255,255,0.12)", 2);
  p.box(1244, 432, 30, 22, "#e5533d", 2);
  p.box(1250, 436, 30, 22, "#f4f1ea", 2);
  p.ellipse(1330, 444, 6, 5, "#f4f1ea");
  p.ellipse(1330, 443, 4, 3, "#6a3a1e");
  plant(p, 1366, 434);
  // Side tables by the armchair, with lamps.
  for (const y of [372, 516]) {
    p.box(1420, y - 10, 30, 26, { v: ["#5a4636", "#3e2f24"] }, 4, 3);
    p.glow(1435, y, 70, WARM, 0.35, 0.8);
  }

  // Pendant lamps over the desk and the waiting area: warm pools of light below them.
  for (const [x, y] of [
    [560, 330],
    [660, 350],
    [760, 330],
    [1250, 300],
    [1330, 300],
  ] as const) {
    p.glow(x, y, 90, WARM, 0.3, 0.55);
  }

  // Security gates: steel pedestals with glass flaps, a green light on each lane.
  for (const x of [840, 920, 1000, 1080]) {
    p.contact(x, 598, 14, 5, 0.32);
    p.box(x - 8, 548, 16, 50, { h: ["#8d959c", "#e3e7ea", "#9aa3ab"] }, 4, 3);
    p.box(x - 6, 552, 12, 6, "#1b1f27", 1.5);
    p.ellipse(x, 555, 2, 2, "#5ad18f");
    if (x < 1080) {
      p.box(x + 8, 560, 22, 24, "rgba(190,225,240,0.45)", [0, 6, 6, 0]);
      p.box(x + 50, 560, 22, 24, "rgba(190,225,240,0.45)", [6, 0, 0, 6]);
    }
  }

  // The glass frontage along the bottom: panels, a revolving door and two pairs of glass doors.
  p.rect(0, height - 26, width, 26, { v: ["#4c6a7e", "#2b3e4c"] });
  for (let x = 0; x < width; x += 120) {
    p.rect(x, height - 26, 120, 26, "rgba(190,225,240,0.25)");
    p.rect(x, height - 26, 3, 26, "#8d959c");
  }
  for (const x of [760, 1100]) {
    glassLeaf(p, x, height - 64, 30, 40, false);
    glassLeaf(p, x + 32, height - 64, 30, 40, true);
  }
  // The revolving door: a steel canopy ring, the glass drum and four wings.
  p.contact(960, height - 22, 70, 14, 0.3);
  p.ellipse(960, height - 26, 64, 28, "rgba(170,210,225,0.4)");
  p.stroke("#aab2b8", 3, (c) => c.ellipse(960, height - 26, 64, 28, 0, Math.PI, Math.PI * 2));
  p.stroke("rgba(255,255,255,0.7)", 2, (c) => {
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      c.moveTo(960, height - 26);
      c.lineTo(960 + Math.cos(a) * 60, height - 26 + Math.sin(a) * 26);
    }
  });
  p.box(954, height - 62, 12, 40, { h: ["#8d959c", "#e3e7ea"] }, 4);

  // Snake-plant troughs inside the glass front, as at the real entrance, and big plants in the corners.
  for (const x of [560, 1260]) snakePlanter(p, x, height - 96, 100);
  snakePlanter(p, 330, height - 70, 150);
  // The floating stair up to the first floor: black treads off the right-hand wall, a steel rail.
  floatingStair(p, 1770, 600, 96, 12);
  // The security desk beside the gates, its screens on the lobby cameras.
  securityDesk(p, 656, 500, 132);
  bigPlant(p, 70, 180);
  bigPlant(p, 1700, 220);
  bigPlant(p, 70, 700);
  bigPlant(p, 1850, 700);
  plant(p, 1550, 300);
  // A fire extinguisher by the warehouse door (its right side; the mirror is on its left).
  p.box(432, 52, 10, 26, "#c81e2c", 3);
  p.box(434, 46, 6, 6, "#2b2b2b", 2);
}

/** The curved reception counter: oak top, mint front, a monitor, a bell, flowers and a nameplate. */
export function paintReception(p: Paint, o: RoomObject) {
  const cx = o.x + o.w / 2;
  const front = o.y + o.h; // the counter's front edge at its middle
  const top = (c: Parameters<Parameters<Paint["shape"]>[2]>[0], outer: number, inner: number) => {
    c.moveTo(o.x, front - 70);
    c.quadraticCurveTo(cx, front + outer, o.x + o.w, front - 70);
    c.lineTo(o.x + o.w - 22, front - 92);
    c.quadraticCurveTo(cx, front + inner, o.x + 22, front - 92);
    c.closePath();
  };
  p.contact(cx, front + 4, o.w * 0.55, 16, 0.3);
  // The mint front panel hangs from the outer curve.
  p.shape({ x: o.x, y: front - 70, w: o.w, h: 76 }, { v: [MINT, shade(MINT, -0.1), shade(MINT, -0.2)] }, (c) => {
    c.moveTo(o.x, front - 70);
    c.quadraticCurveTo(cx, front - 4, o.x + o.w, front - 70);
    c.lineTo(o.x + o.w, front - 38);
    c.quadraticCurveTo(cx, front + 30, o.x, front - 38);
    c.closePath();
  });
  if (p.rich)
    p.stroke("rgba(255,255,255,0.35)", 1.2, (c) => {
      c.moveTo(o.x + 6, front - 62);
      c.quadraticCurveTo(cx, front + 2, o.x + o.w - 6, front - 62);
    });
  // The oak top.
  p.shape({ x: o.x, y: front - 92, w: o.w, h: 60 }, { v: ["#ecd3ac", OAK, "#bd9663"] }, (c) => top(c, -6, -30));
  // On the counter: a monitor seen from behind, a keyboard, the bell, flowers and a nameplate.
  p.box(cx - 60, front - 92, 34, 22, { v: ["#3a3f46", "#1b1f27"] }, 3, 2);
  p.box(cx - 46, front - 72, 6, 6, "#40464c", 1);
  p.ellipse(cx + 8, front - 52, 7, 4, { v: ["#f5d77a", "#c9a227"] });
  p.ellipse(cx + 8, front - 55, 2, 1.6, "#fff2b0");
  p.box(cx + 48, front - 80, 12, 14, { h: ["#cfe3f2", "#9fc0d6"] }, 3);
  for (const [dx, dy, colour] of [
    [-4, -86, "#e879a8"],
    [3, -90, "#f2d06b"],
    [8, -84, "#e5533d"],
  ] as const)
    p.ellipse(cx + 54 + dx, front + dy, 4, 4, colour);
  p.box(cx - 22, front - 48, 44, 10, { v: ["#3a3f46", "#22262c"] }, 2);
  p.box(cx - 18, front - 45, 36, 4, "#e9dcc4", 1);
  p.glow(cx, front - 40, 120, WARM, 0.22, 0.6);
}

/** The building directory by the lift: a dark panel with one coloured row per floor (text is live). */
export function paintDirectory(p: Paint, o: RoomObject) {
  p.box(o.x, o.y, o.w, o.h, { v: ["#3a4046", "#272b30"] }, 5, 2);
  p.box(o.x + 4, o.y + 4, o.w - 8, 10, "#c9a227", 2);
  const row = (o.h - 22) / FLOOR_CHIPS.length;
  FLOOR_CHIPS.forEach((colour, i) => p.box(o.x + 6, o.y + 18 + i * row, 9, row - 3, colour, 2));
  sheen(p, o.x, o.y, o.w, o.h, 0.1);
}

// ---------------------------------------------------------------------------------------------
// The garage yard
// ---------------------------------------------------------------------------------------------

/** Diagonal keep-clear hatching over a box. */
function hatch(p: Paint, x: number, y: number, w: number, h: number, colour: string) {
  p.stroke(colour, 1.6, (c) => c.rect(x, y, w, h));
  if (!p.rich) return;
  p.stroke(rgba(colour, 0.55), 4, (c) => {
    // Lines going up to the right, 22 apart, cut to the box.
    for (let d = 0; d < w + h; d += 22) {
      const x0 = x + Math.max(0, d - h);
      const y0 = y + Math.min(h, d);
      const x1 = x + Math.min(w, d);
      const y1 = y + Math.max(0, d - w);
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
    }
  });
}

/** A traffic cone. */
function cone(p: Paint, x: number, y: number) {
  p.contact(x, y + 2, 10, 4, 0.3);
  p.box(x - 9, y - 3, 18, 5, "#e0582a", 2);
  p.shape({ x: x - 6, y: y - 24, w: 12, h: 22 }, { h: ["#d14a1e", "#ff8a4a", "#d14a1e"] }, (c) => {
    c.moveTo(x - 6, y - 2);
    c.lineTo(x - 1.5, y - 24);
    c.lineTo(x + 1.5, y - 24);
    c.lineTo(x + 6, y - 2);
    c.closePath();
  });
  p.rect(x - 4.5, y - 14, 9, 3, "#f4f1ea");
}

/** A closed roller door in the top wall: slats, a bottom rail and yellow-black posts. */
function rollerDoor(p: Paint, x: number, w: number, wallBottom: number) {
  p.box(x - 8, 8, w + 16, wallBottom - 8, "#4e5864", 3);
  p.box(x, 14, w, wallBottom - 16, { v: ["#c4cad0", "#a9b0b7"] }, 2);
  if (p.rich) for (let y = 18; y < wallBottom - 4; y += 6) p.rect(x, y, w, 1.6, "rgba(40,50,60,0.25)");
  p.rect(x, wallBottom - 6, w, 4, "#3a3f46");
  for (const px of [x - 8, x + w]) hazard(p, px, 8, 8, wallBottom - 8);
}

/** The garage building's roller doors (x, width) and the workshop pegboard, on the garage's top wall. */
const ROLLER_DOORS = [
  [520, 240],
  [785, 230],
  [1055, 310],
] as const;
const ROLLER_DOORS_SPAN: WallBox = { x: 512, y: 8, w: 1373 - 512, h: 90 };
const PEGBOARD: WallBox = { x: 1410, y: 12, w: 150, h: 70 };

export function paintGarage(p: Paint, room: LobbyRoomDef, palette: Palette) {
  const { width } = room.size;
  const wallBottom = room.walk.minY - 26;
  // Corrugated metal wall.
  if (p.rich) for (let x = 0; x < width; x += 12) p.rect(x, 6, 5, wallBottom - 36, "rgba(0,0,0,0.07)");
  ceilingServices(p, width, acSlots(room, [470], [ROLLER_DOORS_SPAN, PEGBOARD]));
  // The garage building's bays behind the parked vehicles.
  for (const [x, w] of ROLLER_DOORS) rollerDoor(p, x, w, wallBottom);
  // Pegboard with tools over the bench.
  p.box(PEGBOARD.x, PEGBOARD.y, PEGBOARD.w, PEGBOARD.h, { v: ["#c9a16b", "#b08850"] }, 3, 2);
  if (p.rich)
    for (let y = 18; y < 78; y += 8) for (let x = 1416; x < 1556; x += 8) p.rect(x, y, 1.4, 1.4, "rgba(60,40,20,0.35)");
  for (const [x, y, w, h, colour] of [
    [1422, 22, 6, 34, "#c81e2c"],
    [1440, 20, 22, 8, STEEL_DARK],
    [1470, 26, 4, 40, "#e9b824"],
    [1486, 22, 18, 18, STEEL],
    [1514, 24, 6, 30, "#3c64b1"],
    [1530, 30, 20, 6, STEEL_DARK],
  ] as const)
    p.box(x, y, w, h, colour, 2, 1);

  // Floor markings: the blue-painted reserved bays with yellow lines (as in the basement), the
  // yellow truck lane, arrows, the keep-clear dock box.
  blueBay(p, 515, 130, 859, 154, [778, 1046]);
  hazard(p, 380, 284, 120, 8);
  p.rect(1000, 548, 400, 4, "rgba(244,241,234,0.6)");
  for (let x = 40; x < width; x += 60) {
    p.rect(x, 730, 34, 5, "#e9b824");
    p.rect(x, 912, 34, 5, "#e9b824");
  }
  roadArrow(p, 1170, 860, -1);
  roadArrow(p, 1420, 860, -1, true);
  for (let x = 950; x < 1540; x += 44) p.rect(x, 785, 22, 4, "rgba(244,241,234,0.5)");
  const dock = GARAGE_BLOCKS[GARAGE_BLOCKS.length - 1]!;
  hatch(p, dock.x, dock.y, dock.w, dock.h, "#e9b824");
  // Oil stains.
  for (let i = 0; i < 6; i++)
    p.ellipse(560 + hash(i, 1) * 900, 220 + hash(i, 2) * 650, 18 + hash(i, 3) * 20, 8, "rgba(40,40,40,0.12)");

  // The dock door in the left wall: a steel frame with rubber bumpers and a leveller plate.
  p.rect(0, 770, 14, 130, "#3a3f46");
  p.rect(2, 776, 10, 118, "#1b1f27");
  for (const y of [776, 884]) p.box(12, y, 12, 14, "#1b1b1b", 2);
  p.box(14, 840, 40, 52, { h: ["#6b7480", "#9aa3ab"] }, 2);
  if (p.rich) for (let y = 846; y < 890; y += 6) p.rect(18, y, 32, 1.4, "rgba(255,255,255,0.18)");

  // The street roller door in the right wall: open, daylight on the floor, yellow-black posts.
  p.rect(width - 14, 740, 14, 180, "#9fb3bf");
  for (const y of [728, 920]) hazard(p, width - 14, y, 14, 10);
  p.rect(width - 120, 740, 106, 180, { h: ["rgba(255,248,220,0)", "rgba(255,248,220,0.22)"] });
  // The grey sliding gate, pushed open along the wall above the opening.
  slidingGate(p, width - 30, 560, 16, 164);

  // The motorbike rows: scooters nose to the wall with helmets on their seats, as in the basement.
  p.rect(40, 300, 344, 4, "rgba(244,241,234,0.6)");
  motorbikeRow(p, 36, 376, 7, 46, 1);
  p.rect(780, 300, 600, 4, "rgba(244,241,234,0.6)");
  motorbikeRow(p, 784, 372, 12, 46, 5);
  // Two cars in a blue bay by the street door.
  blueBay(p, 1060, 588, 464, 136, [1292]);
  parkedCars(p, 1078, 714, ["#f4f6f8", "#2b2e33"], 230);

  // Fuel pump island.
  p.contact(431, 262, 46, 10, 0.3);
  p.box(396, 236, 70, 26, { v: ["#d9d4c7", "#a8a49a"] }, 4, 3);
  for (let x = 400; x < 462; x += 12) p.rect(x, 254, 6, 6, "#e9b824");
  p.box(410, 160, 42, 80, { v: ["#e5533d", "#c81e2c", "#9a1620"] }, 6, 4);
  p.box(414, 166, 34, 20, "#f4f1ea", 3);
  p.box(418, 170, 26, 10, "#1b2a22", 2);
  p.box(414, 196, 34, 6, "#2b2b2b", 2);
  p.box(448, 200, 8, 18, "#2b2b2b", 3);
  p.stroke("#1b1b1b", 2.2, (c) => {
    c.moveTo(452, 214);
    c.quadraticCurveTo(476, 236, 462, 252);
  });

  // The tool bench with a vice, a toolbox and a red tool chest beside it.
  p.contact(1488, 206, 70, 8, 0.3);
  p.box(1420, 150, 136, 50, { v: ["#9a6a3a", "#7a4e26"] }, 3, 4);
  p.box(1420, 146, 136, 8, "#b07b4f", 2);
  p.box(1430, 134, 26, 14, STEEL_DARK, 2);
  p.box(1480, 130, 40, 18, "#c81e2c", 3);
  p.box(1486, 126, 28, 5, "#2b2b2b", 2);

  // Pallets of crates by the dock and spare pallets, a tyre stack, cones and an oil drum.
  for (const [x, y] of [
    [70, 620],
    [124, 620],
    [70, 668],
  ] as const) {
    p.box(x - 4, y + 28, 50, 8, "#9a7a52", 1.5);
    crate(p, x, y);
  }
  for (let i = 0; i < 4; i++) p.box(560, 640 - i * 7, 70, 7, i % 2 ? "#b08a5a" : "#9a7a52", 1.5, i === 0 ? 2 : 0);
  for (let i = 0; i < 3; i++) {
    p.ellipse(700, 660 - i * 12, 24, 9, "#1e1f22");
    p.ellipse(700, 660 - i * 12, 11, 4, "#3a3c40");
  }
  p.box(780, 610, 34, 48, { h: ["#2f6fb5", "#4f8fd5", "#2a5a96"] }, 6, 3);
  p.ellipse(797, 612, 17, 5, "#3e7ac0");
  for (const [x, y] of [
    [940, 660],
    [980, 690],
    [1548, 600],
    [1548, 640],
    [500, 700],
  ] as const)
    cone(p, x, y);
  plant(p, 60, 160);
  bigPlant(p, 1540, 330);
  // Light pools from the high-bay lamps.
  for (const x of [400, 800, 1200]) p.glow(x, 500, 180, "#fff3d6", 0.2, 0.6);
  void palette;
}
