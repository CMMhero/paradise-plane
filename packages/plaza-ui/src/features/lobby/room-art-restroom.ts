import {
  privateRoom,
  RESTROOM_PLANS,
  SINK_COUNTER,
  STALL_DEPTH,
  WET_FLOOR,
  type LobbyRoomDef,
  type RestroomId,
  type RestroomPlan,
  type RoomObject,
  type StallBox,
} from "@plaza/contracts";
import { celShade } from "./cel";
import { CHROME, EDGE, glint, PLASTIC, rod, SEAM, slab } from "./prop-kit";
import { plant, shade, type Paint, type Palette } from "./room-art-kit";
import { steelBin } from "./prop-furniture";

/**
 * The restrooms' still art (contracts lobby-restrooms.ts): the stone counter with its basins, lit mirrors,
 * stall partitions with what stands in them, urinals between privacy panels, the dressing corner, the
 * changing table, signs. Doors, water, air and whoever is in there are live (world-restroom.ts).
 */

export type RestroomLook = { leaf: string; accent: string; sign: string };
export const RESTROOM_LOOKS: Readonly<Record<RestroomId, RestroomLook>> = {
  "restroom-men": { leaf: "#4d7f88", accent: "#3a656e", sign: "#2f6f8f" },
  "restroom-women": { leaf: "#b98672", accent: "#9a6a58", sign: "#a2546a" },
};
export const RESTROOM_PALETTES: Readonly<Record<RestroomId, Palette>> = {
  "restroom-men": { floorA: "#b4bfc2", floorB: "#a8b4b8", wall: "#c6d8da", wallTrim: "#5f7f86", window: "#dfeef2" },
  "restroom-women": { floorA: "#cdc1b6", floorB: "#c2b5a9", wall: "#ecd9cd", wallTrim: "#a57c6a", window: "#f4ece4" },
};

type Painter = (p: Paint, o: RoomObject) => void;

const CERAMIC = "#f6f7f5";
const STONE = "#d9d6cf";
/** Doors and side panels are this high; a panel at depth `y` shows its top at `y - PANEL_H`. */
export const PANEL_H = 84;
/** The door leaf of a stall: from pilaster to pilaster. */
export const leafOf = (box: StallBox) => ({ x: box.x + 8, w: box.w - 14 });

/** A basin set in the counter, its tap and a soap dispenser. */
function basin(p: Paint, x: number, y: number) {
  p.ellipse(x, y + 9, 17.5, 7.6, celShade(STONE, 0.24));
  p.ellipse(x, y + 8.4, 16.4, 6.8, CERAMIC);
  p.ellipse(x, y + 9.4, 12.6, 4.6, celShade(CERAMIC, 0.2));
  p.ellipse(x, y + 10.2, 9.8, 3, celShade(CERAMIC, 0.1));
  p.ellipse(x, y + 10, 1.7, 0.8, "#7f8b94");
  // The tap: a post, a spout towards us, a lever.
  p.box(x - 3.4, y + 0.4, 6.8, 2.2, celShade(CHROME, 0.3), 1);
  p.box(x - 1.7, y - 9, 3.4, 11, CHROME, 1.4);
  p.box(x - 1.7, y - 9, 1.1, 10, "#eef2f5", 0.8);
  p.box(x - 1.9, y - 10.4, 3.8, 6, celShade(CHROME, 0.14), 1.6);
  p.box(x - 1.3, y - 5.4, 2.6, 2.4, "#8b97a1", 1);
  // Soap.
  p.box(x + 19, y - 7, 6.6, 10.6, celShade("#8fd3cf", 0.3), 1.6);
  p.box(x + 19, y - 7, 5.2, 10.2, "#a5dfdb", 1.6);
  p.box(x + 21, y - 10.6, 2, 4, CHROME, 0.8);
  p.box(x + 18, y - 11, 5, 1.6, CHROME, 0.8);
}

/** The pantry's sink in its worktop, with a swan-neck tap. */
function kitchenSink(p: Paint) {
  p.box(546, 95.4, 68, 8, celShade(CHROME, 0.3), 2.4);
  p.box(546, 95.4, 67, 6.6, "#dfe5ea", 2.4);
  p.box(550, 97, 58, 5, "#6d7883", 1.8);
  p.box(550, 99.4, 58, 2.6, "#8a95a0", 1.6);
  p.ellipse(579, 100.6, 2, 0.8, "#3b434d");
  for (const [colour, width] of [
    [celShade(CHROME, 0.34), 3.2],
    ["#eef2f5", 1.6],
  ] as const)
    p.stroke(colour, width, (c) => {
      c.moveTo(580, 96);
      c.lineTo(580, 82);
      c.quadraticCurveTo(580, 76, 585, 76);
      c.quadraticCurveTo(590, 76, 590, 84);
    });
  p.box(573, 96.2, 5, 2, CHROME, 1);
}

