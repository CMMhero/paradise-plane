import type { RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { shade, type Fill, type Paint } from "./room-art-kit";

/**
 * Still art of the office kit (v2.35), painted once with the room and spread into
 * room-art-props.ts's painters by `bind`. Whatever moves (a dispenser's push plate and its gel, the
 * first aid cabinet's door, the jar's lid and candies, the copier's light bar and page, the filing
 * cabinet's drawers) is drawn live by world-office-kit.ts inside the same box, so these paint the
 * parts that never move: bodies, recesses, trays, shadows. The geometry both sides share is
 * exported here, relative to the object's corner.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const v = (...stops: string[]): Fill => ({ v: stops });
const white = (a: number) => `rgba(255,255,255,${a})`;
const dark = (a: number) => `rgba(20,16,28,${a})`;
const METAL = v("#eef1f3", "#b9c0c6", "#848d95");

/** The dispenser head, centred at the top of a sanitizer (wall or stand). */
export const DISPENSER = { w: 14, h: 20 } as const;
/** Its gel window, push plate and nozzle, relative to the head's corner. */
export const GEL_WINDOW = { x: 3.5, y: 4, w: 7, h: 8 } as const;
export const PUSH_PLATE = { x: 2, y: 14.5, w: 10, h: 4 } as const;
export const NOZZLE = { x: 7, y: 20 } as const;
/** The dispenser head's corner in room units. */
export const dispenserAt = (o: Pick<RoomObject, "x" | "y" | "w">) => ({ x: o.x + (o.w - DISPENSER.w) / 2, y: o.y });

/** The first aid cabinet's opening (the door covers it, hinged on the left). */
export const AID_OPENING = { x: 2, y: 2, w: 22, h: 20 } as const;
/** The candy jar's glass, below the lid. */
export const JAR_GLASS = { x: 1, y: 5, w: 12, h: 13 } as const;
/** The copier is designed 56 by 50 and scaled to its box; these are in design units. */
export const COPIER = {
  w: 56,
  h: 50,
  glass: { x: 7, y: 9.5, w: 42, h: 7.5 },
  slot: { x: 9, y: 24, w: 28, h: 2 },
  page: { x: 11, w: 24, len: 15 },
  led: { x: 49.5, y: 32 },
  display: { x: 39.5, y: 21.5, w: 11, h: 5 },
} as const;
/** The filing cabinet's three drawer bays (y and height), inset `x` from each side. */
export const CABINET_BAYS = { x: 3, ys: [7, 23, 39], h: 14 } as const;

// ---------------------------------------------------------------------------------------------
// Hand sanitizer
// ---------------------------------------------------------------------------------------------

/** The dispenser head: a white rounded body, a recess for the gel window, the nozzle under it. */
function dispenserHead(p: Paint, x: number, y: number) {
  const { w, h } = DISPENSER;
  p.box(x, y, w, h - 1, v("#ffffff", "#eef1f4", "#d3d9df"), [4, 4, 3, 3]);
  // A soft band where the push plate sits.
  p.box(x + 1, y + 13.5, w - 2, 5.5, v("#dfe4e9", "#c7ced5"), 2);
  // The window's dark frame (the gel inside is live).
  p.box(x + GEL_WINDOW.x - 0.8, y + GEL_WINDOW.y - 0.8, GEL_WINDOW.w + 1.6, GEL_WINDOW.h + 1.6, "#9aa6b2", 1.6);
  p.box(x + GEL_WINDOW.x, y + GEL_WINDOW.y, GEL_WINDOW.w, GEL_WINDOW.h, v("#e9f4f2", "#cfe1de"), 1.2);
  // A little green leaf logo above the window.
  p.ellipse(x + w / 2, y + 2.2, 1.6, 0.9, "#4caf7d");
  // The nozzle.
  p.box(x + NOZZLE.x - 1.2, y + h - 1.5, 2.4, 2, "#8a96a2", 0.8);
  if (p.rich) p.box(x + 1.5, y + 0.8, w - 3, 2, v(white(0.7), white(0)), 3);
}

const sanitizerWall: Painter = (p, o) => {
  const { x, y } = dispenserAt(o);
  p.shadow(x, y, DISPENSER.w, DISPENSER.h, 2.5);
  // The wall bracket behind it.
  p.box(x + 2, y - 1, DISPENSER.w - 4, DISPENSER.h + 3, "#aab3bc", 2);
  dispenserHead(p, x, y);
  // A small sign under it.
  p.box(x + 1.5, o.y + o.h - 4.5, DISPENSER.w - 3, 4, v("#2f9e6e", "#237a55"), 1);
  p.box(x + 4, o.y + o.h - 3, DISPENSER.w - 8, 1, white(0.8), 0.5);
};

const sanitizerStand: Painter = (p, o) => {
  const cx = o.x + o.w / 2;
  const { x, y } = dispenserAt(o);
  const foot = o.y + o.h;
  p.contact(cx, foot - 1.5, o.w * 0.6, 2.6, 0.32);
  // The weighted round base and the pole.
  p.ellipse(cx, foot - 2.5, o.w * 0.46, 2.6, v("#6f7880", "#454c53"));
  p.ellipse(cx, foot - 3.2, o.w * 0.38, 1.6, white(0.25));
  p.box(
    cx - 1.3,
    y + DISPENSER.h - 2,
    2.6,
    foot - 3 - (y + DISPENSER.h - 2),
    { h: ["#7d868e", "#e9edf0", "#8f989f"] },
    1.3,
  );
  // The drip tray on the pole, under the nozzle.
  p.box(cx - 5, y + DISPENSER.h + 4, 10, 2.4, METAL, 1.2);
  p.box(cx - 4, y + DISPENSER.h + 4.2, 8, 0.8, dark(0.25), 0.4);
  // A sign half way down the pole.
  p.box(cx - 5.5, y + DISPENSER.h + 10, 11, 7, v("#2f9e6e", "#237a55"), 1.5);
  p.box(cx - 3.5, y + DISPENSER.h + 12.6, 7, 1, white(0.85), 0.5);
  p.box(cx - 2.5, y + DISPENSER.h + 14.2, 5, 0.8, white(0.6), 0.4);
  dispenserHead(p, x, y);
};

// ---------------------------------------------------------------------------------------------
// First aid kit
// ---------------------------------------------------------------------------------------------

/** The wall cabinet's carcass and what is inside it; the door over it is live. */
const firstAid: Painter = (p, { x, y, w, h }) => {
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade("#f4f4ef", 0.3), 2.4);
  p.box(x, y, w - 1.2, h - 1.4, "#f4f4ef", 2.4);
  p.rect(x + 2, y + 0.5, w - 5, 0.8, "#ffffff");
  const { x: ox, y: oy, w: ow, h: oh } = AID_OPENING;
  p.box(x + ox, y + oy, ow, oh, v("#d9dde0", "#eef0f2"), 1.5);
  // Two shelves: a box of plasters and a bandage roll; a bottle and a pair of scissors.
  p.box(x + ox + 1, y + oy + 9, ow - 2, 1.2, "#b9bfc5", 0.5);
  p.box(x + ox + 2, y + oy + 2.5, 7, 6.2, v("#ffd8b0", "#efb98a"), 1);
  p.box(x + ox + 2.6, y + oy + 4.4, 5.8, 1.6, "#ffffff", 0.6);
  p.ellipse(x + ox + 14, y + oy + 6.2, 3.8, 2.6, v("#ffffff", "#e2e2dc"));
  p.ellipse(x + ox + 14, y + oy + 6.2, 1.2, 1, "#cfcfc8");
  p.box(x + ox + 3, y + oy + 12, 4.2, 7, v("#7fb7e6", "#4f8fc6"), 1.4);
  p.box(x + ox + 3.6, y + oy + 11, 3, 1.6, "#ffffff", 0.6);
  p.ellipse(x + ox + 13, y + oy + 16.5, 1.6, 1.6, "#e5484d");
  p.ellipse(x + ox + 16.4, y + oy + 16.5, 1.6, 1.6, "#e5484d");
  p.box(x + ox + 13.5, y + oy + 12.5, 1.2, 3.5, "#9aa3ab", 0.5);
  p.box(x + ox + 15, y + oy + 12.5, 1.2, 3.5, "#9aa3ab", 0.5);
};

