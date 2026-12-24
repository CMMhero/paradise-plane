import type { RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { CHROME, EDGE, IRON, PLASTIC, RUBBER, SEAM, glint, grain, rod, slab, under } from "./prop-kit";
import { hash, rgba, shade, stamp, type Box, type Paint } from "./room-art-kit";

/**
 * Machines, tables, lamps and bins, each drawn from the box it is given: a top face, a front one
 * shade darker, and the details that say what it is. Where world-draw.ts moves something on a machine
 * (the cup filling, the snack falling, bubbles), its place is the same share of the box here.
 */

/** A cabinet on the floor: top face, front, the dark gap it stands on. Returns the front's top edge. */
function cabinetBody(p: Paint, { x, y, w, h }: Box, colour: string, top = 6, r = 3): number {
  p.contact(x + w / 2, y + h, w * 0.62, 5, 0.32);
  p.box(x + 2, y + h - 4, w - 4, 4, RUBBER, 1);
  p.box(x, y, w, h - 2.4, celShade(colour, 0.26), r);
  p.box(x, y, w - 3, h - 2.4, colour, r);
  p.box(x, y, w, top, shade(colour, 0.08), [r, r, 0, 0]);
  p.rect(x, y + top, w, 0.9, SEAM);
  return y + top;
}

/** A row of small lamps or keys. */
const dots = (p: Paint, x: number, y: number, n: number, step: number, r: number, colour: string) => {
  for (let i = 0; i < n; i++) p.ellipse(x + i * step, y, r, r, colour);
};

/** A cup on its saucer, seen from above. */
export function teaCup(p: Paint, x: number, y: number, colour = "#f6f3ec", r = 4) {
  p.ellipse(x, y + r * 0.62, r * 1.65, r * 0.95, under(colour, 0.24));
  p.ellipse(x, y + r * 0.42, r * 1.6, r * 0.88, colour);
  p.stroke(under(colour, 0.12), r * 0.32, (c) => c.arc(x + r * 1.05, y, r * 0.46, -1.3, 1.5));
  p.box(x - r, y - r * 0.4, r * 2, r * 1.15, under(colour), [0, 0, r * 0.9, r * 0.9]);
  p.ellipse(x, y - r * 0.4, r, r * 0.55, colour);
  p.ellipse(x, y - r * 0.36, r * 0.78, r * 0.38, "#5a3018");
}

/** An espresso machine: beans on top, warm cups, the group head over a cup, the drip tray. */
export function espressoMachine(p: Paint, { x, y, w, h }: Box) {
  const steel = "#c9cfd5";
  p.contact(x + w / 2, y + h, w * 0.58, 4, 0.3);
  // The hopper of beans and a row of cups warming on top.
  p.box(x + w * 0.12, y - h * 0.17, w * 0.32, h * 0.24, "rgba(196,214,222,0.9)", [3, 3, 1, 1]);
  p.box(x + w * 0.14, y - h * 0.08, w * 0.28, h * 0.14, "#5f3c26", 1);
  p.box(x + w * 0.1, y - h * 0.2, w * 0.36, h * 0.06, IRON, 1.5);
  for (const cx of [0.58, 0.74]) p.box(x + w * cx, y - h * 0.07, w * 0.13, h * 0.12, "#f6f3ec", [1, 1, 2.4, 2.4]);
  // The body: steel sides round a dark front.
  p.box(x, y, w, h * 0.94, celShade(steel, 0.26), 4);
  p.box(x, y, w - 2.4, h * 0.92, steel, 4);
  p.box(x, y, w, h * 0.09, shade(steel, 0.12), [4, 4, 0, 0]);
  p.box(x + w * 0.07, y + h * 0.1, w * 0.84, h * 0.21, "#2e333b", 2);
  p.box(x + w * 0.52, y + h * 0.13, w * 0.33, h * 0.14, "#8fdcf2", 1.2);
  p.rect(x + w * 0.56, y + h * 0.17, w * 0.18, h * 0.025, "#2b6d86");
  p.rect(x + w * 0.56, y + h * 0.215, w * 0.12, h * 0.025, "#2b6d86");
  p.ellipse(x + w * 0.14, y + h * 0.16, w * 0.035, w * 0.035, "#e5533d");
  dots(p, x + w * 0.27, y + h * 0.17, 3, w * 0.07, w * 0.024, "#aab3bc");
  // The bay, the group head with its handle, the cup under the spout.
  p.box(x + w * 0.1, y + h * 0.35, w * 0.8, h * 0.48, "#1f2329", 2.5);
  p.rect(x + w * 0.12, y + h * 0.37, w * 0.76, h * 0.05, "#12151a");
  p.box(x + w * 0.32, y + h * 0.35, w * 0.36, h * 0.09, shade(steel, 0.04), [0, 0, 2.4, 2.4]);
  p.box(x + w * 0.44, y + h * 0.43, w * 0.12, h * 0.07, celShade(steel), 1);
  p.stroke("#5b4030", h * 0.055, (c) => {
    c.moveTo(x + w * 0.66, y + h * 0.42);
    c.lineTo(x + w * 0.83, y + h * 0.47);
  });
  p.stroke(CHROME, 1.3, (c) => {
    c.moveTo(x + w * 0.2, y + h * 0.36);
    c.quadraticCurveTo(x + w * 0.17, y + h * 0.5, x + w * 0.2, y + h * 0.66);
  });
  p.box(x + w * 0.38, y + h * 0.58, w * 0.25, h * 0.2, under("#f6f3ec"), [1, 1, 4, 4]);
  p.box(x + w * 0.38, y + h * 0.58, w * 0.18, h * 0.2, "#f6f3ec", [1, 1, 3, 4]);
  p.box(x + w * 0.05, y + h * 0.83, w * 0.9, h * 0.13, under(steel), 1.8);
  p.box(x + w * 0.05, y + h * 0.81, w * 0.9, h * 0.08, "#8d959d", 1.6);
  p.stroke("#4c535b", 0.8, (c) => {
    for (let i = 1; i < 12; i++) {
      c.moveTo(x + w * (0.05 + i * 0.075), y + h * 0.825);
      c.lineTo(x + w * (0.05 + i * 0.075), y + h * 0.875);
    }
  });
}

/** A water cooler: a ribbed blue bottle upside down on a white cabinet with two taps in its bay. */
export function waterCooler(p: Paint, box: Box) {
  const { x, y, w, h } = box;
  const blue = "#8fd0ef";
  const top = y + h * 0.36;
  p.contact(x + w / 2, y + h, w * 0.68, 5, 0.32);
  // The cabinet, under the bottle's neck.
  const body = { x, y: top, w, h: y + h - top };
  p.box(x + 3, y + h - 4, w - 6, 4, RUBBER, 1);
  p.box(body.x, body.y, w, body.h - 2.4, celShade(PLASTIC, 0.24), 4);
  p.box(body.x, body.y, w - 3.4, body.h - 2.4, PLASTIC, 4);
  p.box(body.x, body.y, w, h * 0.085, "#ffffff", [4, 4, 1, 1]);
  p.ellipse(x + w / 2, top + h * 0.045, w * 0.27, h * 0.026, "#b9c3cc");
  // The bottle: shoulders at the bottom, ribs, water with its level at the top.
  p.box(x + w * 0.36, top - h * 0.05, w * 0.28, h * 0.09, celShade(blue, 0.2), 1.5);
  p.box(x + w * 0.12, y, w * 0.76, h * 0.34, celShade(blue, 0.24), [w * 0.14, w * 0.14, w * 0.24, w * 0.24]);
  p.box(x + w * 0.12, y, w * 0.62, h * 0.335, blue, [w * 0.14, w * 0.1, w * 0.1, w * 0.24]);
  p.box(x + w * 0.14, y + 1, w * 0.7, h * 0.045, "#d8f1fb", [w * 0.12, w * 0.12, 1, 1]);
  for (const r of [0.12, 0.2]) p.rect(x + w * 0.12, y + h * r, w * 0.76, h * 0.014, "rgba(30,96,150,0.3)");
  p.box(x + w * 0.2, y + h * 0.05, w * 0.09, h * 0.22, "rgba(255,255,255,0.62)", 2);
  // The bay with the cold and the hot tap, the tray, the door below.
  p.box(x + w * 0.14, y + h * 0.47, w * 0.68, h * 0.21, "#8a949e", 3);
  p.box(x + w * 0.14, y + h * 0.48, w * 0.68, h * 0.2, "#aab4bd", 3);
  for (const [tx, colour] of [
    [0.32, "#3b74d0"],
    [0.64, "#d8383f"],
  ] as const) {
    p.box(x + w * tx - 2, y + h * 0.51, 4, h * 0.06, "#5b646e", 1);
    p.box(x + w * tx - 3.6, y + h * 0.49, 7.2, h * 0.032, colour, 1.4);
  }
  p.box(x + w * 0.2, y + h * 0.645, w * 0.56, h * 0.028, IRON, 1.4);
  p.box(x + w * 0.1, y + h * 0.72, w * 0.76, h * 0.22, shade(PLASTIC, -0.035), 2.5);
  p.box(x + w * 0.1, y + h * 0.72, w * 0.74, h * 0.21, shade(PLASTIC, 0.02), 2.5);
  p.box(x + w * 0.72, y + h * 0.8, 1.8, h * 0.07, "#9aa5af", 0.9);
  // A sleeve of paper cups on its side.
  p.box(x + w - 1.6, y + h * 0.44, 5.6, h * 0.2, "#c4ccd3", 2);
  p.box(x + w - 1, y + h * 0.6, 4.6, h * 0.06, "#ffffff", [0, 0, 1.6, 1.6]);
}

/** A countertop microwave: a dark window in a steel front, the pad and its clock. */
export function microwave(p: Paint, { x, y, w, h }: Box) {
  const steel = "#dde1e5";
  p.contact(x + w / 2, y + h, w * 0.54, 3, 0.28);
  for (const fx of [x + 5, x + w - 10]) p.box(fx, y + h - 3, 5, 3, RUBBER, 1);
  p.box(x, y, w, h - 2, celShade(steel, 0.26), 3);
  p.box(x, y, w - 2.6, h - 2, steel, 3);
  p.box(x, y, w, 4, "#f7f9fa", [3, 3, 0, 0]);
  // The door: a frame, the window, the plate inside, the handle.
  const dw = w * 0.66;
  p.box(x + 2.6, y + 5.4, dw, h - 10, "#343a43", 2);
  p.box(x + 6, y + 8, dw - 9.4, h - 17, "#171b21", 1.6);
  p.ellipse(x + 2 + dw / 2, y + h * 0.62, dw * 0.28, h * 0.07, "#39414b");
  glint(p, x + 6, y + 8, dw - 9.4, h - 17, 0.12);
  p.box(x + dw - 0.4, y + 8, 2, h - 16, CHROME, 1);
  p.box(x + w * 0.73, y + 7, w * 0.21, h * 0.17, "#16301f", 1);
  p.rect(x + w * 0.755, y + 7 + h * 0.055, w * 0.12, h * 0.06, "#55e58f");
  for (let r = 0; r < 3; r++) dots(p, x + w * 0.76, y + h * 0.5 + r * h * 0.12, 3, w * 0.07, w * 0.018, "#98a3ad");
}

/** A two-door steel fridge with long handles, notes under magnets. */
export function fridge(p: Paint, box: Box) {
  const { x, y, w, h } = box;
  const steel = "#d6dce1";
  const front = cabinetBody(p, box, steel, 8, 4);
  const split = y + h * 0.4;
  for (const [y0, y1] of [
    [front + 1.6, split],
    [split + 1.8, y + h - 6],
  ] as const) {
    p.box(x + 1.8, y0, w - 5, y1 - y0, shade(steel, 0.05), 2.4);
    p.rect(x + 4, y0 + 0.8, w - 11, 0.9, EDGE);
    const length = Math.min(34, (y1 - y0) * 0.62);
    const hy = y0 > split ? y0 + 5 : y1 - length - 5;
    p.box(x + w - 13.4, hy + 1.2, 3.6, length, "rgba(40,46,60,0.3)", 1.8);
    p.box(x + w - 14.4, hy, 3.4, length, "#929ca6", 1.7);
    p.box(x + w - 14.4, hy, 1.7, length, "#eef2f5", 0.9);
  }
  p.box(x + 9, front + 9, 13, 13, "#e8c545", 0.8);
  p.box(x + 9, front + 9, 13, 11.6, "#f8d95f", 0.8);
  p.rect(x + 11, front + 13, 8, 0.9, "#a88422");
  p.rect(x + 11, front + 16, 6, 0.9, "#a88422");
  p.ellipse(x + 15.4, front + 9.6, 1.8, 1.8, "#e5533d");
  p.box(x + 26, front + 12, 11, 14, "#ffffff", 0.8);
  p.box(x + 27.4, front + 13.6, 8.2, 7, "#7cc4ea", 0.4);
  p.ellipse(x + 31.4, front + 12, 1.6, 1.6, "#3b74d0");
}

const BOTTLES = ["#63bff0", "#46c08e", "#f4a34f", "#e8584a", "#f6f3ec", "#f0c33a"] as const;
const SNACKS = ["#e8584a", "#f4a34f", "#f0c33a", "#46c08e", "#9487ea", "#ea7fb0"] as const;

/** A vending machine: lit shelves behind glass, the pay panel, the flap things drop behind. */
export function vendingMachine(p: Paint, box: Box, drinks: boolean) {
  const { x, y, w, h } = box;
  const colour = drinks ? "#2f73be" : "#cf2f3a";
  const front = cabinetBody(p, box, colour, 6, 4);
  // The glowing header with its stripes.
  p.box(x + 5, front + 1.6, w - 13, h * 0.045, drinks ? "#a9ddff" : "#ffd9a0", 1.4);
  const gx = x + 6;
  const gy = y + h * 0.13;
  const gw = w * 0.64;
  const gh = h * 0.64;
  p.box(gx - 2, gy - 2, gw + 4, gh + 4, celShade(colour, 0.36), 2.5);
  p.box(gx, gy, gw, gh, "#dcecf4", 1.4);
  p.rect(gx, gy, gw, 2.4, "#ffffff");
  const stock = drinks ? BOTTLES : SNACKS;
  const row = gh / 4;
  const iw = gw / 4;
  for (let r = 0; r < 4; r++) {
    const shelf = gy + (r + 1) * row - 3;
    for (let i = 0; i < 4; i++) {
      const c = stock[(r * 3 + i) % stock.length]!;
      const ix = gx + i * iw + iw * 0.18;
      const iwn = iw * 0.64;
      const ih = row * 0.66;
      if (drinks) {
        p.box(ix + iwn * 0.3, shelf - ih - 1.6, iwn * 0.4, 3.4, c === "#f6f3ec" ? "#4f9fd6" : "#ffffff", 0.7);
        p.box(ix, shelf - ih + 1, iwn, ih - 1, celShade(c), [iwn * 0.45, iwn * 0.45, 1, 1]);
        p.box(ix, shelf - ih + 1, iwn * 0.66, ih - 1, c, [iwn * 0.45, 1, 1, 1]);
        p.rect(ix, shelf - ih * 0.55, iwn, ih * 0.22, "rgba(255,255,255,0.75)");
      } else {
        p.box(ix - 0.6, shelf - ih, iwn + 1.2, ih, celShade(c), 1);
        p.box(ix - 0.6, shelf - ih, iwn, ih, c, 1);
        p.rect(ix - 0.6, shelf - ih + 1.1, iwn + 1.2, 0.9, "rgba(255,255,255,0.6)");
        p.ellipse(ix + iwn / 2, shelf - ih * 0.45, iwn * 0.28, ih * 0.18, "rgba(255,255,255,0.8)");
      }
    }
    p.rect(gx, shelf, gw, 2.6, "#8f9ba6");
    p.rect(gx, shelf, gw, 0.8, "#f4f7f9");
    dots(p, gx + iw / 2, shelf + 1.7, 4, iw, 0.7, "#ffe08a");
  }
  glint(p, gx, gy, gw, gh, 0.2);
  // The pay panel: display, keypad, card slot, coin return.
  const px = gx + gw + 5;
  const pw = x + w - px - 6;
  p.box(px, gy, pw, gh * 0.72, "#262b33", 2);
  p.box(px + 1.6, gy + 2, pw - 3.2, h * 0.055, "#7ee0ff", 0.8);
  for (let r = 0; r < 4; r++) dots(p, px + pw * 0.24, gy + h * (0.105 + r * 0.032), 3, pw * 0.26, 0.9, "#c5ced6");
  p.box(px + pw * 0.2, gy + h * 0.25, pw * 0.6, 2, "#0e1115", 0.8);
  p.ellipse(px + pw / 2, gy + h * 0.32, 1.7, 1.7, "#f0c33a");
  p.box(px + pw * 0.16, gy + gh * 0.62, pw * 0.68, 3, "#8f9ba6", 1);
  // The flap.
  p.box(gx, y + h * 0.81, gw, h * 0.105, "#1c2027", 2);
  p.box(gx + 1.4, y + h * 0.822, gw - 2.8, h * 0.06, "#3b424c", 1.6);
  p.rect(gx + 4, y + h * 0.83, gw - 8, 0.8, "rgba(255,255,255,0.3)");
  p.glow(x + w / 2, y + h + 6, w * 0.9, drinks ? "#7ec8ff" : "#ff8a7a", 0.18, 0.5);
}

/** A steel pedal bin or a plain round one. */
export function bin(p: Paint, x: number, floor: number, w: number, h: number, colour: string, lid = true) {
  p.contact(x, floor, w * 0.66, 3.4, 0.32);
  p.box(x - w / 2, floor - h, w, h, celShade(colour, 0.26), [2, 2, w * 0.3, w * 0.3]);
  p.box(x - w / 2, floor - h, w * 0.68, h - 0.6, colour, [2, 1, w * 0.1, w * 0.3]);
  p.rect(x - w * 0.32, floor - h + 4, w * 0.1, h - 8, "rgba(255,255,255,0.34)");
  if (lid) {
    p.box(x - w * 0.15, floor - 2.6, w * 0.3, 2.6, IRON, 1);
    p.ellipse(x, floor - h + 1, w * 0.54, w * 0.22, celShade(colour, 0.34));
    p.ellipse(x, floor - h - 0.6, w * 0.54, w * 0.21, shade(colour, 0.08));
    return;
  }
  p.ellipse(x, floor - h, w * 0.52, w * 0.2, shade(colour, 0.1));
  p.ellipse(x, floor - h + 0.3, w * 0.42, w * 0.14, celShade(colour, 0.6));
  p.box(x - w * 0.2, floor - h - 2.4, w * 0.24, 3.4, "#f6f3ec", 1);
}

/** A fire extinguisher hanging at (`x`, `y`), 10 by 32. */
export function extinguisher(p: Paint, x: number, y: number) {
  const red = "#d32f38";
  p.shadow(x, y + 6, 10, 26, 2);
  p.box(x, y + 6, 10, 26, celShade(red, 0.26), [4, 4, 1.6, 1.6]);
  p.box(x, y + 6, 6.6, 26, red, [4, 1, 1, 1.6]);
  p.box(x + 1.4, y + 9, 1.4, 17, "rgba(255,255,255,0.5)", 0.7);
  p.box(x + 1.4, y + 15, 7.2, 7, "#f6f3ec", 0.8);
  p.rect(x + 2.6, y + 17, 4.8, 0.9, "#d32f38");
  p.box(x + 2.8, y + 1.6, 4.4, 5, IRON, 1);
  p.box(x + 1.4, y, 9, 2.2, RUBBER, 1);
  p.stroke(RUBBER, 1.3, (c) => {
    c.moveTo(x + 7, y + 4);
    c.quadraticCurveTo(x + 13.6, y + 6, x + 11.4, y + 16);
  });
}

/** A computer on a pedestal: a tilted screen with its keyboard shelf, a column and a weighted foot. */
export function terminalStand(p: Paint, { x, y, w, h }: Box) {
  const cx = x + w / 2;
  const sh = h * 0.56;
  p.contact(cx, y + h, w * 0.36, 4, 0.32);
  p.box(cx - w * 0.24, y + h - 5, w * 0.48, 5, RUBBER, 2);
  p.box(cx - w * 0.24, y + h - 6, w * 0.48, 4, shade(IRON, 0.08), 2);
  p.box(cx - 4, y + sh, 8, h - sh - 4, celShade(IRON, 0.3), 1.4);
  p.box(cx - 4, y + sh, 5, h - sh - 4, shade(IRON, 0.1), 1.4);
  p.box(x, y, w, sh - 3, "#20242b", 3);
  p.box(x, y, w - 1.6, sh - 4.4, "#343a44", 3);
  p.box(x + 4, y + 4, w - 8, sh - 12, "#0f2d22", 1.4);
  for (let i = 0; i < 3; i++) p.box(x + 8, y + 8 + i * 6, (w - 18) * (1 - i * 0.25), 2.6, "#46c492", 0.8);
  glint(p, x + 4, y + 4, w - 8, sh - 12, 0.1);
  // The keyboard shelf leaning out under the screen.
  p.box(x + 2, y + sh - 5.4, w - 4, 6.4, "#59616c", 1.8);
  p.box(x + 2, y + sh - 6, w - 4, 4.6, "#c9d0d7", 1.6);
  p.stroke(
    "#6d7680",
    0.9,
    (c) => {
      for (const r of [0, 1.7]) {
        c.moveTo(x + 5.5, y + sh - 4.6 + r);
        c.lineTo(x + w - 6, y + sh - 4.6 + r);
      }
    },
    [1.4, 1],
  );
}

// ---------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------

/** A round table on a pedestal, its top centred on (`x`, `y`). */
export function roundTable(p: Paint, x: number, y: number, w: number, h: number, wood: string) {
  const foot = y + h / 2 + 13;
  p.contact(x, foot, w * 0.46, 7, 0.32);
  p.ellipse(x, foot - 1, w * 0.23, 4.6, celShade(IRON, 0.3));
  p.ellipse(x, foot - 2.4, w * 0.23, 4.4, shade(IRON, 0.06));
  p.box(x - 3.6, y + h / 2 - 2, 7.2, 13, celShade(IRON, 0.3), 1.4);
  p.box(x - 3.6, y + h / 2 - 2, 4.4, 13, shade(IRON, 0.1), 1.4);
  p.ellipse(x, y + 4.4, w / 2, h / 2, under(wood, 0.3), 4);
  p.ellipse(x, y, w / 2, h / 2, wood);
  p.clip(
    (c) => c.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2),
    () => grain(p, x - w / 2, y - h / 2 + 3, w, h - 6, wood, 6),
  );
  p.stroke(EDGE, 1.1, (c) => c.ellipse(x, y, w / 2 - 1.4, h / 2 - 1.4, 0, Math.PI * 1.04, Math.PI * 1.66));
}

