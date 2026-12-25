import { privateRoom, type LobbyRoomDef, type RestroomId } from "@plaza/contracts";
import { restroomFlag } from "./room-art-restroom";
import { bigPlant, crate, plant, rug, type Paint, type Palette } from "./room-art-kit";
import { hazard, navyCarpet, securityDesk, slidingGate, snakePlanter } from "./room-art-site";
import { extinguisher, tableLamp, teaCup, woodTable } from "./prop-appliances";
import { oilDrum, palletStack, sideTable, steelBin, toolBench, tyreStack } from "./prop-furniture";
import { gatePost, glassFront, logoWall, receptionCarpet, sampleCabinet } from "./prop-reception";
import { airCon, sprinklerPipe } from "./prop-walls";
import { garageMarkings, garageWallThings } from "./room-art-yard";
import { paintGarageBays, scooterRow, stillCar } from "./room-art-garage";
import { fuelPump, placed } from "./vehicle-art";
import { slotNear, spansIn, wallBoxes, type WallBox } from "./wall-slots";

/**
 * The ground floor's still art since v2.35: the reception lobby (room id `hallway`) and the garage
 * yard. The receptionist and the vehicles move, so they are drawn
 * live (reception-draw.ts, vehicles-draw.ts).
 *
 * The reception's own pieces are prop-reception.ts, what hangs on walls prop-walls.ts.
 */

const WARM = "#ffcf7a";
const STEEL = "#b5bcc1";
const STEEL_DARK = "#5f6870";

