import { GARAGE_BLOCKS, type LobbyRoomDef } from "@plaza/contracts";
import { celShade } from "./cel";
import { MARK_RED, paintParadiseMark } from "./paradise-mark.ts";
import { rgba, shade, type Box, type Paint, type PathPen } from "./room-art-kit";
import { hazard } from "./room-art-site";
import {
  blockwork,
  blob,
  cableTray,
  concrete,
  corrugated,
  drain,
  floorLight,
  kickBand,
  oilStain,
  paintedLine,
  stencil,
  stencilWidth,
  tyreTracks,
  wallColumn,
  wallTop,
  walkway,
  wear,
  type SlabGrid,
} from "./room-surface";

/**
 * The floors and walls of the two working halls: the garage yard and the warehouse. Same family
 * (sealed concrete, painted lines, steel and a painted lower band), each its own character: the
 * garage a sheet metal shed with a driving lane and roller doors, the warehouse painted blockwork
 * with green walkways between lettered racks and a forklift lane to the dock.
 *
 * A `RoomSurface` is the bare floor and wall, painted before anything else (room-art.ts). What hangs
 * on the wall and what is painted on the floor go through the room's own painter, so the seasonal
 * decor and the wall audit keep clear of them.
 */
export type RoomSurface = {
  floor: (p: Paint, room: LobbyRoomDef, top: number) => void;
  wall: (p: Paint, room: LobbyRoomDef, wallBottom: number) => void;
};

const YELLOW = "#e9b824";
const WHITE = "#efece2";
const SHADE = "rgba(36,22,60,0.16)";

/** A white arrow on the road, `dir` 1 right, -1 left, with an optional branch turning up. */
function roadArrow(p: Paint, x: number, y: number, dir: 1 | -1, bare: string, turn = false) {
  const X = (v: number) => x + v * dir;
  const fill = rgba(WHITE, 0.82);
  const box = { x: Math.min(X(0), X(96)), y: y - 14, w: 96, h: 28 };
  p.shape(box, fill, (c) => {
    c.moveTo(X(0), y - 4);
    c.lineTo(X(64), y - 4);
    c.lineTo(X(64), y - 14);
    c.lineTo(X(96), y);
    c.lineTo(X(64), y + 14);
    c.lineTo(X(64), y + 4);
    c.lineTo(X(0), y + 4);
    c.closePath();
  });
  wear(p, box, bare, x, 5);
  if (!turn) return;
  const up = { x: Math.min(X(4), X(40)), y: y - 60, w: 36, h: 56 };
  p.shape(up, fill, (c) => {
    c.moveTo(X(18), y - 4);
    c.quadraticCurveTo(X(18), y - 20, X(18), y - 36);
    c.lineTo(X(6), y - 36);
    c.lineTo(X(22), y - 60);
    c.lineTo(X(38), y - 36);
    c.lineTo(X(26), y - 36);
    c.lineTo(X(26), y - 4);
    c.closePath();
  });
  wear(p, up, bare, x + 7, 5);
}

/** A keep-clear box: a border and stripes going up to the right, worn like the rest. */
function hatched(p: Paint, box: Box, colour: string, bare: string, seed: number, pitch = 26) {
  const { x, y, w, h } = box;
  p.stroke(rgba(colour, 0.9), 3, (c) => c.rect(x + 1.5, y + 1.5, w - 3, h - 3));
  if (!p.rich) return;
  p.clip(
    (c) => c.rect(x + 5, y + 5, w - 10, h - 10),
    () =>
      p.stroke(rgba(colour, 0.42), 5, (c) => {
        for (let d = pitch / 2; d < w + h; d += pitch) {
          c.moveTo(x + d - h, y + h);
          c.lineTo(x + d, y);
        }
      }),
  );
  wear(p, box, bare, seed, 1);
}