/** A wooden table on four legs. The box is its top; the legs reach `legs` units below. */
export function woodTable(p: Paint, x: number, y: number, w: number, h: number, wood: string, r = 6, legs = 9) {
  p.shadow(x, y, w, h + legs, 4);
  const lip = 5;
  p.contact(x + w / 2, y + h + legs - 1, w * 0.58, 7, 0.3);
  for (const lx of [x + 6, x + w - 12]) {
    p.box(lx, y + h - 3, 6, legs + 3, celShade(under(wood), 0.24), 1.4);
    p.box(lx, y + h - 3, 3.8, legs + 3, under(wood, 0.26), 1.4);
  }
  slab(p, x, y, w, h - lip, lip, wood, r);
  p.clip(
    (c) => c.roundRect(x, y, w, h - lip, r),
    () => grain(p, x + 4, y + 2, w - 8, h - lip - 4, wood, Math.max(3, Math.round(h / 11))),
  );
}

/** The cafe's square table: a dark top with two mats, on one column. */
export function cafeTable(p: Paint, x: number, y: number, w: number, h: number) {
  p.shadow(x, y, w, h + 10, 4);
  const top = "#3c424b";
  const cx = x + w / 2;
  const foot = y + h + 10;
  p.contact(cx, foot, w * 0.5, 5, 0.3);
  p.box(cx - w * 0.26, foot - 4, w * 0.52, 4.4, celShade(IRON, 0.35), 2);
  p.box(cx - 2.6, y + h - 2, 5.2, 10, IRON, 1);
  p.rect(cx - 1.8, y + h - 2, 1.4, 8, shade(IRON, 0.2));
  slab(p, x, y, w, h - 4, 4, top, 4);
  for (const mx of [x + 3.4, x + w / 2 + 1.4]) p.box(mx, y + 4, w / 2 - 5, h - 12, "#6b5a49", 1.6);
}