// ---------------------------------------------------------------------------------------------
// Candy jar
// ---------------------------------------------------------------------------------------------

/** The jar's shadow, its glass seen from behind and its rim; candies, gloss and lid are live. */
const candyJar: Painter = (p, { x, y, w, h }) => {
  p.contact(x + w / 2, y + h - 0.6, w * 0.55, 2.2, 0.3);
  const { x: gx, y: gy, w: gw, h: gh } = JAR_GLASS;
  p.box(x + gx, y + gy, gw, gh, v("rgba(214,236,246,0.55)", "rgba(180,214,230,0.5)"), [3, 3, 4, 4]);
  // The neck under the lid and the base's thicker glass.
  p.box(x + gx + 2, y + gy - 1, gw - 4, 2, "rgba(190,220,234,0.7)", 1);
  p.box(x + gx + 0.6, y + gy + gh - 1.6, gw - 1.2, 1.6, "rgba(160,196,214,0.55)", 1);
};

// ---------------------------------------------------------------------------------------------
// Copier
// ---------------------------------------------------------------------------------------------

/** The copier, drawn in its 56 by 50 design box scaled to the object. */
const printer: Painter = (p, o) => {
  const sx = o.w / COPIER.w;
  const sy = o.h / COPIER.h;
  const X = (u: number) => o.x + u * sx;
  const Y = (u: number) => o.y + u * sy;
  const B = (u: number, w: number, t: number, h: number, fill: Fill, r = 1.5) =>
    p.box(X(u), Y(t), w * sx, h * sy, fill, r);
  const body = "#e9edf0";
  p.contact(X(28), Y(49), 27 * sx, 4 * sy, 0.32);
  // The feeder standing up at the back with its paper.
  B(11, 34, -1, 11, celShade("#7f8a95", 0.24), 1.6);
  B(14, 28, -3, 11, "#d9d6cd", 0.6);
  B(14, 27, -3, 11, "#ffffff", 0.6);
  B(12, 32, 5, 4, "#7f8a95", 1);
  // The lid from above: smoked glass in a white rim (the light bar sweeps under it).
  B(0, 56, 7, 15, celShade(body, 0.2), 3);
  B(0, 56, 7, 12.4, shade(body, 0.04), 3);
  p.rect(X(3), Y(7.6), 50 * sx, 0.9, white(0.8));
  const g = COPIER.glass;
  B(g.x - 1, g.w + 2, g.y - 0.8, g.h + 1.6, celShade("#59636e", 0.3), 1.4);
  B(g.x, g.w, g.y, g.h, "#36404b", 1);
  if (p.rich)
    p.stroke(white(0.3), 1.2, (c) => {
      c.moveTo(X(g.x + 9), Y(g.y + 1));
      c.lineTo(X(g.x + 5), Y(g.y + g.h - 1));
      c.moveTo(X(g.x + 13), Y(g.y + 1));
      c.lineTo(X(g.x + 9), Y(g.y + g.h - 1));
    });
  // The front: a dark waist with the paper slot, then two drawers on castors.
  B(1, 54, 19, 28, celShade(body, 0.3), 2);
  B(1, 52, 19, 27, body, 2);
  B(1, 54, 19, 1.6, dark(0.2), 0.4);
  const s = COPIER.slot;
  B(s.x - 2, s.w + 4, s.y - 2, s.h + 7, celShade("#59636e", 0.2), 1.4);
  B(s.x, s.w, s.y, s.h, "#1f252c", 0.8);
  B(s.x - 2, s.w + 4, s.y + 4, 2.6, "#8d98a3", 1);
  const d = COPIER.display;
  B(d.x - 1.4, d.w + 2.8, d.y - 1.4, d.h + 2.8, celShade("#59636e", 0.3), 1.4);
  B(d.x, d.w, d.y, d.h, "#1c2a24", 0.8);
  for (let i = 0; i < 3; i++) B(39.5 + i * 3.8, 2.8, 29, 2.2, ["#8d98a3", "#8d98a3", "#35a878"][i]!, 1);
  for (const t of [33.4, 40.4]) {
    B(3.4, 48, t, 6.2, celShade(body, 0.18), 1.2);
    B(3.4, 47.2, t, 5.2, shade(body, 0.02), 1.2);
    B(21, 14, t + 1.6, 1.8, celShade("#8d98a3", 0.2), 0.9);
  }
  for (const u of [5, 47]) B(u, 4, 46.6, 3, "#24272c", 1.2);
};