/** The long stone counter on its cabinet. The basins in it are objects (`sink`). */
function counter(p: Paint, box: { x: number; y: number; w: number }, accent: string) {
  const { x, y, w } = box;
  p.shadow(x, y + 6, w, 46, 4);
  p.box(x + 4, y + 14, w - 8, 36, celShade(accent, 0.24), [0, 0, 2, 2]);
  const n = Math.max(2, Math.round(w / 60));
  const step = (w - 12) / n;
  for (let i = 0; i < n; i++) {
    p.box(x + 6 + i * step + 1, y + 20, step - 2, 26, celShade(accent, 0.36), 1.4);
    p.box(x + 6 + i * step + 1, y + 20, step - 3, 24.8, shade(accent, 0.03), 1.4);
    p.box(x + 6 + i * step + step / 2 - 6, y + 22.6, 12, 1.8, CHROME, 0.9);
  }
  p.rect(x + 6, y + 47, w - 12, 3, "rgba(20,18,30,0.55)");
  slab(p, x, y, w, 15, 4.4, STONE, 2.4);
  // Veins in the stone.
  p.stroke("rgba(120,112,104,0.26)", 0.8, (c) => {
    for (let i = 0; i < w / 44; i++) {
      const vx = x + 14 + i * 44;
      c.moveTo(vx, y + 1.4);
      c.quadraticCurveTo(vx + 9, y + 6, vx + 5, y + 13.6);
    }
  });
}

/** A frameless mirror with light behind it. The live reflection fills the same glass (`mirrorGlass`). */
export function litMirror(p: Paint, { x, y, w, h }: Pick<RoomObject, "x" | "y" | "w" | "h">) {
  p.box(x - 3, y - 3, w + 6, h + 4, "rgba(255,246,218,0.5)", 6);
  p.box(x - 0.6, y - 0.6, w + 1.2, h - 2.6, "#fff6dc", 4);
  p.box(x + 3, y + 3, w - 6, h - 8, "#8fa4ad", 2.4);
  const g = { x: x + 4, y: y + 4, w: w - 8, h: h - 10 };
  p.box(g.x, g.y, g.w, g.h, "#cadde2", 2);
  p.rect(g.x, g.y + g.h * 0.68, g.w, g.h * 0.32, "#b4c6cc");
  if (p.rich)
    for (let i = 0; i < Math.round(w / 120); i++) glint(p, g.x + 8 + i * 118, g.y, Math.min(90, g.w - 10), g.h, 0.2);
  p.glow(x + w / 2, y + h + 14, w * 0.5, "#fff0cc", 0.26, 0.5);
}

/** A side panel seen from the front: its cap running back to the wall, its front edge down to the floor. */
function partition(p: Paint, x: number, front: number, colour: string, back = STALL_DEPTH.back) {
  const top = front - PANEL_H;
  p.rect(x + 5, back, 5, front - back, "rgba(36,22,60,0.14)");
  p.box(x, back - PANEL_H, 5, front - back, shade(colour, 0.12), 0.8);
  p.box(x, top, 6, PANEL_H - 8, celShade(colour, 0.2), 0.8);
  p.box(x, top, 4.4, PANEL_H - 8, colour, 0.8);
  p.rect(x + 0.6, top, 0.9, PANEL_H - 9, EDGE);
  // A steel foot.
  p.box(x + 1, front - 8, 3, 8, "#8b97a1", 0.6);
}