/** Parking places: a lined floor open towards the drive, a number at each. `cuts` are the lines between. */
function parking(
  p: Paint,
  box: Box,
  cuts: readonly number[],
  numbers: readonly string[],
  bare: string,
  at: "foot" | "head",
) {
  const { x, y, w, h } = box;
  // Sealed a shade darker, from all the cars.
  p.rect(x, y, w, h, "rgba(52,60,82,0.09)");
  const lines = [x, ...cuts.map((v) => v - 2), x + w - 4];
  paintedLine(p, x, y, w, 4, YELLOW, bare, 3);
  lines.forEach((lx, i) => paintedLine(p, lx, y, 4, h, YELLOW, bare, 5 + i));
  // Short feet on the open side.
  lines.forEach((lx, i) =>
    paintedLine(p, Math.max(x, lx - 10), y + h - 4, i && i < lines.length - 1 ? 24 : 14, 4, YELLOW, bare, i),
  );
  numbers.forEach((n, i) => {
    const size = at === "head" ? 24 : 14;
    stencil(p, n, lines[i]! + (at === "head" ? 14 : 10), at === "head" ? y + 13 : y + h - 22, size, rgba(YELLOW, 0.95));
  });
}

/** A walking figure painted on a walkway. */
function walker(p: Paint, x: number, y: number, s: number, colour: string) {
  p.ellipse(x, y - 9 * s, 2.3 * s, 2.3 * s, colour);
  p.stroke(colour, 2.3 * s, (c) => {
    c.moveTo(x, y - 5 * s);
    c.lineTo(x - 0.6 * s, y + 1.4 * s);
    c.lineTo(x - 4 * s, y + 8 * s);
    c.moveTo(x - 0.6 * s, y + 1.4 * s);
    c.lineTo(x + 3.4 * s, y + 4 * s);
    c.lineTo(x + 4 * s, y + 8 * s);
    c.moveTo(x - 4.6 * s, y + 0.4 * s);
    c.lineTo(x, y - 4 * s);
    c.lineTo(x + 4.6 * s, y - 0.6 * s);
  });
}

/** A small enamel sign on the wall. */
function sign(p: Paint, x: number, y: number, w: number, h: number, colour: string) {
  p.box(x + 1, y + 1.6, w, h, "rgba(16,18,28,0.28)", 3);
  p.box(x, y, w, h, colour, 3);
  p.stroke("rgba(255,255,255,0.85)", 1.1, (c) => c.roundRect(x + 1.8, y + 1.8, w - 3.6, h - 3.6, 2));
}

/** A caged bulkhead lamp. */
function bulkhead(p: Paint, x: number, y: number) {
  p.glow(x, y + 26, 78, "#fff0cc", 0.3, 0.8);
  p.box(x - 7, y - 3, 14, 4, "#4c5560", 1.4);
  p.box(x - 5.4, y + 1, 10.8, 8, p.lampsOn ? "#fff3c4" : "#e8ecec", [1, 1, 5, 5]);
  p.stroke("#4c5560", 1, (c) => {
    for (const d of [-2.6, 2.6]) {
      c.moveTo(x + d, y + 1);
      c.lineTo(x + d, y + 8.6);
    }
    c.moveTo(x - 5.4, y + 5);
    c.lineTo(x + 5.4, y + 5);
  });
}

// ---------------------------------------------------------------------------------------------
// The garage
// ---------------------------------------------------------------------------------------------

const YARD = "#b0b0aa";
const YARD_WALL = "#8797a5";
const YARD_BAND = "#4a5a6b";
/** Joints under the bay lines and along the lane, so no line lies beside a joint. */
const YARD_JOINTS: SlabGrid = { xs: [208, 412, 646, 910, 1176, 1410], ys: [300, 520, 735] };
const LANE = { y: 738, h: 172 } as const;

