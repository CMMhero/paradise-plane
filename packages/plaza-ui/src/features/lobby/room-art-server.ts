import { SERVER_CAGE, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { hash, rgba, shade, sheen, type Paint } from "./room-art-kit";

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
  p.contact(x + w / 2, y + h, w * 0.55, 7, 0.4);
  for (let c = 0; c * CABINET_W < w; c++) {
    const cx = x + c * CABINET_W;
    const cw = Math.min(CABINET_W, w - c * CABINET_W) - 2;
    // Top face, lit, with a vent slot and a cable cut-out.
    p.box(cx, y, cw, CABINET_TOP + 2, { v: ["#4a5058", "#30353c"] }, [4, 4, 0, 0]);
    p.rect(cx + 6, y + 3, cw - 20, 2, "rgba(0,0,0,0.35)");
    p.box(cx + cw - 12, y + 2, 7, 5, "#1a1d22", 1.5);
    // Two roof fans.
    for (const fx of [cx + 12, cx + 24]) p.ellipse(fx, y + 6, 3.4, 2.4, { v: ["#1a1d22", "#2a2f37"] });
    // Front face: the frame, then the units behind the perforated door.
    const fy = y + CABINET_TOP;
    const fh = h - CABINET_TOP;
    p.box(cx, fy, cw, fh, { v: ["#262a31", "#1a1d23", "#121418"] }, [0, 0, 3, 3]);
    p.box(cx + 4, fy + 3, cw - 8, fh - 8, "#0c0e12", 2);
    const units = 7;
    const uh = (fh - 12) / units;
    for (let u = 0; u < units; u++) {
      const uy = fy + 5 + u * uh;
      const blank = hash(cx + u, 3) < 0.14;
      p.rect(cx + 6, uy, cw - 12, uh - 1.2, blank ? "#1b1e24" : { v: ["#3a4049", "#2a2f37"] });
      if (blank) continue;
      // Drive bays on the left, a handle on the right; the LED column between is drawn live.
      for (let b = 0; b < 4; b++) p.rect(cx + 8 + b * 6, uy + 1.2, 4.6, uh - 3.6, "#1f232a");
      p.rect(cx + cw - 11, uy + 1.5, 3, uh - 4, "#8d959c");
    }
    // The door's mesh, a lock and a little label.
    p.stroke("rgba(160,180,200,0.07)", 0.6, (pen) => {
      for (let ly = fy + 6; ly < fy + fh - 6; ly += 2.4) {
        pen.moveTo(cx + 5, ly);
        pen.lineTo(cx + cw - 5, ly);
      }
    });
    p.box(cx + cw - 6, fy + fh / 2 - 6, 3, 12, "#8d959c", 1.5);
    p.box(cx + 6, fy + fh - 6, 18, 4, "#f4f1ea", 1);
    // Blue LED strip along the top of the door, and its light spilling on the aisle floor.
    p.rect(cx + 4, fy + 1, cw - 8, 1.4, LED_BLUE);
    p.glow(cx + cw / 2, fy + fh / 2, 46, LED_BLUE, 0.16, 1.4);
    p.glow(cx + cw / 2, y + h + 14, 44, LED_BLUE, 0.22, 0.45);
    sheen(p, cx + 4, fy + 3, cw - 8, fh - 8, 0.08);
  }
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

/** A cooling unit (CRAC) on the floor: a tall cream cabinet with grilles and a small display. */
function coolingUnit(p: Paint, x: number, y: number, w: number, h: number) {
  p.contact(x + w / 2, y + h, w * 0.6, 7, 0.36);
  p.box(x, y, w, 14, { v: ["#f2f3f1", "#d7dad8"] }, [5, 5, 0, 0]);
  p.box(x, y + 12, w, h - 12, { v: ["#e8eae8", "#cfd3d2", "#b9bebe"] }, [0, 0, 4, 4], 6);
  for (let gy = y + 40; gy < y + h - 12; gy += 6) p.rect(x + 8, gy, w - 16, 2.4, "rgba(40,50,60,0.22)");
  p.box(x + 10, y + 18, 34, 14, "#0d1a24", 2);
  p.rect(x + 13, y + 22, 18, 2, "#5ad18f");
  p.rect(x + 13, y + 26, 12, 2, LED_BLUE);
  p.ellipse(x + w - 16, y + 25, 4, 4, "#5ad18f");
}

/** The UPS: a squat black cabinet with a status panel. */
function ups(p: Paint, x: number, y: number) {
  p.contact(x + 30, y + 52, 32, 5, 0.34);
  p.box(x, y, 60, 52, { v: ["#2e333a", "#1c1f25"] }, 4, 4);
  p.box(x + 8, y + 8, 28, 12, "#0a1a14", 2);
  p.rect(x + 11, y + 12, 16, 2, "#5ad18f");
  for (let i = 0; i < 3; i++)
    p.ellipse(x + 44 + (i % 2) * 7, y + 12 + i * 4, 1.6, 1.6, i === 2 ? "#f2c24f" : "#5ad18f");
  p.rect(x + 6, y + 28, 48, 18, "rgba(255,255,255,0.04)");
}

/** A vertical glass pane from `y0` to `y1` at `x` (seen end on from above: a thin strip with posts). */
function glassSide(p: Paint, x: number, y0: number, y1: number) {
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

/** The operator's desk outside the glass: two monitors beside the console, a keyboard and a chair. */
function operatorDesk(p: Paint, x: number, y: number, w: number) {
  p.contact(x + w / 2, y + 46, w * 0.55, 8, 0.32);
  p.box(x, y, w, 40, { v: ["#e8ecef", "#cfd6dc", "#b9c1c8"] }, 4, 5);
  p.rect(x + 2, y + 1, w - 4, 1.2, "rgba(255,255,255,0.6)");
  p.box(x, y + 38, w, 6, { v: ["#9aa3ab", "#7d868e"] }, [0, 0, 4, 4]);
  // Side monitors (the console in the middle is the object).
  for (const mx of [x + 10, x + w - 48]) {
    p.box(mx + 15, y + 2, 8, 5, "#3a3f46", 1);
    p.box(mx, y - 24, 38, 26, { v: ["#2a2f38", "#15181e"] }, 2.5, 2);
    p.box(mx + 2, y - 22, 34, 20, { v: ["#0d2033", "#081420"] }, 1.5);
    for (let r = 0; r < 4; r++) p.rect(mx + 5, y - 19 + r * 4, 10 + hash(mx, r) * 18, 1.6, rgba(LED_BLUE, 0.7));
  }
  p.box(x + w / 2 - 20, y + 26, 40, 6, { v: ["#4a4f58", "#2f333a"] }, 1.5);
  p.ellipse(x + w / 2 + 28, y + 29, 2.6, 3.2, "#2f333a");
  // The chair, back to us.
  const cx = x + w / 2;
  p.contact(cx, y + 92, 17, 5, 0.3);
  p.box(cx - 14, y + 62, 28, 18, { v: ["#3b4552", "#2b333d", "#1f252d"] }, 7, 2);
  p.box(cx - 12, y + 78, 24, 7, { v: ["#3a3f46", "#25282d"] }, 3);
}

export function paintServerRoom(p: Paint, room: LobbyRoomDef) {
  const { width } = room.size;
  const wallBottom = room.walk.minY - 26;
  // The back wall: acoustic panels, the cable ladder near the ceiling with bundles of blue and yellow.
  for (let x = 0; x < width; x += 96) p.box(x + 4, 10, 88, wallBottom - 44, "rgba(255,255,255,0.03)", 3);
  p.rect(0, 6, width, 12, { v: ["#6b737b", "#4f565e"] });
  for (let x = 6; x < width; x += 22) p.rect(x, 6, 3, 12, "#7d868e");
  p.stroke("#2f6fb5", 2.2, (pen) => {
    for (let i = 0; i < 4; i++) {
      pen.moveTo(0, 9 + i * 2);
      pen.lineTo(width, 9 + i * 2);
    }
  });
  p.stroke("#e6b84e", 1.4, (pen) => {
    pen.moveTo(0, 16.5);
    pen.lineTo(width, 16.5);
  });
  // A fire suppression panel and its gas cylinder, a "no food or drink" sign.
  p.box(width - 150, 34, 46, 34, { v: ["#e9ecee", "#cdd2d6"] }, 3, 2);
  p.box(width - 144, 40, 34, 10, "#0d1a24", 1.5);
  p.ellipse(width - 116, 60, 3, 3, "#5ad18f");
  p.ellipse(width - 106, 60, 3, 3, "#d9343a");
  p.box(width - 90, 30, 26, 44, { h: ["#b3262f", "#e0484f", "#a51f28"] }, [12, 12, 4, 4], 3);
  p.box(width - 84, 24, 14, 8, STEEL_DARK, 2);
  p.box(420, 34, 40, 40, "#ffffff", 3, 1);
  p.ellipse(440, 54, 15, 15, "#d9343a");
  p.ellipse(440, 54, 11, 11, "#ffffff");
  p.box(434, 46, 12, 16, "#5b4636", 2);
  p.stroke("#d9343a", 3, (pen) => {
    pen.moveTo(430, 44);
    pen.lineTo(450, 64);
  });

  // Raised floor: the base tiles are the room's floor; the cold aisles get perforated tiles.
  // On the floor's own 64-unit grid (it starts at the wall's foot, y 98).
  perforated(p, 320, 960, 226, 354);
  perforated(p, 320, 960, 482, 610);
  // Yellow tape at the cage door.
  p.rect(SERVER_CAGE.x - 40, SERVER_CAGE.doorY0, 6, SERVER_CAGE.doorY1 - SERVER_CAGE.doorY0, {
    v: ["#f2c24f", "#d9a72a"],
  });
  // The glass cage: left wall either side of the door (a slid-open glass door beside it), and front.
  glassSide(p, SERVER_CAGE.x, wallBottom, SERVER_CAGE.doorY0);
  glassSide(p, SERVER_CAGE.x, SERVER_CAGE.doorY1, SERVER_CAGE.frontY);
  p.box(SERVER_CAGE.x + 12, SERVER_CAGE.doorY1 - 6, 10, 120, "rgba(190,225,245,0.3)", 2);
  p.box(SERVER_CAGE.x + 13, SERVER_CAGE.doorY1 + 40, 6, 22, STEEL, 2);
  p.box(SERVER_CAGE.x - 14, SERVER_CAGE.doorY0 - 20, 10, 14, "#2b2f36", 2);
  p.rect(SERVER_CAGE.x - 12, SERVER_CAGE.doorY0 - 17, 6, 3, "#5ad18f");

  // Cooling and power on the cage's right.
  coolingUnit(p, 962, 380, 80, 180);
  ups(p, 972, 210);
  // A cable trolley and a spare drive cart in the aisle end.
  p.contact(1000, 600, 26, 5, 0.3);
  p.box(976, 560, 48, 34, { v: ["#9aa3ab", "#6b737b"] }, 3, 3);
  for (let i = 0; i < 3; i++) p.box(982 + i * 14, 566, 10, 18, "#2f6fb5", 1.5);
  // Blue LED wash over the cage floor (the room keeps its lamps low).
  p.glow(620, 320, 400, LED_BLUE, 0.22, 0.6);
  p.glow(620, 540, 400, LED_BLUE, 0.18, 0.6);

  // Outside the glass: the operator's desk, a shelf of spares, a bin.
  operatorDesk(p, 56, 496, 170);
  // Spare drives on a low shelf in the corner, out of the way from the door to the cage.
  p.box(40, 664, 130, 14, { v: ["#8d959c", "#6b737b"] }, 2, 2);
  for (let i = 0; i < 5; i++) p.box(44 + i * 25, 650, 21, 14, shade("#2f6fb5", hash(i, 9) * 0.3 - 0.15), 2);
  p.contact(214, 660, 14, 4, 0.3);
  p.box(200, 630, 28, 30, { v: ["#4a4f58", "#2f333a"] }, [4, 4, 6, 6], 2);
  // Front glass last of the floor things, so it stands in front of the aisle tiles.
  glassFront(p, SERVER_CAGE.x, SERVER_CAGE.right, SERVER_CAGE.frontY + 6);
}
