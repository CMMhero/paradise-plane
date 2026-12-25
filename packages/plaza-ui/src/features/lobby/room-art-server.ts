import { SERVER_CAGE, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { bin } from "./prop-appliances";
import { operatorDesk } from "./prop-furniture";
import { coolingUnit, gasRelease, noFoodSign, powerBackup, serverCabinet } from "./prop-store";
import { sheen, type Paint } from "./room-art-kit";

/**
 * The server room's still art (v2.35): raised floor tiles with perforated ones in the cold aisles,
 * the glass cage round the racks, blue LED wash, the cooling unit and UPS, the cable ladder on the
 * back wall, and the operator's desk outside the glass. The rack cabinets are objects (`server-rack`
 * props, painted by `serverRack` through room-art-props.ts); their LEDs blink live in annex-draw.ts.
 */

const STEEL = "#b5bcc1";
const STEEL_DARK = "#5f6870";
const INK = "#15181e";
const LED_BLUE = "#4fb4ff";
/** One cabinet's width inside a rack object (two per object). */
export const CABINET_W = 64;
/** The cabinet's top face; the front face (with the server units) is below it. */
export const CABINET_TOP = 10;

/** A rack object's still art: two black cabinets with mesh doors and a row of server units each. */
export function serverRack(p: Paint, o: RoomObject) {
  const { x, y, w, h } = o;
  if (!p.rich) {
    p(x + 3, y + h - 4, w, 8, "rgba(0,0,0,0.16)");
    p(x, y, w, h, INK);
    return;
  }
  p.shadow(x, y, w, h, 14);
  p.contact(x + w / 2, y + h, w * 0.55, 7, 0.4);
  for (let c = 0; c * CABINET_W < w; c++)
    serverCabinet(p, x + c * CABINET_W, y, Math.min(CABINET_W, w - c * CABINET_W) - 2, h, CABINET_TOP);
}

/** The raised floor's perforated tiles in an aisle: rows of dots on 64-unit tiles. */
function perforated(p: Paint, x0: number, x1: number, y0: number, y1: number) {
  for (let x = x0; x < x1; x += 64)
    for (let y = y0; y < y1; y += 64) {
      p.box(x + 3, y + 3, 58, 58, { v: ["#c9d0d6", "#b8c0c7"] }, 2);
      if (!p.rich) continue;
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++) p.rect(x + 9 + i * 9, y + 9 + j * 9, 3, 3, "rgba(40,50,60,0.32)");
    }
}

/** A vertical glass pane from `y0` to `y1` at `x` (seen end on from above: a thin strip with posts). */
export function glassSide(p: Paint, x: number, y0: number, y1: number) {
  p.box(x, y0, 10, y1 - y0, "rgba(190,225,245,0.35)", 2);
  p.rect(x + 1, y0, 2, y1 - y0, "rgba(255,255,255,0.55)");
  for (let y = y0; y <= y1; y += 120) p.box(x - 1, Math.min(y, y1 - 6), 12, 6, STEEL, 1.5);
}

/** The cage's front glass: tall panes standing on `y`, from `x0` to `x1`, steel posts and a frosted band. */
function glassFront(p: Paint, x0: number, x1: number, y: number, h = 60) {
  p.box(x0, y - h, x1 - x0, h, "rgba(190,225,245,0.22)", 2);
  p.rect(x0, y - h, x1 - x0, 2, STEEL);
  p.rect(x0, y - 3, x1 - x0, 6, { v: [STEEL_DARK, "#3a3f46"] });
  p.rect(x0, y - h * 0.55, x1 - x0, 8, "rgba(255,255,255,0.28)");
  for (let px = x0; px <= x1; px += 136) p.rect(px - 1.5, y - h, 3, h, STEEL);
  if (p.rich) sheen(p, x0, y - h, x1 - x0, h, 0.14);
}

export function paintServerRoom(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  const wallBottom = room.walk.minY - 26;
  // The back wall: the cable ladder near the ceiling with bundles of blue and yellow.
  p.rect(14, 6, width - 28, 12, { v: ["#6b737b", "#4f565e"] });
  for (let x = 18; x < width - 14; x += 22) p.rect(x, 6, 3, 12, "#7d868e");
  p.stroke("#2f6fb5", 2.2, (pen) => {
    for (let i = 0; i < 4; i++) {
      pen.moveTo(14, 9 + i * 2);
      pen.lineTo(width - 14, 9 + i * 2);
    }
  });
  p.stroke("#e6b84e", 1.4, (pen) => {
    pen.moveTo(14, 16.5);
    pen.lineTo(width - 14, 16.5);
  });
  // A fire suppression panel and its gas cylinder, a "no food or drink" sign.
  gasRelease(p, width - 150, width - 90, 32);
  noFoodSign(p, 420, 32, 40);

  // Raised floor: the base tiles are the room's floor; the cold aisles get perforated tiles.
  // On the floor's own 64-unit grid (it starts at the wall's foot, y 98).
  perforated(p, 320, 960, 226, 354);
  perforated(p, 320, 960, 482, 610);
  // Yellow tape at the cage door.
  p.rect(SERVER_CAGE.x - 40, SERVER_CAGE.doorY0, 6, SERVER_CAGE.doorY1 - SERVER_CAGE.doorY0, "#e6b84e");
  // The glass cage: left wall either side of the door (a slid-open glass door beside it), and front.
  glassSide(p, SERVER_CAGE.x, wallBottom, SERVER_CAGE.doorY0);
  glassSide(p, SERVER_CAGE.x, SERVER_CAGE.doorY1, SERVER_CAGE.frontY);
  p.box(SERVER_CAGE.x + 12, SERVER_CAGE.doorY1 - 6, 10, 120, "rgba(190,225,245,0.3)", 2);
  p.box(SERVER_CAGE.x + 13, SERVER_CAGE.doorY1 + 40, 6, 22, STEEL, 2);
  p.box(SERVER_CAGE.x - 14, SERVER_CAGE.doorY0 - 20, 10, 14, "#2b2f36", 2);
  p.rect(SERVER_CAGE.x - 12, SERVER_CAGE.doorY0 - 17, 6, 3, "#5ad18f");

  // Cooling and power on the cage's right.
  coolingUnit(p, 962, 380, 80, 180);
  powerBackup(p, 972, 210);
  // Blue LED wash over the cage floor (the room keeps its lamps low).
  p.glow(620, 320, 400, LED_BLUE, 0.22, 0.6);
  p.glow(620, 540, 400, LED_BLUE, 0.18, 0.6);

  // Outside the glass: the operator's desk and a bin.
  operatorDesk(p, 56, 496, 170);
  bin(p, 214, 660, 26, 32, "#5b636e");
  // Front glass last of the floor things, so it stands in front of the aisle tiles.
  glassFront(p, SERVER_CAGE.x, SERVER_CAGE.right, SERVER_CAGE.frontY + 6);
}