/** What stands in a stall, closed lid and all: the bowl, a hose, paper on its holder, and a grab bar in the wide one. */
function stallInside(p: Paint, box: StallBox) {
  const cx = box.x + box.w / 2 + (box.wide ? 8 : 1);
  const right = box.x + box.w - 10;
  // The flush plate on the tiles.
  p.box(cx - 7, 56, 14, 8.6, celShade(CHROME, 0.26), 1.6);
  p.box(cx - 7, 56, 13.2, 7.8, "#dfe5ea", 1.6);
  p.ellipse(cx - 2.6, 59.8, 2.6, 2.6, celShade(CHROME, 0.12));
  p.ellipse(cx + 3.6, 59.8, 1.8, 1.8, celShade(CHROME, 0.12));
  // Tank and closed lid.
  p.contact(cx, 162, 17, 5, 0.3);
  p.box(cx - 15, 76, 30, 28, celShade(CERAMIC, 0.24), 3);
  p.box(cx - 15, 76, 28.4, 26, shade(CERAMIC, -0.02), 3);
  p.box(cx - 16.4, 73, 32.8, 6, CERAMIC, 2);
  p.box(cx - 11, 104, 22, 20, celShade(CERAMIC, 0.2), 2);
  p.box(cx - 12, 134, 24, 28, celShade(CERAMIC, 0.26), [4, 4, 10, 10]);
  p.ellipse(cx, 133.6, 15.4, 16.6, celShade(CERAMIC, 0.2));
  p.ellipse(cx, 131.6, 15.4, 16.4, CERAMIC);
  p.ellipse(cx, 131.4, 12.4, 13.4, shade(CERAMIC, -0.035));
  // The spray hose on its hook, a loop down the wall.
  p.box(right - 4, 74, 5, 4, CHROME, 1);
  p.stroke("#9aa6af", 1.8, (c) => {
    c.moveTo(right - 1, 78);
    c.bezierCurveTo(right + 1, 100, right - 13, 106, right - 10, 88);
  });
  p.box(right - 12.4, 81, 4.4, 8, "#e9edf0", 1.4);
  // Paper on its holder, on the left.
  const left = box.x + 9;
  p.box(left, 82, 10, 9, celShade("#faf8f2", 0.2), 3);
  p.box(left, 82, 8.4, 8.4, "#fdfcf8", 3);
  p.box(left + 1.4, 88, 6, 8, "#fbf9f3", 0.6);
  p.box(left - 0.6, 80, 11.4, 2.4, CHROME, 1);
  if (!box.wide) return;
  // The wide stall: a bar along the wall and one down the side, and its sign.
  rod(p, box.x + 26, 92, box.x + 44, 92, 3, CHROME);
  rod(p, right - 20, 62, right - 20, 92, 3, CHROME);
  rod(p, right - 20, 92, right - 4, 92, 3, CHROME);
}

/** The stalls: floor shade, insides, panels, pilasters and the rail over the doors with a number each. */
function paintStalls(p: Paint, boxes: readonly StallBox[], look: RestroomLook) {
  const { front } = STALL_DEPTH;
  const first = boxes[0]!;
  const last = boxes[boxes.length - 1]!;
  const x1 = last.x + last.w;
  p.rect(first.x, STALL_DEPTH.back, x1 - first.x, front - STALL_DEPTH.back, "rgba(36,22,60,0.13)");
  for (const box of boxes) stallInside(p, box);
  for (const box of boxes) partition(p, box.x, front, look.leaf);
  partition(p, x1 - 5, front, look.leaf);
  // The rail along the top of the fronts.
  const rail = front - PANEL_H - 6;
  p.box(first.x - 1, rail + 1.4, x1 - first.x + 2, 6, "rgba(36,22,60,0.24)", 1);
  p.box(first.x - 1, rail, x1 - first.x + 2, 5.4, celShade(CHROME, 0.22), 1);
  p.box(first.x - 1, rail, x1 - first.x + 2, 3, "#dde3e8", 1);
  p.rect(first.x, front + 1, x1 - first.x, 5, "rgba(36,22,60,0.12)");
}

const urinal: Painter = (p, o) => {
  const x = o.x + o.w / 2;
  // The sensor plate over it.
  p.box(x - 5, 40, 10, 7, celShade(CHROME, 0.24), 1.4);
  p.box(x - 5, 40, 9.2, 6.2, "#dfe5ea", 1.4);
  p.ellipse(x, 43, 1.5, 1.5, "#2b3038");
  p.shadow(x - 14, 52, 28, 50, 3);
  p.box(x - 14, 52, 28, 50, celShade(CERAMIC, 0.24), [9, 9, 12, 12]);
  p.box(x - 14, 52, 26, 48.6, CERAMIC, [9, 9, 12, 12]);
  p.box(x - 9, 59, 18, 33, celShade(CERAMIC, 0.26), [8, 8, 7, 7]);
  p.box(x - 9, 61, 16.4, 31, celShade(CERAMIC, 0.14), [8, 8, 7, 7]);
  p.box(x - 12, 88, 24, 9, shade(CERAMIC, 0.01), 4);
  p.rect(x - 9, 53, 14, 0.9, "rgba(255,255,255,0.8)");
  p.ellipse(x, 89.4, 3, 1, "#a3aeb6");
};

