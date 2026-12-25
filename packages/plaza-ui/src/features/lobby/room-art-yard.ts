import { GARAGE_BLOCKS, type LobbyRoomDef } from "@plaza/contracts";
import { celShade } from "./cel";
import { MARK_RED, paintParadiseMark } from "./paradise-mark.ts";
import { rgba, shade, type Box, type Paint, type PathPen } from "./room-art-kit";
import { climbers } from "./prop-roof";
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
  wallTop,
  walkway,
  wear,
  type SlabGrid,
} from "./room-surface";

/**
 * The floors and walls of the two working halls: the garage yard and the warehouse. Same family
 * (sealed concrete, painted lines, steel and a painted lower band), each its own character: the
 * garage covered parking, open at the sides, with an asphalt lane outside, the warehouse
 * white blockwork, red panels over a dark, worn floor, green aisles between
 * lettered racks.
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

const YARD = "#a4a6a5";
const YARD_WALL = "#dfe2e0";
const YARD_BAND = "#8a9296";
/** The outside lane. */
const ASPHALT = "#5d6166";
/** Joints under the bay lines and along the lane, so no line lies beside a joint. */
const YARD_JOINTS: SlabGrid = { xs: [208, 412, 646, 910, 1176, 1410], ys: [300, 520, 735] };
const LANE = { y: 738, h: 172 } as const;