export const GARAGE_SURFACE: RoomSurface = {
  floor(p, { size: { width, height } }, top) {
    const area = { x: 0, y: top, w: width, h: height - top };
    concrete(p, area, YARD, 4, YARD_JOINTS);
    // The lane: burnished by years of tyres, most of all where the wheels run.
    p.rect(0, LANE.y, width, LANE.h, "rgba(38,40,58,0.055)");
    p.rect(0, 836, width, 52, "rgba(38,40,58,0.04)");
    // Daylight (or the street's lamps) through the open gate, over the floor in front of it.
    const day = !p.lampsOn;
    floorLight(p, { x: width - 520, y: 700, w: 520, h: 246 }, day ? "#fff9e8" : "#ffe9bd", day ? 0.5 : 0.24, (c, k) => {
      const reach = 130 + 380 * k;
      c.moveTo(width, 744);
      c.lineTo(width - reach, 764 - 26 * k);
      c.lineTo(width - reach - 30, 912 + 22 * k);
      c.lineTo(width, 918);
      c.closePath();
    });
    // Under each row of high-bay lamps.
    for (const x of [400, 800, 1200])
      floorLight(p, { x: x - 230, y: 390, w: 460, h: 220 }, "#fffaf0", 0.17, (c, k) =>
        blob(c, x, 500, 90 + 130 * k, 40 + 62 * k, x, 12, 0.1),
      );
  },
  wall(p, { size }, wallBottom) {
    const { width } = size;
    corrugated(p, { x: 0, y: 0, w: width, h: wallBottom - 32 }, YARD_WALL, 16, 192);
    p.rect(0, 0, width, 9, shade(YARD_WALL, -0.24));
    p.rect(0, 9, width, 1.2, shade(YARD_WALL, 0.14));
    kickBand(p, { x: 0, y: wallBottom - 32, w: width, h: 32 }, YARD_BAND, YELLOW, 2);
    p.rect(0, wallBottom, width, 12, SHADE);
    for (const side of ["left", "right", "bottom"] as const)
      wallTop(p, side, size, side === "bottom" ? 0 : wallBottom - 4, 14, YARD_BAND, YELLOW);
  },
};

/** The roller doors of the garage building: x, width. */
const ROLLERS = [
  [520, 240],
  [785, 230],
  [1055, 310],
] as const;

/** A closed roller door: its barrel housing, slats with a row of panes, bottom rail, handles, tracks and corner guards. */
function rollerDoor(p: Paint, x: number, w: number, wallBottom: number, n: number) {
  const slat = "#bcc4ca";
  const top = 23;
  p.box(x - 8, 8, w + 16, wallBottom - 8, "#39434f", 2);
  p.rect(x + 4, top, w - 8, wallBottom - top - 3, slat);
  if (p.rich) {
    const area = { x: x + 4, y: top, w: w - 8, h: wallBottom - top - 12 };
    p.shape(area, "rgba(44,54,68,0.34)", (c) => {
      for (let y = top + 5; y < wallBottom - 12; y += 7) c.rect(area.x, y, area.w, 1.4);
    });
    p.shape(area, "rgba(255,255,255,0.5)", (c) => {
      for (let y = top + 6.4; y < wallBottom - 12; y += 7) c.rect(area.x, y, area.w, 1);
    });
    // The housing's shade on the curtain.
    p.rect(area.x, top, area.w, 4, "rgba(24,26,42,0.3)");
  }
  // Panes.
  const count = Math.floor((w - 40) / 46);
  const gap = (w - 8) / count;
  for (let i = 0; i < count; i++) {
    const px = x + 4 + gap * (i + 0.5) - 14;
    p.box(px - 1.6, 36.4, 31.2, 14.2, "#8d979f", 2);
    p.box(px, 38, 28, 11, "#4a6377", 1.4);
    p.rect(px + 1, 39, 26, 3.4, "#83a9c0");
    if (p.rich)
      p.shape({ x: px, y: 38, w: 28, h: 11 }, "rgba(255,255,255,0.45)", (c) => {
        c.moveTo(px + 17, 38);
        c.lineTo(px + 21, 38);
        c.lineTo(px + 15, 49);
        c.lineTo(px + 11, 49);
        c.closePath();
      });
  }
  // The bottom rail on its rubber, two lift handles.
  p.rect(x + 4, wallBottom - 12, w - 8, 7, "#7d8790");
  p.rect(x + 4, wallBottom - 12, w - 8, 1.4, "#dde2e6");
  p.rect(x + 4, wallBottom - 5, w - 8, 3, "#1f2329");
  for (const hx of [x + w * 0.3, x + w * 0.7]) p.box(hx - 8, wallBottom - 17, 16, 3.4, "#2b3038", 1.6);
  // The barrel's housing across the top.
  p.box(x - 8, 9, w + 16, 14, celShade("#93a0ab", 0.3), 2);
  p.box(x - 8, 9, w + 16, 9.4, "#93a0ab", [2, 2, 0, 0]);
  p.rect(x - 7, 9.6, w + 14, 1.4, "#c3ccd3");
  // Tracks, and yellow and black corner guards.
  for (const tx of [x - 8, x + w]) {
    p.rect(tx, 23, 8, wallBottom - 23, "#5d6974");
    p.rect(tx + 1, 23, 1.6, wallBottom - 23, "#8b97a1");
    hazard(p, tx, wallBottom - 38, 8, 38);
  }
  const label = String(n);
  p.box(x + w / 2 - 10, 10.4, 20, 11, YELLOW, 1.6);
  stencil(p, label, x + w / 2 - stencilWidth(label, 7.4) / 2, 12.2, 7.4, "#22262d", 0.22);
}