function paintUrinals(p: Paint, xs: readonly number[], look: RestroomLook) {
  if (xs.length === 0) return;
  const half = (xs[1]! - xs[0]!) / 2;
  // Privacy panels: out from the wall, clear of the floor.
  for (const x of [xs[0]! - half, ...xs.map((one) => one + half)]) {
    p.rect(x + 3, 98, 5, 34, "rgba(36,22,60,0.13)");
    p.box(x - 2.5, 34, 5, 34, shade(look.leaf, 0.12), 0.8);
    p.box(x - 2.5, 66, 6, 58, celShade(look.leaf, 0.2), [0, 0, 2, 2]);
    p.box(x - 2.5, 66, 4.4, 57, look.leaf, [0, 0, 2, 2]);
    p.rect(x - 2, 66, 0.9, 55, EDGE);
  }
}

/** The dressing corner: a slim shelf, tissues, a tray of brushes, a little plant. Its mirror is an object. */
function paintVanity(p: Paint, plan: RestroomPlan, look: RestroomLook) {
  const { vanity } = plan;
  if (!vanity) return;
  const { x, w } = vanity;
  counter(p, { x, y: SINK_COUNTER.y, w }, look.accent);
  p.box(x + 10, 82, 20, 9, celShade("#e9e2d6", 0.24), 1.6);
  p.box(x + 10, 82, 19, 7.6, "#f3ede2", 1.6);
  p.shape({ x: x + 15, y: 75, w: 10, h: 8 }, "#ffffff", (c) => {
    c.moveTo(x + 15, 83);
    c.quadraticCurveTo(x + 17, 74, x + 21, 77);
    c.quadraticCurveTo(x + 24, 78, x + 25, 83);
    c.closePath();
  });
  p.box(x + w - 34, 84, 24, 7, celShade("#caa25a", 0.2), 3);
  p.box(x + w - 34, 84, 23, 5.6, "#dcb978", 3);
  for (const [dx, colour] of [
    [6, "#c8586a"],
    [12, "#7b8fc4"],
    [18, "#e6b14e"],
  ] as const) {
    p.box(x + w - 34 + dx, 77, 2.6, 9, colour, 1);
    p.box(x + w - 34 + dx - 0.4, 74.6, 3.4, 3.4, "#5b4636", 1.4);
  }
}

/** A sign plate on the wall: a panel of glass with two lines of words. */
function plate(p: Paint, x: number, y: number, w: number, h: number, colour: string, lines: readonly string[]) {
  p.shadow(x, y, w, h, 2);
  p.box(x, y, w, h, celShade(colour, 0.26), 2.4);
  p.box(x, y, w - 1, h - 1.2, colour, 2.4);
  p.rect(x + 2, y + 0.6, w - 5, 0.8, "rgba(255,255,255,0.4)");
  const step = (h - 3) / lines.length;
  lines.forEach((line, i) =>
    p.text?.(line, x + w / 2, y + 1.4 + step * (i + 0.5), Math.min(6, step * 0.82), "#ffffff", {
      spacing: 0.3,
      width: w - 6,
    }),
  );
}

/** A person in a round-headed sign, trousers or a skirt: the picture every restroom door has. */
export function personSign(p: Paint, cx: number, top: number, h: number, colour: string, skirt: boolean) {
  const u = h / 22;
  p.ellipse(cx, top + 3 * u, 3 * u, 3 * u, colour);
  if (skirt)
    p.shape({ x: cx - 6 * u, y: top + 7 * u, w: 12 * u, h: 10 * u }, colour, (c) => {
      c.moveTo(cx - 2.6 * u, top + 7 * u);
      c.lineTo(cx + 2.6 * u, top + 7 * u);
      c.lineTo(cx + 6 * u, top + 16 * u);
      c.lineTo(cx - 6 * u, top + 16 * u);
      c.closePath();
    });
  else p.box(cx - 4 * u, top + 7 * u, 8 * u, 9 * u, colour, 2 * u);
  p.box(cx - 2.9 * u, top + 14 * u, 2.4 * u, 8 * u, colour, u);
  p.box(cx + 0.5 * u, top + 14 * u, 2.4 * u, 8 * u, colour, u);
}