/** A slatted picnic table seen from its end: planks across, an A-frame under the near edge. */
export function picnicTable(p: Paint, x: number, y: number, w: number, h: number, wood: string) {
  p.shadow(x, y, w, h + 12, 4);
  p.contact(x + w / 2, y + h + 12, w * 0.62, 7, 0.3);
  for (const [a, b] of [
    [x + 16, x + 5],
    [x + w - 16, x + w - 5],
  ] as const)
    rod(p, a, y + h - 2, b, y + h + 12, 5, celShade(under(wood), 0.2));
  p.box(x + 10, y + h + 3, w - 20, 4, under(wood, 0.32), 1);
  p.box(x, y, w, h, celShade(wood, 0.5), 3);
  const n = Math.max(3, Math.round(h / 15));
  const step = h / n;
  for (let i = 0; i < n; i++) {
    const colour = shade(wood, (hash(i, 7) - 0.5) * 0.07);
    p.box(x, y + i * step, w, step - 1.4, colour, 1.8);
    p.rect(x + 2, y + i * step + 0.6, w - 4, 0.8, EDGE);
    grain(p, x + 4, y + i * step + 1, w - 12, step - 3, wood, 2);
    for (const nx of [x + 6, x + w - 7]) p.ellipse(nx, y + i * step + step / 2 - 0.6, 0.9, 0.9, celShade(wood, 0.5));
  }
  p.box(x, y + h - 1.4, w, 4.6, under(wood, 0.28), [0, 0, 2, 2]);
}

