import type { LobbyDrink, RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { rgba, shade, type Paint } from "./room-art-kit";

/**
 * Still art of the pretend machines (contracts lobby-machines.ts): the fingerprint reader on the wall,
 * the face reader on its pole, the water filter and the espresso machine. Seen like the rest of the
 * furniture: from in front and above, lit from the upper left, a paler top face, a front, a darker right
 * side. What moves (screens, lamps, beans, streams, the cup, the gates) is drawn live by
 * world-machines.ts at the places exported here, all relative to the object's corner.
 */

const STEEL = "#cdd3d9";
const WHITE = "#f1f3f4";
const GRAPHITE = "#343a43";
const INK = "#171b21";
const RUBBER = "#24272c";
const CHROME = "#c3cad1";
const EDGE = "rgba(255,255,255,0.42)";
const SEAM = "rgba(34,22,40,0.24)";

/** The fingerprint reader is 22 by 32: its screen and its sensor. */
export const FINGER = {
  w: 22,
  h: 32,
  screen: { x: 3, y: 4, w: 16, h: 9.5 },
  pad: { x: 11, y: 21.6, rx: 5.2, ry: 6 },
} as const;
/** The face reader is 30 by 64: a slab on a pole. */
export const FACE = {
  w: 30,
  h: 64,
  slab: { x: 1, y: 0, w: 28, h: 37 },
  screen: { x: 3.4, y: 4.6, w: 21, h: 28.4 },
} as const;
/** The filter is 44 by 104: display, bay, three taps, the cup's foot and the window on its cartridges. */
export const FILTER = {
  w: 44,
  h: 104,
  screen: { x: 6, y: 11, w: 30, h: 13 },
  bay: { x: 5, y: 29, w: 32, h: 35 },
  taps: { "water-hot": 11, "water-normal": 21, "water-cold": 31 } as Partial<Record<LobbyDrink, number>>,
  spout: 39.5,
  cup: 61,
  lamps: { y: 72.4, xs: [11.5, 21, 30.5] },
  tubes: { y: 76, h: 17, w: 6.6, xs: [11.5, 21, 30.5] },
} as const;
/** The espresso machine is 72 by 58, its foot on the counter. */
export const ESPRESSO = {
  w: 72,
  h: 58,
  hopper: { x: 6, y: 2.6, w: 20, h: 10 },
  screen: { x: 5.5, y: 19, w: 17, h: 7 },
  /** Lit buttons, one per coffee, in the order they are offered. */
  buttons: { y: 22.5, xs: [31, 40, 49, 58] },
  spout: { x: 31, y: 36.4 },
  cup: 51.4,
  wand: { x: 57, y: 43 },
} as const;

/** The three lanes between the lobby's gate posts (contracts: posts at 840, 920, 1000, 1080), left edge and width. */
export const GATE_LANES = [848, 928, 1008] as const;
export const GATE = { w: 64, y: 560, h: 24, flap: 22 } as const;

export function fingerprintReader(p: Paint, { x, y, w, h }: RoomObject) {
  p.shadow(x, y, w, h, 2.5);
  p.box(x, y, w, h, celShade(GRAPHITE, 0.3), 4);
  p.box(x, y, w - 1.8, h - 1.6, GRAPHITE, 4);
  p.box(x + 1.4, y + 0.7, w - 5, 1, EDGE, 0.5);
  const s = FINGER.screen;
  p.box(x + s.x - 0.8, y + s.y - 0.8, s.w + 1.6, s.h + 1.6, INK, 1.8);
  p.box(x + s.x, y + s.y, s.w, s.h, "#1d2a35", 1.2);
  // The sensor: a steel ring round dark glass.
  const pad = FINGER.pad;
  p.ellipse(x + pad.x, y + pad.y + 0.5, pad.rx + 1.7, pad.ry + 1.7, celShade(CHROME, 0.3));
  p.ellipse(x + pad.x, y + pad.y, pad.rx + 1.5, pad.ry + 1.5, CHROME);
  p.ellipse(x + pad.x, y + pad.y, pad.rx, pad.ry, "#101a22");
}

export function faceReader(p: Paint, { x, y, h }: RoomObject) {
  const cx = x + 15;
  const foot = y + h;
  p.contact(cx, foot - 1.5, 13, 3.4, 0.3);
  // A weighted round foot, the pole and its collar.
  p.ellipse(cx, foot - 2.6, 10.6, 3.6, celShade("#9aa3ac", 0.3));
  p.ellipse(cx, foot - 4, 10.6, 3.6, "#b4bcc4");
  p.ellipse(cx - 2, foot - 4.6, 6, 1.6, "rgba(255,255,255,0.34)");
  p.box(cx - 2.4, y + 34, 4.8, h - 37, "#8b949d", 1.6);
  p.box(cx - 2.4, y + 34, 2.8, h - 37, CHROME, 1.4);
  p.box(cx - 4, y + 36, 8, 3.4, GRAPHITE, 1.4);
  // The slab: its side to the right, a pale top edge, the glass.
  const s = FACE.slab;
  p.box(x + s.x + 1.4, y + s.y + 1, s.w - 1.4, s.h - 1, celShade(GRAPHITE, 0.36), 4.4);
  p.box(x + s.x, y + s.y, s.w - 2, s.h - 1, GRAPHITE, 4.4);
  p.box(x + s.x + 3, y + s.y + 0.6, s.w - 9, 0.9, EDGE, 0.4);
  p.box(x + s.x + 1.2, y + s.y + 2, s.w - 4.4, s.h - 5, INK, 3);
  const g = FACE.screen;
  p.box(x + g.x, y + g.y, g.w, g.h, "#1d2a35", 1.6);
}

export function waterFilter(p: Paint, { x, y, w, h }: RoomObject) {
  p.contact(x + w / 2, y + h, w * 0.62, 4.6, 0.32);
  p.box(x + 3, y + h - 4, w - 6, 4, RUBBER, 1);
  // The body: a white front, its shaded side, the top seen from above.
  p.box(x, y, w, h - 2.6, celShade(WHITE, 0.26), 5);
  p.box(x, y, w - 3.6, h - 2.6, WHITE, 5);
  p.box(x, y, w, 7, "#ffffff", [5, 5, 1.6, 1.6]);
  p.rect(x + 1, y + 7, w - 2, 0.8, SEAM);
  // Black glass from the display down round the bay.
  p.box(x + 3, y + 9, w - 9.4, 58, INK, 3);
  const s = FILTER.screen;
  p.box(x + s.x, y + s.y, s.w, s.h, "#14222d", 1.4);
  const b = FILTER.bay;
  p.box(x + b.x, y + b.y, b.w, b.h, "#c4d3dc", 2.4);
  p.box(x + b.x, y + b.y, b.w, 7, "#9fb2bf", [2.4, 2.4, 0, 0]);
  p.rect(x + b.x + b.w - 3, y + b.y + 6, 3, b.h - 9, "#aabdc9");
  // Three taps under a rail, a colour ring on each: hot, normal, cold.
  p.box(x + b.x + 1.6, y + b.y + 1.4, b.w - 3.2, 4, CHROME, 1.8);
  for (const [tx, ring] of [
    [11, "#e2574c"],
    [21, "#f7f9fa"],
    [31, "#3f8fdc"],
  ] as const) {
    p.box(x + tx - 2.2, y + b.y + 3.6, 4.4, 4.6, "#6a747e", 1.4);
    p.box(x + tx - 2.2, y + b.y + 3.6, 2.7, 4.6, "#8c97a1", 1.2);
    p.box(x + tx - 2.6, y + b.y + 3, 5.2, 1.7, ring, 0.8);
    p.box(x + tx - 1.1, y + b.y + 8, 2.2, 2.4, "#59626b", 0.7);
  }
  // The drip tray with its slots.
  p.box(x + b.x - 1, y + 61, b.w + 2, 5.4, "#5b646e", 1.6);
  p.box(x + b.x - 1, y + 60.4, b.w + 2, 3.4, "#8d97a1", 1.4);
  p.stroke("#4c555e", 0.7, (c) => {
    for (let i = 0; i < 8; i++) {
      c.moveTo(x + b.x + 3 + i * 3.7, y + 61);
      c.lineTo(x + b.x + 3 + i * 3.7, y + 63.2);
    }
  });
  // The door with a window on the cartridges: carbon, sediment, fine.
  p.box(x + 3.4, y + 69.4, w - 10.4, 28, shade(WHITE, -0.06), 2.6);
  p.box(x + 5, y + 70.4, w - 13.6, 25.4, "#22303b", 2.2);
  const t = FILTER.tubes;
  t.xs.forEach((cx, i) => {
    const colour = ["#59636d", "#e9ddc6", "#cfe3ee"][i]!;
    p.box(x + cx - t.w / 2, y + t.y, t.w, t.h, celShade(colour, 0.24), 1.8);
    p.box(x + cx - t.w / 2, y + t.y, t.w * 0.64, t.h, colour, 1.6);
    p.box(x + cx - t.w / 2 - 0.5, y + t.y - 1.4, t.w + 1, 2.6, "#3f8fdc", 0.9);
    p.box(x + cx - t.w / 2, y + t.y + t.h - 1.6, t.w, 1.8, "#8d97a1", 0.7);
  });
  p.stroke("rgba(255,255,255,0.16)", 2.4, (c) => {
    c.moveTo(x + 12, y + 94);
    c.lineTo(x + 24, y + 72);
  });
  // A sleeve of glasses on the side.
  p.box(x + w - 1.4, y + 32, 6, 22, "#aeb8c1", 2);
  p.box(x + w - 1.4, y + 32, 3.6, 22, "#d9e0e5", 1.8);
  p.box(x + w - 1, y + 51, 5.2, 5.4, "rgba(222,240,248,0.92)", [0.6, 0.6, 1.6, 1.6]);
}

export function espressoBar(p: Paint, { x, y, w, h }: RoomObject) {
  p.contact(x + w / 2, y + h, w * 0.52, 3.2, 0.28);
  for (const fx of [x + 5, x + w - 12]) p.box(fx, y + h - 3, 7, 3, RUBBER, 1);
  // The hopper: smoked glass over the beans (their top is live), its lid.
  const b = ESPRESSO.hopper;
  p.box(x + b.x + 3, y + b.y + b.h - 1, b.w - 6, 4, GRAPHITE, 1);
  p.box(x + b.x, y + b.y, b.w, b.h, "#a9bcc6", [1.6, 1.6, 4, 4]);
  p.box(x + b.x + 1.2, y + b.y + 1.6, b.w - 2.4, b.h - 2.6, "#4a2d1c", [1, 1, 3, 3]);
  p.box(x + b.x - 1, y, b.w + 2, 3, celShade(GRAPHITE), 1.4);
  p.box(x + b.x - 1, y, b.w + 2, 1.8, "#4d555f", 1.2);
  // Cups warming on the rail.
  for (const [cx, cy] of [
    [38, 8],
    [47, 8],
    [56, 8],
    [42.5, 4.4],
    [51.5, 4.4],
  ] as const) {
    p.box(x + cx - 3.6, y + cy, 7.2, 4.6, celShade("#fbf8f2", 0.22), [2.4, 2.4, 0.8, 0.8]);
    p.box(x + cx - 3.6, y + cy, 4.8, 4.6, "#fbf8f2", [2.4, 1.6, 0.6, 0.8]);
  }
  p.stroke(CHROME, 1, (c) => {
    c.moveTo(x + 32, y + 13);
    c.lineTo(x + 32, y + 9.6);
    c.lineTo(x + w - 5, y + 9.6);
    c.lineTo(x + w - 5, y + 13);
  });
  // The body: brushed steel sides round a dark front, a pale top face.
  p.box(x, y + 12.6, w, h - 15, celShade(STEEL, 0.3), 4);
  p.box(x, y + 12.6, w - 3, h - 16, STEEL, 4);
  p.box(x, y + 12.6, w, 4.4, "#eef1f3", [4, 4, 1, 1]);
  p.box(x + 3, y + 17.6, w - 9, 10, INK, 2);
  const s = ESPRESSO.screen;
  p.box(x + s.x, y + s.y, s.w, s.h, "#14222d", 1.2);
  for (const bx of ESPRESSO.buttons.xs) p.ellipse(x + bx, y + ESPRESSO.buttons.y, 3.1, 3.1, "#3b434d");
  // The bay.
  p.box(x + 3, y + 29, w - 9, 23, "#20252c", 2.4);
  p.rect(x + 4, y + 30, w - 11, 2.4, "#14181d");
  p.rect(x + w - 9, y + 32, 3, 18, "#2d343d");
  // The group head, the portafilter with its walnut handle, two spouts.
  const g = ESPRESSO.spout;
  p.box(x + g.x - 8.4, y + 28, 16.8, 4, "#e3e8ec", [0, 0, 2, 2]);
  p.box(x + g.x - 6.6, y + 31.4, 13.2, 3, celShade(STEEL, 0.14), 1.4);
  p.stroke("#5a3722", 3, (c) => {
    c.moveTo(x + g.x - 7, y + 33);
    c.lineTo(x + g.x - 17.4, y + 35.4);
  });
  p.stroke("#7a4c30", 1, (c) => {
    c.moveTo(x + g.x - 7.6, y + 32.3);
    c.lineTo(x + g.x - 17, y + 34.4);
  });
  p.box(x + g.x - 2.8, y + 34, 5.6, 1.6, CHROME, 0.7);
  for (const dx of [-2.2, 1]) p.box(x + g.x + dx, y + 34.6, 1.2, 1.9, CHROME, 0.5);
  // The steam wand on the right, a cloth over it, its knob.
  p.stroke(CHROME, 1.5, (c) => {
    c.moveTo(x + 60.4, y + 28.6);
    c.quadraticCurveTo(x + 61.6, y + 36, x + ESPRESSO.wand.x, y + ESPRESSO.wand.y);
  });
  p.ellipse(x + 60.4, y + 29.4, 2.1, 1.7, RUBBER);
  // The drip tray.
  p.box(x + 1.4, y + 50.6, w - 4, 5, "#6d7680", 1.8);
  p.box(x + 1.4, y + 50, w - 4, 3.4, "#99a3ac", 1.6);
  p.stroke(rgba("#3d454d", 0.9), 0.7, (c) => {
    for (let i = 0; i < 15; i++) {
      c.moveTo(x + 6 + i * 4, y + 50.7);
      c.lineTo(x + 6 + i * 4, y + 52.6);
    }
  });
}

/** Painters by object kind, for room-art-world.ts. */
export const MACHINE_ART = {
  fingerprint: fingerprintReader,
  facescan: faceReader,
  filter: waterFilter,
  espresso: espressoBar,
} as const;