/** What hangs on the garage's top wall: roller doors, a column, lamps, signs, the company's mark once. */
export function garageWallThings(p: Paint, wallBottom: number) {
  ROLLERS.forEach(([x, w], i) => rollerDoor(p, x, w, wallBottom, i + 1));
  paintParadiseMark(p, 900, 68, 24, MARK_RED, "#bcc4ca");
  wallColumn(p, 1028, 14, 9, wallBottom, "#6f7d8b", (box) => hazard(p, box.x, box.y, box.w, box.h));
  bulkhead(p, 1035, 16);
  // Way out, over the switch by the lobby's door.
  sign(p, 163, 20, 27, 13, "#2f8f63");
  stencil(p, "EXIT", 163 + (27 - stencilWidth("EXIT", 5.4)) / 2, 23.8, 5.4, "#ffffff", 0.2);
  // Walking pace: a red ring with a 5, km/h under it.
  p.ellipse(418, 43, 13.4, 13.4, "rgba(16,18,28,0.28)");
  p.ellipse(417, 41.6, 13, 13, "#d5282f");
  p.ellipse(417, 41.6, 9.6, 9.6, "#f7f6f1");
  stencil(p, "5", 417 - stencilWidth("5", 10.4) / 2, 36.4, 10.4, "#22262d", 0.2);
  p.box(405, 56.4, 24, 8, "#f7f6f1", 1.6);
  stencil(p, "KM/H", 417 - stencilWidth("KM/H", 4.2) / 2, 58.4, 4.2, "#22262d", 0.2);
  // Parking.
  sign(p, 1379, 22, 25, 25, "#2b62ae");
  stencil(p, "P", 1391.4 - stencilWidth("P", 13) / 2, 28, 13, "#ffffff", 0.2);
}