/** A round glass patio table on a steel leg, with a potted herb. */
export function glassTable(p: Paint, x: number, y: number) {
  p.contact(x, y + 28, 15, 4, 0.28);
  p.ellipse(x, y + 26, 10, 3.4, IRON);
  p.box(x - 1.8, y + 8, 3.6, 18, "#7b848e", 1);
  p.ellipse(x, y + 2.4, 23, 16.5, "#6d8f99");
  p.ellipse(x, y, 23, 16.5, "#a9d3dc");
  p.ellipse(x, y, 20.6, 14.4, "#c4e4ea");
  p.clip(
    (c) => c.ellipse(x, y, 20.6, 14.4, 0, 0, Math.PI * 2),
    () => glint(p, x - 21, y - 15, 42, 30, 0.4),
  );
  p.box(x - 4.4, y - 5, 8.8, 7.4, under("#f6f3ec"), [1, 1, 3, 3]);
  p.box(x - 4.4, y - 5, 6, 7.2, "#f6f3ec", [1, 1, 2, 3]);
  for (const [dx, dy, r, colour] of [
    [-3, -7, 3.6, "#3f9159"],
    [3, -7, 3.6, "#2f7a4b"],
    [0, -10, 4, "#55a967"],
  ] as const)
    p.ellipse(x + dx, y + dy, r, r * 0.86, colour);
}