export const GARAGE_SURFACE: RoomSurface = {
  floor(p, { size: { width, height } }, top) {
    const area = { x: 0, y: top, w: width, h: height - top };
    concrete(p, area, YARD, 4, YARD_JOINTS);
    // The lane outside: dark asphalt from the yellow line on, worn a little paler where the wheels run.
    concrete(p, { x: 0, y: LANE.y, w: width, h: height - LANE.y }, ASPHALT, 17);
    p.rect(0, LANE.y, width, 2.4, "rgba(16,16,26,0.35)");
    p.rect(0, 834, width, 54, "rgba(255,255,255,0.03)");
    // Daylight from the open sides lies on the floor in front of them.
    if (!p.lampsOn)
      for (const { x, w, kind } of SPANS)
        if (kind === "open")
          floorLight(p, { x: x - 40, y: top, w: w + 60, h: 130 }, "#fffaf0", 0.42, (c, k) => {
            c.moveTo(x + 6, top + 6);
            c.lineTo(x + w - 6, top + 6);
            c.lineTo(x + w + 26 * k - 10, top + 30 + 88 * k);
            c.lineTo(x - 34 * k - 4, top + 30 + 88 * k);
            c.closePath();
          });
    // Daylight (or the street's lamps) through the open gate, over the floor in front of it.
    const day = !p.lampsOn;
    floorLight(p, { x: width - 520, y: 700, w: 520, h: 246 }, day ? "#fff9e8" : "#ffe9bd", day ? 0.3 : 0.2, (c, k) => {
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
    // White painted wall under a low concrete ceiling, a grey plinth.
    p.rect(0, 0, width, wallBottom, YARD_WALL);
    p.rect(0, 0, width, 11, "#9da2a4");
    p.rect(0, 9.4, width, 1.6, "#747b80");
    p.rect(0, 11, width, 5, "rgba(24,24,44,0.14)");
    kickBand(p, { x: 0, y: wallBottom - 26, w: width, h: 26 }, YARD_BAND, "#c9cdcc", 2);
    p.rect(0, wallBottom, width, 12, SHADE);
    for (const side of ["left", "right", "bottom"] as const)
      wallTop(p, side, size, side === "bottom" ? 0 : wallBottom - 4, 14, YARD_BAND, YELLOW);
  },
};

/** The long side of the parking, bay by bay: open to the day behind a white railing, or closed with green slats. */
const SPANS = [
  { x: 520, w: 240, kind: "open" },
  { x: 785, w: 230, kind: "slats" },
  { x: 1055, w: 310, kind: "open" },
] as const;

/** An open side: what is outside by day or night, the parapet, a white railing. */
function openSide(p: Paint, x: number, w: number, wallBottom: number) {
  const top = 14;
  const sill = wallBottom - 24;
  const day = !p.lampsOn;
  p.box(x - 8, 8, w + 16, wallBottom - 8, "#8d959b", 1);
  p.rect(x, top, w, sill - top, day ? "#dcecf4" : "#24304a");
  if (p.rich)
    p.clip(
      (c) => c.rect(x, top, w, sill - top),
      () => {
        // The street's far wall and the trees over it.
        p.rect(x, sill - 26, w, 26, day ? "#eef2f1" : "#3a4660");
        for (let i = 0; i * 26 < w + 26; i++) {
          const r = 13 + ((i * 7) % 6);
          p.ellipse(x + i * 26, sill - 27, r, r * 0.82, day ? "#7fae73" : "#2c4350");
          p.ellipse(x + i * 26 - 3, sill - 31, r * 0.66, r * 0.5, day ? "#9cc48a" : "#375363");
        }
        p.rect(x, sill - 14, w, 1.4, day ? "#cfd8d8" : "#2f3a52");
        p.rect(x, top, w, 5, "rgba(30,30,50,0.2)");
      },
    );
  // The railing: posts, two rails, the pales between.
  const white = "#fbfcfa";
  p.shape({ x, y: sill - 25, w, h: 25 }, white, (c) => {
    for (let v = x + 5; v < x + w - 3; v += 7.4) c.rect(v, sill - 22, 1.5, 22);
  });
  for (const y of [sill - 25, sill - 5]) {
    p.rect(x, y, w, 2.8, white);
    p.rect(x, y + 2, w, 0.9, "#b9c2c6");
  }
  // The parapet.
  p.rect(x - 4, sill, w + 8, wallBottom - sill, "#c3c8c7");
  p.rect(x - 4, sill, w + 8, 3, "#eceeec");
  p.rect(x - 4, wallBottom - 5, w + 8, 5, "#8a9296");
}
/** A closed bay: dark green slats in a white frame. */
function slatSide(p: Paint, x: number, w: number, wallBottom: number) {
  const top = 15;
  const h = wallBottom - 24 - top;
  p.box(x - 8, 8, w + 16, wallBottom - 8, "#d2d7d6", 1);
  const green = "#2f5a49";
  p.rect(x, top, w, h, green);
  if (p.rich) {
    p.shape({ x, y: top, w, h }, shade(green, 0.13), (c) => {
      for (let y = top + 1.6; y < top + h - 1; y += 5) c.rect(x, y, w, 1.5);
    });
    p.shape({ x, y: top, w, h }, shade(green, -0.16), (c) => {
      for (let y = top + 4; y < top + h - 1; y += 5) c.rect(x, y, w, 1.2);
    });
    p.rect(x, top, w, 4, "rgba(16,18,32,0.3)");
  }
  for (const k of [0, 1 / 3, 2 / 3, 1]) p.rect(x + k * (w - 4), top - 2, 4, h + 4, "#f1f3f1");
  p.rect(x, top - 2, w, 2.4, "#f1f3f1");
  p.rect(x, top + h, w, 2.4, "#f1f3f1");
}

/** What hangs on the garage's top wall: open sides and slats, a lamp, signs, the company's mark once. */
export function garageWallThings(p: Paint, wallBottom: number) {
  for (const { x, w, kind } of SPANS) (kind === "open" ? openSide : slatSide)(p, x, w, wallBottom);
  // The company's mark on a white plate over the slats.
  p.box(876, 24, 48, 38, "rgba(10,20,18,0.35)", 3);
  p.box(875, 22.6, 48, 38, "#f8f8f4", 3);
  paintParadiseMark(p, 899, 41.6, 27, MARK_RED, "#f8f8f4");
  // Climbing plants on the white wall.
  climbers(p, { x: 16, y: 20, w: 46, h: 70 }, 3);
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

const WALK = "#9caaa2";

/** A wheel stop: a low rubber block, black and yellow. */
function wheelStop(p: Paint, x: number, y: number, w: number, h: number) {
  p.contact(x + w / 2, y + h - 1, w * 0.8, 3, 0.3);
  p.box(x, y, w, h, "#24272d", 2);
  for (const k of [0.14, 0.58]) p.box(x + 1, y + h * k, w - 2, h * 0.24, YELLOW, 0.8);
}
/** A low barrier rail on posts, black and yellow. */
function barrier(p: Paint, x: number, floor: number, w: number) {
  p.contact(x + w / 2, floor, w * 0.52, 4, 0.26);
  for (const px of [x + 4, x + w / 2 - 2, x + w - 8]) p.box(px, floor - 22, 4, 23, "#33383f", 1);
  for (const y of [floor - 23, floor - 12]) hazard(p, x, y, w, 5);
}

/** Everything painted on the garage floor, and what traffic has done to it. */
export function garageMarkings(p: Paint, width: number) {
  // On foot: from the lobby's door over the lane, up past the bays and along to the warehouse.
  walkway(p, { x: 982, y: 556, w: 82, h: 176 }, WALK, WHITE, YARD, 1);
  walkway(p, { x: 892, y: 486, w: 82, h: 130 }, WALK, WHITE, YARD, 3);
  walkway(p, { x: 24, y: 432, w: 950, h: 66 }, WALK, WHITE, YARD, 2);
  // Where they meet the lines open.
  p.rect(896, 490, 74, 12, WALK);
  p.rect(966, 561, 24, 50, WALK);
  walker(p, 1023, 690, 1.5, WHITE);
  walker(p, 120, 466, 1.5, WHITE);
  walker(p, 800, 466, 1.5, WHITE);

  parking(p, { x: 515, y: 130, w: 859, h: 154 }, [778, 1046], ["1", "2", "3"], YARD, "foot");
  parking(p, { x: 1060, y: 588, w: 464, h: 136 }, [1292], ["4", "5"], YARD, "head");
  // The big truck's place and the scooters': a line along the front, ticks between.
  paintedLine(p, 1000, 548, 400, 4, WHITE, YARD, 8);
  paintedLine(p, 780, 300, 600, 3, WHITE, YARD, 9);
  for (let i = 0; i <= 7; i++) p.rect(788 + i * 78, 300, 3, 14, rgba(WHITE, 0.85));
  barrier(p, 380, 292, 120);
  // Where the wheels stop, at each car's nose.
  for (const [x, y] of [
    [763, 246],
    [1365, 246],
    [1279, 692],
    [1510, 692],
  ] as const)
    wheelStop(p, x, y, 7, 22);
  // The lane: solid edges, a broken middle, arrows, the dock's keep-clear box.
  for (const y of [730, 912]) paintedLine(p, 24, y, width - 38, 5, YELLOW, y < 800 ? YARD : ASPHALT, 11);
  for (let x = 950; x < 1540; x += 52) if (x < 950 || x > 1070) p.rect(x, 785, 28, 3.6, rgba(WHITE, 0.7));
  roadArrow(p, 1170, 860, -1, ASPHALT);
  roadArrow(p, 1440, 860, -1, ASPHALT, true);
  // Yellow stripes to walk over it.
  for (let y = 748; y < 902; y += 20) paintedLine(p, 986, y, 74, 10, YELLOW, ASPHALT, 23);
  const dock = GARAGE_BLOCKS[GARAGE_BLOCKS.length - 1]!;
  hatched(p, dock, YELLOW, ASPHALT, 12);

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

const HALL = "#94979a";
const HALL_WALL = "#eceeec";
const HALL_BAND = "#69747f";
const HALL_LINE = YELLOW;
const HALL_JOINTS: SlabGrid = { xs: [322, 566, 810, 1054, 1300], ys: [230, 436, 640, 764, 872] };

/** Daylight from the roof's long skylights: slanted strips of it on the floor, cut by their bars. */
function skylights(p: Paint) {
  for (const [x, y] of [
    [420, 116],
    [1080, 116],
    [130, 560],
    [1090, 900],
  ] as const)
    for (const row of [0, 1])
      for (let pane = 0; pane < 4; pane++) {
        const px = x + pane * 66 - row * 26;
        const py = y + row * 38;
        floorLight(p, { x: px, y: py, w: 90, h: 30 }, "#fff8e2", 0.34, (c, k) => {
          const d = (1 - k) * 5;
          c.moveTo(px + 20 + d, py + d);
          c.lineTo(px + 82 - d, py + d);
          c.lineTo(px + 62 - d, py + 28 - d);
          c.lineTo(px + d, py + 28 - d);
          c.closePath();
        });
      }
}

export const WAREHOUSE_SURFACE: RoomSurface = {
  floor(p, { size: { width, height } }, top) {
    concrete(p, { x: 0, y: top, w: width, h: height - top }, HALL, 9, HALL_JOINTS);
    // The forklift's way: down the right side and across to the pipes, polished dark by its tyres.
    p.rect(1306, 230, 106, 540, "rgba(30,31,44,0.14)");
    p.rect(120, 770, width - 134, 76, "rgba(30,31,44,0.14)");
    if (!p.lampsOn) skylights(p);
    for (let x = 300; x < width - 200; x += 330)
      for (const y of [392, 700])
        floorLight(p, { x: x - 210, y: y - 110, w: 420, h: 220 }, "#fbfdff", 0.1, (c, k) =>
          blob(c, x, y, 80 + 120 * k, 36 + 56 * k, x + y, 12, 0.1),
        );
  },
  wall(p, { size }, wallBottom) {
    const { width } = size;
    blockwork(p, { x: 0, y: 0, w: width, h: wallBottom - 34 }, HALL_WALL, 5, 44, 15);
    p.rect(0, 0, width, 7, "#59636d");
    // The edge of the roof, its long strips of skylight.
    for (let x = 60; x < width - 90; x += 160) {
      p.rect(x, 1.4, 96, 4, p.lampsOn ? "#7f95ab" : "#f4fbff");
      p.rect(x + 47, 1.4, 1.4, 4, "#59636d");
    }
    // White trusses between them.
    p.stroke("#e9eef1", 1.1, (c) => {
      for (let x = 156; x < width - 90; x += 160)
        for (let i = 0; i < 4; i++) {
          c.moveTo(x + 4 + i * 14, 6.4);
          c.lineTo(x + 11 + i * 14, 1);
          c.lineTo(x + 18 + i * 14, 6.4);
        }
    });
    // The fittings hall's end: red sheet under the windows.
    corrugated(p, { x: 1187, y: 7, w: width - 1187, h: wallBottom - 41 }, "#a8443a", 14, 126);
    cableTray(p, 14, 7.4, width - 28);
    kickBand(p, { x: 0, y: wallBottom - 34, w: width, h: 34 }, HALL_BAND, HALL_LINE, 6);
    p.rect(0, wallBottom, width, 12, SHADE);
    for (const side of ["left", "right", "bottom"] as const)
      wallTop(p, side, size, side === "bottom" ? 0 : wallBottom - 4, 14, HALL_BAND, HALL_LINE);
  },
};

/** What hangs on the warehouse's top wall between its boards: first aid, the company's mark once. */
export function warehouseWallThings(p: Paint) {
  // First aid.
  sign(p, 560, 26, 60, 34, "#2f8f63");
  p.box(574, 32, 7, 22, "#ffffff", 1);
  p.box(566.5, 39.5, 22, 7, "#ffffff", 1);
  stencil(p, "AID", 594, 39, 8, "#ffffff", 0.2);
  // The company's mark painted on the white wall, its name and a line under it.
  paintParadiseMark(p, 806, 38, 38, MARK_RED, "#eceeec");
  p.text?.("PARADISE PERKASA", 873, 32, 8.6, MARK_RED, { width: 84 });
  p.text?.("PIPES \u00b7 FLANGES \u00b7 FITTINGS", 873, 43, 5, "#5b6570", { width: 84 });
}

/** By the lobby's door: a blue helmet with the company's mark on a peg, a grey-blue work jacket with bright bands under it. */
export function helmetHook(p: Paint, x: number, y: number) {
  p.box(x - 12, y - 4, 24, 3.4, "#8a949d", 1);
  const cloth = "#66798c";
  const jacket = (c: PathPen) => {
    c.moveTo(x - 5, y + 11);
    c.lineTo(x + 5, y + 11);
    c.lineTo(x + 11, y + 18);
    c.lineTo(x + 8, y + 38);
    c.lineTo(x - 8, y + 38);
    c.lineTo(x - 11, y + 18);
    c.closePath();
  };
  p.shape({ x: x - 11, y: y + 10, w: 22, h: 28 }, cloth, jacket);
  p.clip(jacket, () => {
    p.rect(x + 5, y + 10, 8, 30, celShade(cloth, 0.26));
    for (const v of [21, 30]) {
      p.rect(x - 12, y + v, 24, 3.8, "#d8e34a");
      p.rect(x - 12, y + v + 1.3, 24, 1.2, "#f6f8f8");
    }
  });
  p.shape({ x: x - 10, y: y - 3, w: 20, h: 12 }, "#1b5fa9", (c) => {
    c.moveTo(x - 9, y + 8);
    c.bezierCurveTo(x - 9, y - 6, x + 9, y - 6, x + 9, y + 8);
    c.closePath();
  });
  p.shape({ x: x - 8, y: y - 2, w: 14, h: 10 }, "#2f86de", (c) => {
    c.moveTo(x - 8, y + 7);
    c.bezierCurveTo(x - 8, y - 4.6, x + 5, y - 4.6, x + 5.6, y + 7);
    c.closePath();
  });
  p.box(x - 11, y + 7, 22, 3, "#1f6fc4", 1.5);
  p.box(x - 4.2, y - 0.4, 8.4, 7.4, "#f6f5f0", 1.4);
  paintParadiseMark(p, x, y + 3.3, 5.6, MARK_RED, "#f6f5f0");
}

const AISLE = "#43906f";
/** Everything painted on the warehouse floor. */
export function warehouseMarkings(p: Paint) {
  const rows = [362, 562] as const;
  // Green painted aisles: two rows along the racks, one across, the lines open where they meet.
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
  for (let x = 124; x < 1450; x += 46) p.rect(x, 842, 28, 4, lane);
  // The crane's soft shade across the hall (crane.ts).
  for (const [y, h] of [
    [262, 42],
    [268, 30],
    [274, 18],
  ] as const)
    p.rect(14, y, 1572, h, "rgba(24,18,40,0.05)");
  roadArrow(p, 300, 808, 1, HALL);
  roadArrow(p, 1010, 808, 1, HALL);
  hatched(p, { x: 1470, y: 776, w: 92, h: 128 }, YELLOW, HALL, 5, 22);
  // The bay's green line beside the yellow, and daylight from its open end.
  paintedLine(p, 1300, 948, 84, 5, AISLE, HALL, 21);
  if (!p.lampsOn)
    floorLight(p, { x: 1330, y: 730, w: 256, h: 220 }, "#fff8e4", 0.42, (c, k) => {
      const reach = 60 + 190 * k;
      c.moveTo(1586, 772);
      c.lineTo(1586 - reach, 790 - 22 * k);
      c.lineTo(1586 - reach - 16, 896 + 22 * k);
      c.lineTo(1586, 908);
      c.closePath();
    });
  hazard(p, 1300, 966, 84, 9);
  // Its tyres: along the lane, and round the corner up the side.
  tyreTracks(p, straight(130, 1470, 810), 26, 7, 0.05);
  tyreTracks(
    p,
    (c, off) => {
      c.moveTo(1180, 798 + off);
      c.lineTo(1240, 798 + off);
      c.quadraticCurveTo(1358 + off, 798 + off, 1358 + off, 690);
      c.lineTo(1358 + off, 250);
    },
    24,
    7,
    0.05,
  );
  oilStain(p, 1330, 900, 18, 4);
  oilStain(p, 640, 826, 14, 8);
  drain(p, 200, 700, 18, 18);
  drain(p, 1200, 930, 18, 18);
}