const WALK = "#8aa79b";
/** Everything painted on the garage floor, and what traffic has done to it. */
export function garageMarkings(p: Paint, width: number) {
  // On foot: from the lobby's door down to the warehouse door and along to the benches and bays.
  walkway(p, { x: 214, y: 114, w: 92, h: 334 }, WALK, WHITE, YARD, 1);
  walkway(p, { x: 24, y: 432, w: 950, h: 66 }, WALK, WHITE, YARD, 2);
  // Where the two meet the line opens.
  p.rect(218, 428, 84, 10, WALK);
  walker(p, 260, 300, 1.5, WHITE);
  walker(p, 120, 466, 1.5, WHITE);
  walker(p, 800, 466, 1.5, WHITE);

  parking(p, { x: 515, y: 130, w: 859, h: 154 }, [778, 1046], ["1", "2", "3"], YARD, "foot");
  parking(p, { x: 1060, y: 588, w: 464, h: 136 }, [1292], ["4", "5"], YARD, "head");
  // The big truck's place and the scooters': a line along the front, ticks between.
  paintedLine(p, 1000, 548, 400, 4, WHITE, YARD, 8);
  paintedLine(p, 780, 300, 600, 3, WHITE, YARD, 9);
  for (let i = 0; i <= 7; i++) p.rect(788 + i * 78, 300, 3, 14, rgba(WHITE, 0.85));
  hazard(p, 380, 284, 120, 8);
  // The lane: solid edges, a broken middle, arrows, the dock's keep-clear box.
  for (const y of [730, 912]) paintedLine(p, 24, y, width - 38, 5, YELLOW, YARD, 11);
  for (let x = 950; x < 1540; x += 52) p.rect(x, 785, 28, 3.6, rgba(WHITE, 0.7));
  roadArrow(p, 1170, 860, -1, YARD);
  roadArrow(p, 1440, 860, -1, YARD, true);
  const dock = GARAGE_BLOCKS[GARAGE_BLOCKS.length - 1]!;
  hatched(p, dock, YELLOW, YARD, 12);

  // Rubber: the lane both ways, and the turns off it.
  tyreTracks(p, straight(60, 1590, 862), 24, 9, 0.055);
  tyreTracks(
    p,
    (c, off) => {
      c.moveTo(1590, 806 + off);
      c.lineTo(1150, 806 + off);
      c.quadraticCurveTo(1030 - off, 806 + off, 1030 - off, 690);
      c.lineTo(1030 - off, 640);
      c.quadraticCurveTo(1030 - off, 564 - off, 1110, 564 - off);
      c.lineTo(1380, 564 - off);
    },
    15,
    6,
    0.05,
  );
  tyreTracks(
    p,
    (c, off) => {
      c.moveTo(1130, 820 + off);
      c.lineTo(760, 820 + off);
      c.quadraticCurveTo(648 - off, 820 + off, 648 - off, 700);
      c.lineTo(648 - off, 530);
    },
    22,
    6,
    0.045,
  );
  tyreTracks(
    p,
    (c, off) => {
      c.moveTo(1590, 778 + off * 0.5);
      c.quadraticCurveTo(1490 - off, 778 + off * 0.5, 1462 - off, 726);
    },
    18,
    6,
    0.045,
  );
  oilStain(p, 1300, 572, 26, 3);
  oilStain(p, 474, 306, 19, 5);
  oilStain(p, 700, 898, 24, 7);
  oilStain(p, 652, 640, 15, 9);
  oilStain(p, 120, 760, 17, 11);
  drain(p, width - 74, 744, 9, 162);
  for (const [x, y] of [
    [150, 560],
    [268, 560],
  ] as const)
    drain(p, x, y, 18, 18);
}
const straight = (x0: number, x1: number, y: number) => (c: PathPen, off: number) => {
  c.moveTo(x0, y + off);
  c.lineTo(x1, y + off);
};

// ---------------------------------------------------------------------------------------------
// The warehouse
// ---------------------------------------------------------------------------------------------

const HALL = "#b4b6b2";
const HALL_WALL = "#a9b7bb";
const HALL_BAND = "#3f6e6c";
const HALL_LINE = "#efe8d2";
const HALL_JOINTS: SlabGrid = { xs: [322, 566, 810, 1054, 1300], ys: [230, 436, 640, 764, 872] };

export const WAREHOUSE_SURFACE: RoomSurface = {
  floor(p, { size: { width, height } }, top) {
    concrete(p, { x: 0, y: top, w: width, h: height - top }, HALL, 9, HALL_JOINTS);
    // The forklift's way: down the right side and across to the pipes, polished dark by its tyres.
    p.rect(1306, 230, 106, 540, "rgba(38,40,58,0.05)");
    p.rect(120, 770, width - 134, 92, "rgba(38,40,58,0.05)");
    for (let x = 300; x < width - 200; x += 330)
      for (const y of [392, 700])
        floorLight(p, { x: x - 210, y: y - 110, w: 420, h: 220 }, "#fbfdff", 0.15, (c, k) =>
          blob(c, x, y, 80 + 120 * k, 36 + 56 * k, x + y, 12, 0.1),
        );
  },
  wall(p, { size }, wallBottom) {
    const { width } = size;
    blockwork(p, { x: 0, y: 0, w: width, h: wallBottom - 34 }, HALL_WALL, 5, 44, 15);
    p.rect(0, 0, width, 6, shade(HALL_WALL, -0.3));
    p.rect(0, 6, width, 1.2, shade(HALL_WALL, 0.16));
    cableTray(p, 14, 7.4, width - 28);
    kickBand(p, { x: 0, y: wallBottom - 34, w: width, h: 34 }, HALL_BAND, HALL_LINE, 6);
    p.rect(0, wallBottom, width, 12, SHADE);
    for (const side of ["left", "right", "bottom"] as const)
      wallTop(p, side, size, side === "bottom" ? 0 : wallBottom - 4, 14, HALL_BAND, HALL_LINE);
  },
};