// ---------------------------------------------------------------------------------------------
// Lamps
// ---------------------------------------------------------------------------------------------

/** A lampshade: a cone of cloth, lit from inside. `y` is its bottom edge. */
function lampShade(p: Paint, x: number, y: number, half: number, h: number) {
  const cone = (right: number) => (c: Parameters<Parameters<Paint["shape"]>[2]>[0]) => {
    c.moveTo(x - half * 0.56, y - h);
    c.lineTo(x + half * 0.56 * right, y - h);
    c.lineTo(x + half * right, y);
    c.quadraticCurveTo(x + (half * (right - 1)) / 2, y + half * 0.24, x - half, y);
    c.closePath();
  };
  const box = { x: x - half, y: y - h, w: half * 2, h: h + half * 0.2 };
  p.shape(box, "#e2ae55", cone(1));
  p.shape(box, "#fbe0a2", cone(0.4));
  p.ellipse(x, y - h, half * 0.56, half * 0.14, "#fff6dc");
  p.stroke("rgba(160,105,40,0.4)", 0.8, (c) => {
    c.moveTo(x - half * 0.95, y - 1.8);
    c.quadraticCurveTo(x, y + half * 0.12, x + half * 0.95, y - 1.8);
  });
}

/** A standing lamp on a round foot at `floor`, `h` tall. */
export function floorLamp(p: Paint, x: number, floor: number, h: number, half = 15) {
  p.contact(x, floor + 1, 15, 4.4, 0.32);
  p.ellipse(x, floor, 11, 4, celShade(IRON, 0.35));
  p.ellipse(x, floor - 1.4, 11, 3.8, shade(IRON, 0.08));
  p.box(x - 1.3, floor - h + 12, 2.6, h - 13, "#b98f4a", 1);
  p.rect(x - 1.3, floor - h + 12, 1, h - 14, "#e6c37e");
  lampShade(p, x, floor - h + 18, half, 18);
}