// ---------------------------------------------------------------------------------------------
// Filing cabinet
// ---------------------------------------------------------------------------------------------

/** A steel cabinet with three dark drawer bays; the drawers in them are live. */
const fileCabinet: Painter = (p, { x, y, w, h }) => {
  const body = "#b8bfb4";
  p.contact(x + w / 2, y + h - 1, w * 0.6, 3.2, 0.34);
  p.box(x, y + 2, w, h - 3, v(shade(body, 0.1), body, shade(body, -0.16)), 3);
  // The top, catching the light.
  p.box(x + 0.5, y, w - 1, 5, v(shade(body, 0.22), shade(body, 0.06)), 2.5);
  const { x: bx, ys, h: bh } = CABINET_BAYS;
  for (const by of ys) p.box(x + bx, y + by, w - bx * 2, bh, v("#2a2e2b", "#3c413d"), 1.5);
  // The plinth.
  p.box(x + 1.5, y + h - 4, w - 3, 3, shade(body, -0.28), 1);
  if (p.rich) p.box(x + 1.5, y + 0.6, w - 3, 1.2, white(0.45), 2);
};

/** The kit's painters by `bind`, spread into room-art-props.ts's table. */
export const OFFICE_KIT_ART: Record<string, Painter> = {
  sanitizer: sanitizerWall,
  sanitizerstand: sanitizerStand,
  firstaid: firstAid,
  candyjar: candyJar,
  printer,
  filecabinet: fileCabinet,
};