/** What hangs on the warehouse's top wall between its boards: columns, a sprinkler pipe, first aid, the company's mark once. */
export function warehouseWallThings(p: Paint, columns: readonly number[]) {
  const foot = 98;
  for (const x of columns)
    wallColumn(p, x, 14, 4, foot, "#e3b32b", (box) => p.rect(box.x, box.y + 15, box.w, 18, "#2f62a6"));
  // First aid.
  sign(p, 560, 26, 60, 34, "#2f8f63");
  p.box(574, 32, 7, 22, "#ffffff", 1);
  p.box(566.5, 39.5, 22, 7, "#ffffff", 1);
  stencil(p, "AID", 594, 39, 8, "#ffffff", 0.2);
  // The company's mark on an enamel plate.
  p.box(823, 25.6, 56, 46, "rgba(16,18,28,0.26)", 4);
  p.box(822, 24, 56, 46, "#f6f5f0", 4);
  p.stroke(MARK_RED, 1.4, (c) => c.roundRect(825, 27, 50, 40, 2.4));
  paintParadiseMark(p, 850, 47, 27, MARK_RED, "#f6f5f0");
}

const AISLE = "#7fae9f";
/** Everything painted on the warehouse floor. */
export function warehouseMarkings(p: Paint) {
  const rows = [362, 562] as const;
  // Green walkways: two rows along the racks, one across, the lines open where they meet.
  walkway(p, { x: 780, y: 236, w: 60, h: 520 }, AISLE, YELLOW, HALL, 1);
  for (const [i, y] of rows.entries()) {
    walkway(p, { x: 340, y, w: 950, h: 60 }, AISLE, YELLOW, HALL, 3 + i);
    for (const ly of [y - 0.5, y + 55.5]) p.rect(784, ly, 52, 5, AISLE);
  }
  for (const y of rows) {
    walker(p, 420, y + 31, 1.4, WHITE);
    walker(p, 1200, y + 31, 1.4, WHITE);
  }
  // Rack places: a thin line round each, its letter and number at the near corner.
  ["A", "B", "C"].forEach((row, j) =>
    [352, 852].forEach((x, i) => {
      const y = 252 + j * 200;
      p.stroke(rgba(WHITE, 0.8), 2, (c) => c.rect(x, y, 416, 82));
      stencil(p, `${row}${i + 1}`, x + 6, y + 88, 14, rgba(WHITE, 0.95));
    }),
  );
  // The forklift's lane: broken edges, arrows, a box to keep clear at the dock.
  const lane = rgba(YELLOW, 0.95);
  for (let y = 236; y < 760; y += 46) for (const x of [1304, 1410]) p.rect(x, y, 4, 28, lane);
  for (let x = 124; x < 1300; x += 46) p.rect(x, 768, 28, 4, lane);
  for (let x = 124; x < 1450; x += 46) p.rect(x, 860, 28, 4, lane);
  roadArrow(p, 300, 816, 1, HALL);
  roadArrow(p, 1010, 816, 1, HALL);
  hatched(p, { x: 1470, y: 776, w: 92, h: 128 }, YELLOW, HALL, 5, 22);
  hazard(p, 1300, 966, 264, 9);
  // Its tyres: along the lane, and round the corner up the side.
  tyreTracks(p, straight(130, 1470, 818), 26, 7, 0.05);
  tyreTracks(
    p,
    (c, off) => {
      c.moveTo(1180, 806 + off);
      c.lineTo(1240, 806 + off);
      c.quadraticCurveTo(1358 + off, 806 + off, 1358 + off, 690);
      c.lineTo(1358 + off, 250);
    },
    24,
    7,
    0.05,
  );
  oilStain(p, 1330, 900, 18, 4);
  oilStain(p, 640, 838, 14, 8);
  drain(p, 200, 700, 18, 18);
  drain(p, 1200, 930, 18, 18);
}