/** A bedside or table lamp with a turned ceramic foot at `base`. */
export function tableLamp(p: Paint, x: number, base: number, half = 10, colour = "#5f8fb0") {
  p.ellipse(x, base, half * 0.5, 1.6, celShade(colour, 0.4));
  p.box(x - half * 0.36, base - half * 0.86, half * 0.72, half * 0.86, celShade(colour, 0.24), half * 0.34);
  p.box(x - half * 0.36, base - half * 0.86, half * 0.46, half * 0.84, colour, half * 0.3);
  p.rect(x - 0.7, base - half * 1.2, 1.4, half * 0.4, "#c9a35c");
  lampShade(p, x, base - half * 1.02, half, half * 1.32);
}

// ---------------------------------------------------------------------------------------------
// Shelves
// ---------------------------------------------------------------------------------------------

const SPINES = ["#c4473c", "#3a80bd", "#3f9d68", "#e6b93a", "#8258a8", "#d9803a", "#2f9a8c", "#ece3d0"] as const;

/** Books along one shelf: heights and widths vary, a few lean, some lie in a pile. */
function books(p: Paint, x: number, y: number, w: number, h: number, seed: number) {
  let bx = x + 1;
  for (let i = 0; bx < x + w - 4; i++) {
    const roll = hash(i, seed);
    const colour = SPINES[Math.floor(hash(seed, i) * SPINES.length)]!;
    if (roll > 0.9 && bx + 13 < x + w) {
      // A pile lying down with something on top.
      for (let k = 0; k < 3; k++) {
        const c = SPINES[(i + k * 3 + seed) % SPINES.length]!;
        p.box(bx + k * 0.6, y + h - (k + 1) * h * 0.2, 12 - k, h * 0.2 - 0.4, k ? c : celShade(c, 0.12), 0.6);
      }
      bx += 14;
      continue;
    }
    if (roll < 0.06) {
      bx += 4;
      continue;
    }
    const bw = 4 + hash(i, seed + 5) * 3.2;
    const tall = h * (0.7 + hash(seed + 2, i) * 0.26);
    if (bx + bw > x + w - 0.6) break;
    p.box(bx, y + h - tall, bw - 0.5, tall, celShade(colour, 0.24), 0.8);
    p.box(bx, y + h - tall, bw * 0.62, tall, colour, 0.8);
    p.rect(bx + 0.4, y + h - tall * 0.78, bw - 1.3, 1.1, "rgba(255,240,205,0.65)");
    bx += bw;
  }
}