/** The red sprinkler main along the top of a wall, with hangers, and white cassette AC units. */
export function ceilingServices(p: Paint, width: number, acAt: readonly number[]) {
  if (!p.rich) return;
  sprinklerPipe(p, width);
  for (const x of acAt) airCon(p, x);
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

// ---------------------------------------------------------------------------------------------
// The reception lobby
// ---------------------------------------------------------------------------------------------

export function paintLobby(p: Paint, room: LobbyRoomDef) {
  const { width, height } = room.size;
  // The logo wall and its two cabinets (below) take the middle of the wall.
  ceilingServices(p, width, acSlots(room, [145, 1350, 1740], [{ x: 456, y: 6, w: 408, h: 92 }]));
  // The reception corner's carpet, the runner from the entrance to the lift and the waiting rug.
  receptionCarpet(p, 460, 110, 400, 300);
  rug(p, 900, 150, 120, 540, ["#4b5360", "#5a6370", "#67717e", "#ece2cc"], 8);
  rug(p, 1196, 322, 326, 246, ["#3f7d6e", "#4f9282", "#5fa392", "#e8f0d8"], 14);
  // Navy speckled carpet under the shoe rack, as at the office door.
  navyCarpet(p, 1376, 650, 234, 96);

  // The logo wall behind the desk between two lit cabinets of samples.
  logoWall(p, 500, 6, 320, 88);
  sampleCabinet(p, 456, 6, 38, 90, 0);
  sampleCabinet(p, 826, 6, 38, 90, 2);

  // Stainless bins by the lift.
  for (const x of [880, 1040]) {
    steelBin(p, x, 168);
  }

  // The waiting area: a low coffee table with magazines, cups and a little plant.
  // Centred between the side sofa and the armchair, under the top sofa's middle.
  woodTable(p, 1284, 434, 144, 50, "#6a4c38", 9);
  p.box(1296, 446, 30, 22, "#e5533d", 2);
  p.box(1302, 450, 30, 22, "#f4f1ea", 2);
  teaCup(p, 1366, 460);
  plant(p, 1402, 450);
  // Side tables by the armchair, with lamps.
  for (const y of [402, 534]) {
    sideTable(p, 1468, y - 12, 30, 34, "#6f5440");
    tableLamp(p, 1483, y - 5, 11);
    p.glow(1483, y, 70, WARM, 0.35, 0.8);
  }

  // Pendant lamps over the desk and the waiting area: warm pools of light below them.
  for (const [x, y] of [
    [560, 330],
    [660, 350],
    [760, 330],
    [1316, 316],
    [1396, 316],
  ] as const) {
    p.glow(x, y, 90, WARM, 0.3, 0.55);
  }

  // Security gates: steel pedestals with glass flaps, a green light on each lane.
  for (const x of [840, 920, 1000, 1080]) {
    gatePost(p, x, 598);
    // The glass flaps between them swing, so they are drawn live (world-machines.ts `drawGates`).
    if (x < 1080 && !p.rich) {
      p.box(x + 8, 560, 22, 24, "rgba(190,225,240,0.45)", [0, 6, 6, 0]);
      p.box(x + 50, 560, 22, 24, "rgba(190,225,240,0.45)", [6, 0, 0, 6]);
    }
  }

  // The glass frontage along the bottom, its way in where the runner ends.
  glassFront(p, width, height, 880, 1040);

  // Snake-plant troughs inside the glass front, as at the real entrance, and big plants in the corners.
  // One either side of the entrance, the same distance from it.
  for (const x of [560, 1240]) snakePlanter(p, x, height - 66, 120);
  // Troughs at both ends of the benches by the left wall.
  for (const y of [316, 604]) snakePlanter(p, 34, y, 56);
  // The security desk beside the gates, its screens on the lobby cameras.
  securityDesk(p, 656, 500, 132);
  bigPlant(p, 70, 180);
  bigPlant(p, 70, 700);
  bigPlant(p, 1850, 700);
  plant(p, 1563, 156);
  // The restrooms' signs, out from the right wall over their doors.
  for (const door of room.doors)
    if (privateRoom(door.to)) restroomFlag(p, width - 14, door.y - 52, door.to as RestroomId);
  // A fire extinguisher by the warehouse door (its right side; the mirror is on its left).
  extinguisher(p, 432, 46);
}

// ---------------------------------------------------------------------------------------------
// The garage yard
// ---------------------------------------------------------------------------------------------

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

/** The garage building's roller doors (room-art-yard.ts) and the workshop pegboard, on the garage's top wall. */
const ROLLER_DOORS_SPAN: WallBox = { x: 512, y: 8, w: 1373 - 512, h: 90 };
const PEGBOARD: WallBox = { x: 1410, y: 12, w: 150, h: 70 };

export function paintGarage(p: Paint, room: LobbyRoomDef, palette: Palette) {
  const { width } = room.size;
  const wallBottom = room.walk.minY - 26;
  ceilingServices(p, width, acSlots(room, [470], [ROLLER_DOORS_SPAN, PEGBOARD]));
  garageWallThings(p, wallBottom);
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

  garageMarkings(p, width);

  // The dock door in the left wall: a steel frame with rubber bumpers and a leveller plate.
  p.rect(0, 770, 14, 130, "#3a3f46");
  p.rect(2, 776, 10, 118, "#1b1f27");
  for (const y of [776, 884]) p.box(12, y, 12, 14, "#1b1b1b", 2);
  p.box(14, 840, 40, 52, { h: ["#6b7480", "#9aa3ab"] }, 2);
  if (p.rich) for (let y = 846; y < 890; y += 6) p.rect(18, y, 32, 1.4, "rgba(255,255,255,0.18)");

  // The street roller door in the right wall: open, yellow-black posts.
  p.rect(width - 14, 740, 14, 180, "#9fb3bf");
  for (const y of [728, 920]) hazard(p, width - 14, y, 14, 10);
  // The grey sliding gate, pushed open along the wall above the opening.
  slidingGate(p, width - 30, 560, 16, 164);

  // The motorbike row: scooters nose to the wall with helmets on their seats, as in the basement.
  scooterRow(p, 828, 370, 7, 78);
  paintGarageBays(p);
  // Two cars in the bays by the street door.
  stillCar(p, 1176, 712, { shape: "sedan", colour: "#f1f3f4" });
  stillCar(p, 1406, 712, { shape: "sedan", colour: "#33373e" });

  fuelPump(placed(p, 431, 262, 0.94));

  // The tool bench with a vice, a toolbox and a red tool chest beside it.
  toolBench(p, 1420, 144, 136, 62);

  // Pallets of crates by the dock and spare pallets, a tyre stack, cones and an oil drum.
  for (const [x, y] of [
    [70, 620],
    [124, 620],
    [70, 668],
  ] as const) {
    p.box(x - 4, y + 28, 50, 8, "#9a7a52", 1.5);
    crate(p, x, y);
  }
  // Spare pallets beside the crates; the tyres and the oil drum by the workshop bench.
  palletStack(p, 184, 680, 70, 3);
  tyreStack(p, 1446, 284, 3);
  oilDrum(p, 1484, 222, 34, 52);
  for (const [x, y] of [
    // By the open gate.
    [1548, 600],
    [1548, 640],
  ] as const)
    cone(p, x, y);
  plant(p, 60, 160);
  bigPlant(p, 1540, 330);
  // Light pools from the high-bay lamps.
  for (const x of [400, 800, 1200]) p.glow(x, 500, 180, "#fff3d6", 0.2, 0.6);
  void palette;
}