/** A flag sign standing out from the lobby's right wall over a restroom's door. */
export function restroomFlag(p: Paint, right: number, y: number, room: RestroomId) {
  const { sign } = RESTROOM_LOOKS[room];
  const w = 34;
  const x = right - w - 6;
  p.shadow(x, y, w, 40, 6);
  p.box(right - 8, y + 8, 9, 3, celShade(CHROME, 0.2), 1);
  p.box(right - 8, y + 28, 9, 3, celShade(CHROME, 0.2), 1);
  p.box(x, y, w, 40, celShade(sign, 0.28), 3);
  p.box(x, y, w - 1.4, 38.4, sign, 3);
  p.rect(x + 3, y + 0.8, w - 8, 0.9, "rgba(255,255,255,0.45)");
  personSign(p, x + w / 2 - 0.6, y + 5, 21, "#ffffff", room === "restroom-women");
  p.text?.(room === "restroom-women" ? "WOMEN" : "MEN", x + w / 2 - 0.6, y + 32.6, 5.6, "#ffffff", {
    spacing: 0.4,
    width: w - 6,
  });
}

function wetFloor(p: Paint) {
  const { x, y, rx, ry } = WET_FLOOR;
  p.shape({ x: x - rx, y: y - ry, w: rx * 2, h: ry * 2 }, "rgba(222,240,247,0.4)", (c) => {
    c.moveTo(x - rx, y + 2);
    c.bezierCurveTo(x - rx, y - ry, x - 18, y - ry * 0.8, x + 4, y - ry);
    c.bezierCurveTo(x + 34, y - ry * 1.1, x + rx, y - ry * 0.4, x + rx, y + 3);
    c.bezierCurveTo(x + rx, y + ry, x + 22, y + ry * 0.7, x - 6, y + ry);
    c.bezierCurveTo(x - 34, y + ry * 1.1, x - rx, y + ry * 0.6, x - rx, y + 2);
    c.closePath();
  });
  p.stroke("rgba(255,255,255,0.75)", 1.6, (c) => {
    c.moveTo(x - 34, y - 8);
    c.quadraticCurveTo(x - 20, y - 13, x - 4, y - 12);
    c.moveTo(x + 20, y + 9);
    c.quadraticCurveTo(x + 32, y + 8, x + 40, y + 2);
  });
  // The folding sign beside it.
  const sx = x + rx + 14;
  const top = y - 30;
  p.contact(sx, y + 7, 15, 4, 0.3);
  p.shape({ x: sx - 13, y: top, w: 28, h: 38 }, celShade("#f3c935", 0.34), (c) => {
    c.moveTo(sx - 5, top + 1);
    c.lineTo(sx + 8, top + 1);
    c.lineTo(sx + 15, top + 35);
    c.lineTo(sx - 9, top + 35);
    c.closePath();
  });
  p.shape({ x: sx - 13, y: top, w: 24, h: 38 }, "#f6d045", (c) => {
    c.moveTo(sx - 6.5, top);
    c.lineTo(sx + 5.5, top);
    c.lineTo(sx + 11, top + 37);
    c.lineTo(sx - 13, top + 37);
    c.closePath();
  });
  p.box(sx - 4, top + 2.4, 7, 2.2, "#3a3222", 1);
  p.text?.("WET", sx - 0.8, top + 26, 5.2, "#3a3222", { spacing: 0.2, width: 17 });
  p.text?.("FLOOR", sx - 0.9, top + 32, 4.8, "#3a3222", { spacing: 0.1, width: 20 });
  // Somebody leaning back a little too far.
  p.ellipse(sx + 2.2, top + 9.2, 2, 2, "#3a3222");
  p.stroke("#3a3222", 1.7, (c) => {
    c.moveTo(sx + 1, top + 12);
    c.lineTo(sx - 2.6, top + 17);
    c.lineTo(sx - 5.6, top + 20.6);
    c.moveTo(sx - 2.6, top + 17);
    c.lineTo(sx + 2.6, top + 20.6);
    c.moveTo(sx, top + 13.4);
    c.lineTo(sx + 5, top + 14.4);
  });
}