/** A bookcase: a lit top, thick sides, `rows` deep shelves of books. */
export function bookcase(p: Paint, { x, y, w, h }: Box, wood: string, rows = 3, seed = Math.round(x + y)) {
  p.shadow(x, y + 3, w, h - 3, 3);
  // Four fillings make a library: a wall of cases is a few sprites.
  const filling = Math.floor(hash(seed, rows) * 4);
  const key = `bookcase-${wood}-${w}-${h}-${rows}-${filling}`;
  stamp(p, key, x, y, w, h, (q, ox, oy) => bookcaseAt(q, { x: ox, y: oy, w, h }, wood, rows, filling * 31));
}

function bookcaseAt(p: Paint, { x, y, w, h }: Box, wood: string, rows: number, seed: number) {
  p.box(x, y, w, h, celShade(wood, 0.24), 2);
  p.box(x, y, w - 1.6, h, wood, 2);
  p.box(x - 1, y, w + 2, 3.4, shade(wood, 0.12), 1.4);
  const row = (h - 7) / rows;
  for (let r = 0; r < rows; r++) {
    const top = y + 4 + r * row;
    const inner = row - 2.6;
    p.rect(x + 2.6, top, w - 5.4, inner, celShade(wood, 0.62));
    p.rect(x + 2.6, top, w - 5.4, 1.8, celShade(wood, 0.8));
    books(p, x + 3, top + 1.4, w - 6.4, inner - 1.4, seed + r * 13);
    p.rect(x + 1.4, top + inner, w - 3.4, 2.4, shade(wood, 0.08));
    p.rect(x + 1.4, top + inner + 1.7, w - 3.4, 0.9, celShade(wood, 0.3));
  }
}

/** A gas-station style drinking fountain: a stone bowl of water on a turned pedestal. */
export function drinkingFountain(p: Paint, { x, y, w, h }: Pick<RoomObject, "x" | "y" | "w" | "h">) {
  const stone = "#cdc7ba";
  const cx = x + w / 2;
  p.contact(cx, y + h, w * 0.62, 5, 0.32);
  p.box(cx - w * 0.38, y + h - 7, w * 0.76, 7, under(stone, 0.28), 2);
  p.box(cx - w * 0.38, y + h - 8.4, w * 0.76, 5, stone, 2);
  p.box(cx - w * 0.2, y + h * 0.34, w * 0.4, h * 0.54, under(stone, 0.24), 3);
  p.box(cx - w * 0.2, y + h * 0.34, w * 0.23, h * 0.54, stone, 3);
  p.ellipse(cx, y + h * 0.31, w * 0.46, h * 0.16, under(stone, 0.3));
  p.ellipse(cx, y + h * 0.22, w / 2, h * 0.17, under(stone, 0.16));
  p.ellipse(cx, y + h * 0.19, w / 2, h * 0.165, shade(stone, 0.05));
  p.ellipse(cx, y + h * 0.2, w / 2 - 4, h * 0.12, "#3f8fbe");
  p.ellipse(cx, y + h * 0.215, w / 2 - 5.4, h * 0.095, "#7cc7e6");
  p.stroke("rgba(255,255,255,0.7)", 0.9, (c) => c.ellipse(cx - 1, y + h * 0.215, w * 0.2, h * 0.045, 0, 2.6, 4.6));
  p.box(cx - 2.2, y + h * 0.06, 4.4, h * 0.11, "#8d959d", 1.6);
  p.stroke("#d9f1fb", 1.6, (c) => {
    c.moveTo(cx, y + h * 0.07);
    c.quadraticCurveTo(cx + 5, y - 1, cx + 8, y + h * 0.19);
  });
  p.stroke(rgba("#ffffff", 0.5), 0.8, (c) => {
    c.moveTo(cx + 5, y + h * 0.23);
    c.lineTo(cx + 11, y + h * 0.23);
  });
}

/** A parked forklift side on, facing right: 104 wide, 78 tall, its wheels on `floor`, its left end at `x`. */
export function forklift(p: Paint, x: number, floor: number) {
  p.shadow(x, floor - 74, 72, 74, 14);
  const yellow = "#efbb2c";
  const dark = "#33383f";
  p.contact(x + 42, floor, 46, 7, 0.34);
  p.contact(x + 88, floor - 1, 18, 3.6, 0.26);
  // The overhead guard's far posts, the seat and the wheel inside it.
  for (const px of [x + 19, x + 55]) rod(p, px, floor - 36, px + 1, floor - 72, 2.4, celShade(dark, 0.3));
  p.box(x + 18, floor - 52, 6, 17, dark, 2.4);
  p.box(x + 18, floor - 39, 19, 6, dark, 2.4);
  p.rect(x + 19, floor - 38.6, 15, 1, "rgba(255,255,255,0.25)");
  rod(p, x + 50, floor - 34, x + 44, floor - 46, 2, dark);
  p.stroke(RUBBER, 2, (c) => c.ellipse(x + 43, floor - 47, 2, 5, 0.5, 0, Math.PI * 2));
  // The body: a heavy tail, the engine cover, the front cowl.
  const body = (o: number) => (c: Parameters<Parameters<Paint["shape"]>[2]>[0]) => {
    c.moveTo(x + 2, floor - 10 - o);
    c.lineTo(x + 2, floor - 25);
    c.quadraticCurveTo(x + 2, floor - 36, x + 13, floor - 36);
    c.lineTo(x + 38, floor - 36);
    c.lineTo(x + 41, floor - 22);
    c.lineTo(x + 49, floor - 22);
    c.lineTo(x + 51, floor - 36);
    c.lineTo(x + 58, floor - 36);
    c.quadraticCurveTo(x + 64, floor - 34, x + 64, floor - 26);
    c.lineTo(x + 64, floor - 10 - o);
    c.closePath();
  };
  const box = { x, y: floor - 38, w: 68, h: 34 };
  p.shape(box, celShade(yellow, 0.28), body(0));
  p.shape(box, yellow, body(6));
  p.rect(x + 13, floor - 35.4, 23, 1, "rgba(255,255,255,0.6)");
  p.box(x + 2, floor - 21, 9, 11, dark, [3, 1, 1, 3]);
  p.box(x + 14, floor - 29, 15, 6, celShade(yellow, 0.36), 1.4);
  p.stroke(yellow, 0.9, (c) => {
    for (let i = 0; i < 4; i++) {
      c.moveTo(x + 17 + i * 3, floor - 28);
      c.lineTo(x + 17 + i * 3, floor - 24);
    }
  });
  p.box(x + 1, floor - 28, 2.6, 5, "#d8383f", 1);
  // Near posts and the roof.
  rod(p, x + 14, floor - 35, x + 18, floor - 74, 3, dark);
  rod(p, x + 60, floor - 35, x + 55, floor - 74, 3, dark);
  p.box(x + 13, floor - 78, 48, 5, celShade(dark, 0.3), 2);
  p.box(x + 13, floor - 78, 46, 3.4, shade(dark, 0.08), 2);
  p.ellipse(x + 20, floor - 79, 2.6, 2.4, "#f28b30");
  for (const [wx, r] of [
    [x + 15, 8],
    [x + 52, 10],
  ] as const) {
    p.ellipse(wx, floor - r + 1, r, r, RUBBER);
    p.ellipse(wx, floor - r + 1, r * 0.56, r * 0.56, "#c4cbd2");
    p.ellipse(wx + 0.6, floor - r + 1.6, r * 0.42, r * 0.42, "#8a939c");
    p.ellipse(wx, floor - r + 1, r * 0.17, r * 0.17, dark);
  }
  // Mast, chain, carriage and forks.
  p.box(x + 66, floor - 74, 7, 72, celShade(dark, 0.3), 1.4);
  p.box(x + 66, floor - 74, 3.4, 72, shade(dark, 0.14), 1.4);
  p.rect(x + 70, floor - 70, 0.9, 56, "#aeb6be");
  p.box(x + 73, floor - 24, 4, 21, "#59616b", 1);
  p.box(x + 75, floor - 5, 29, 3.4, "#7d8791", [0, 1, 1.4, 1]);
  p.rect(x + 76, floor - 5, 26, 0.9, "#dbe1e6");
}