function drain(p: Paint, x: number, y: number) {
  p.box(x - 9, y - 6, 18, 12, "#8f9aa2", 1.6);
  p.box(x - 7.6, y - 4.8, 15.2, 9.6, "#c4ccd2", 1.2);
  p.stroke("rgba(50,58,66,0.75)", 1.2, (c) => {
    for (let i = 0; i < 4; i++) {
      c.moveTo(x - 5.4 + i * 3.6, y - 3);
      c.lineTo(x - 5.4 + i * 3.6, y + 3);
    }
  });
}

export function paintRestroom(p: Paint, room: LobbyRoomDef) {
  if (!privateRoom(room.id)) return;
  const id = room.id as RestroomId;
  const plan = RESTROOM_PLANS[id];
  const look = RESTROOM_LOOKS[id];
  const { width, height } = room.size;
  counter(p, SINK_COUNTER, look.accent);
  paintUrinals(p, plan.urinals, look);
  paintVanity(p, plan, look);
  paintStalls(p, plan.stalls, look);
  // Signs: the rule of the house by the towels, the wide stall's picture on its door frame.
  plate(p, 324, 14, 84, 20, look.sign, ["PLEASE KEEP IT CLEAN", "Thank you!"]);
  steelBin(p, 424, 158);
  wetFloor(p);
  drain(p, 250, 214);
  drain(p, plan.stalls[0]!.x + 40, 244);
  plant(p, width - 60, height - 44);
  // The ceiling lights: even and soft.
  for (let x = 190; x < width - 80; x += 260) p.glow(x, 250, 170, "#fff7e6", 0.2, 0.6);
}

// ---------------------------------------------------------------------------------------------
// Objects, by `bind`
// ---------------------------------------------------------------------------------------------

const handdryer: Painter = (p, { x, y, w, h }) => {
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(PLASTIC, 0.26), [5, 5, 3, 3]);
  p.box(x, y, w - 1.8, h - 1.6, "#f1f4f6", [5, 5, 3, 3]);
  p.rect(x + 4, y + 0.8, w - 10, 0.9, "#ffffff");
  p.box(x + 4, y + h - 9, w - 9, 5.4, "#4a525b", 2);
  p.box(x + 6, y + h - 7.6, w - 13, 2, "#20252b", 1);
  p.box(x + 8, y + 7, w - 17, 5, celShade(PLASTIC, 0.12), 1.6);
  p.text?.("AIR", x + w / 2 - 1, y + 9.6, 3.8, "#5a6670", { spacing: 0.4 });
};
const papertowel: Painter = (p, { x, y, w, h }) => {
  p.shadow(x, y, w, h - 4, 3);
  p.box(x, y, w, h - 4, celShade(CHROME, 0.26), 2.4);
  p.box(x, y, w - 1.4, h - 5.4, "#d8dfe5", 2.4);
  p.rect(x + 2, y + 0.8, w - 6, 0.9, "#ffffff");
  p.box(x + 4, y + 5, w - 9.6, 12, "rgba(60,74,86,0.22)", 1.4);
  p.box(x + 6, y + h - 8, w - 12, 3.4, "#5b6670", 1);
};
const changingtable: Painter = (p, { x, y, w, h }) => {
  // Folded up against the wall: a rounded shell, a strap, the picture and the words.
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade("#dfe7ea", 0.24), 6);
  p.box(x, y, w - 1.8, h - 1.8, "#eaf0f2", 6);
  p.rect(x + 6, y + 1, w - 14, 0.9, "#ffffff");
  p.stroke(SEAM, 0.9, (c) => c.roundRect(x + 5, y + 5, w - 11.6, h - 11.6, 4));
  p.ellipse(x + 20, y + 17, 5, 5, "#5f8fb0");
  p.box(x + 13.6, y + 23, 13, 7, "#5f8fb0", 3.4);
  p.box(x + 12, y + 31.4, 17, 2, "#5f8fb0", 1);
  p.text?.("BABY", x + 46, y + 18, 5.4, "#48708c", { spacing: 0.2, width: 30 });
  p.text?.("CHANGING", x + 46, y + 25.4, 5, "#48708c", { width: 32 });
  p.box(x + w / 2 - 7, y + h - 5.4, 14, 3, celShade("#dfe7ea", 0.4), 1.4);
};

export const RESTROOM_ART: Record<string, Painter> = {
  handdryer,
  papertowel,
  changingtable,
  urinal,
  sink: (p, { x, w, id }) => (id === "sink" ? kitchenSink(p) : basin(p, x + w / 2, SINK_COUNTER.y + 1)),
  // Painted with the stalls; what moves is live.
  stalldoor: () => {},
  bathduck: () => {},
};
