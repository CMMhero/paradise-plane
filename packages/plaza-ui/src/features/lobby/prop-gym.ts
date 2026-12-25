import type { RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { benchAt, bikeAt, crossAt, pullupAt, rowerAt, squatAt } from "./gym-geometry";
import { CHROME, EDGE, RUBBER, grain, panel, rod, slab } from "./prop-kit";
import { rgba, shade, type Paint } from "./room-art-kit";

/**
 * The gym's machines, still parts only. Belts, flywheels, arms, bars, the bag and whatever is in
 * someone's hands are drawn live over these (gym-props.ts); both sides read gym-geometry.ts, so
 * nothing here may move a hub, a bar's hooks or a seat.
 */

type Painter = (p: Paint, o: RoomObject) => void;

const FRAME = "#59636f";
const PALE = "#aeb8c2";
const SHELL = "#e3e8ec";
const INK = "#22262c";
const RED = "#d2453b";
const GLOW = "#7ee0ff";

/** A little lit console on its stem, its lower middle at (`x`, `y`), turned to whoever uses it. */
function readout(p: Paint, x: number, y: number, w = 11, h = 8) {
  p.box(x - w / 2, y - h, w, h, celShade(INK, 0.3), 1.6);
  p.box(x - w / 2, y - h, w - 1, h - 1, "#343b45", 1.6);
  p.box(x - w / 2 + 1.4, y - h + 1.3, w - 3.6, h - 3.6, "#0f2f3f", 0.8);
  p.stroke(GLOW, 0.8, (c) => {
    c.moveTo(x - w / 2 + 2.4, y - 3.6);
    c.lineTo(x - 1, y - 5.4);
    c.lineTo(x + 0.6, y - 4);
    c.lineTo(x + w / 2 - 3, y - 5.8);
  });
}

/** A rubber foot on the floor. */
const skid = (p: Paint, x: number, floor: number, w: number) => {
  p.box(x, floor - 3.6, w, 3.6, celShade(RUBBER, 0.2), 1.6);
  p.box(x, floor - 3.6, w, 2.2, "#3a4049", 1.4);
};

/** The housing round a flywheel: a rim, a coloured disc; the spokes turn live. */
function flywheel(p: Paint, x: number, y: number, r: number, colour: string) {
  p.ellipse(x, y, r, r, celShade(FRAME, 0.4));
  p.ellipse(x - 0.5, y - 0.6, r - 0.8, r - 0.8, FRAME);
  p.ellipse(x, y, r - 2.8, r - 2.8, celShade(colour, 0.24));
  p.ellipse(x - 0.5, y - 0.5, r - 3.6, r - 3.6, colour);
}

export const treadmill: Painter = (p, { x, y, w, h }) => {
  p.shadow(x + 4, y + 14, w - 8, h - 16, 4);
  p.contact(x + w / 2, y + h, w * 0.5, 5, 0.3);
  // The deck: a rounded shroud, the belt let into it, alloy side rails.
  p.box(x + 2, y + 16, w - 4, h - 16, celShade(FRAME, 0.34), 6);
  p.box(x + 2, y + 16, w - 5.4, h - 18.4, FRAME, 6);
  p.box(x + 10, y + 18, w - 20, h - 26, "#22262b", 2);
  for (const rx of [x + 4, x + w - 9]) {
    p.box(rx, y + 18, 5, h - 23, celShade(PALE, 0.24), 2);
    p.box(rx, y + 18, 3.4, h - 24, PALE, 2);
    p.rect(rx + 0.8, y + 22, 0.9, h - 32, "rgba(255,255,255,0.5)");
  }
  p.text?.("RUN", x + w / 2, y + h - 5.2, 3.6, "rgba(255,255,255,0.6)", { spacing: 0.8 });
  // Uprights, handles in soft grip, and the console with its map.
  for (const ux of [x + 5, x + w - 9]) {
    p.box(ux, y + 4, 4, 24, celShade(PALE, 0.26), 1.8);
    p.box(ux, y + 4, 2.6, 24, PALE, 1.8);
  }
  for (const gx of [x - 1.4, x + w - 3.4]) p.box(gx, y + 5, 4.8, 13, RUBBER, 2.2);
  p.box(x, y - 1, w, 13, celShade(INK, 0.4), 4);
  p.box(x, y - 1, w - 1.4, 11.4, "#39414c", 4);
  p.rect(x + 4, y - 0.4, w - 10, 0.9, EDGE);
  p.box(x + w / 2 - 14, y + 1, 28, 8.4, "#0e1c27", 1.4);
  p.stroke(GLOW, 0.8, (c) => {
    c.moveTo(x + w / 2 - 11, y + 7);
    c.lineTo(x + w / 2 - 6, y + 4.4);
    c.lineTo(x + w / 2 - 1, y + 6);
    c.lineTo(x + w / 2 + 4, y + 3);
  });
  p.ellipse(x + w / 2 + 9.6, y + 5.2, 1.7, 1.7, "#e8584a");
  for (const s of [x + 7, x + w - 10]) p.ellipse(s, y + 5, 1.6, 1.6, "#5fe39a");
};

export const bike: Painter = (p, o) => {
  // Side on, facing right: the wheel, cranks and pedals turn live.
  const { cx, cy, gy, wx, wy } = bikeAt(o);
  p.shadow(cx - 14, gy - 30, 50, 26, 4);
  p.contact(cx + 9, gy, 30, 4.6, 0.32);
  skid(p, cx - 16, gy, 15);
  skid(p, wx - 4, gy, 17);
  rod(p, cx - 8, gy - 3, cx - 2, cy + 1, 4.2, FRAME);
  rod(p, cx - 1, cy, wx, wy, 5, SHELL);
  rod(p, wx, wy, wx + 4, gy - 3, 4, FRAME);
  // Seat post, a stitched saddle, the head tube and the drop bars.
  rod(p, cx - 1, cy, cx - 6, cy - 9, 4, CHROME);
  p.shape({ x: cx - 14, y: cy - 13, w: 16, h: 5 }, RUBBER, (c) => {
    c.moveTo(cx - 14, cy - 10);
    c.quadraticCurveTo(cx - 13, cy - 13.4, cx - 7, cy - 12.4);
    c.quadraticCurveTo(cx - 1, cy - 12, cx + 2, cy - 10.6);
    c.quadraticCurveTo(cx - 4, cy - 8, cx - 9, cy - 8.4);
    c.quadraticCurveTo(cx - 13, cy - 8, cx - 14, cy - 10);
    c.closePath();
  });
  p.stroke("rgba(255,255,255,0.3)", 0.7, (c) => {
    c.moveTo(cx - 12, cy - 11.6);
    c.quadraticCurveTo(cx - 7, cy - 12.2, cx - 1, cy - 11);
  });
  rod(p, wx, wy, cx + 8, cy - 18, 4.6, RED);
  rod(p, cx + 8, cy - 18, cx + 11, cy - 20.4, 3.2, CHROME);
  readout(p, cx + 18.5, cy - 22.4, 11, 8);
  flywheel(p, wx, wy, 10.8, RED);
};

export const crosstrainer: Painter = (p, o) => {
  // Side on, facing right; the wheel, the foot rails and the two arms move live.
  const { cx, gy, wx, wy } = crossAt(o);
  p.shadow(cx - 14, gy - 40, 58, 36, 4);
  p.contact(cx + 14, gy, 38, 4.8, 0.32);
  p.box(cx - 16, gy - 4.6, 62, 4.6, celShade(FRAME, 0.36), 2);
  p.box(cx - 16, gy - 4.6, 61, 3, FRAME, 2);
  skid(p, cx - 18, gy + 0.6, 10);
  skid(p, cx + 38, gy + 0.6, 10);
  // A shell over the drive, the mast and its console.
  p.shape({ x: wx - 14, y: wy - 15, w: 30, h: 30 }, celShade(SHELL, 0.24), (c) => {
    c.moveTo(wx - 12, gy - 4);
    c.quadraticCurveTo(wx - 15, wy - 14, wx + 1, wy - 14.4);
    c.quadraticCurveTo(wx + 15, wy - 14, wx + 14, gy - 4);
    c.closePath();
  });
  p.shape({ x: wx - 14, y: wy - 15, w: 26, h: 30 }, SHELL, (c) => {
    c.moveTo(wx - 12, gy - 4);
    c.quadraticCurveTo(wx - 15, wy - 14, wx, wy - 14.4);
    c.quadraticCurveTo(wx + 12, wy - 14, wx + 11, gy - 4);
    c.closePath();
  });
  rod(p, wx - 3, wy - 10, wx - 5, wy - 32, 4.6, FRAME);
  readout(p, wx - 5.5, wy - 31, 15, 10);
  flywheel(p, wx, wy, 11.6, "#4f9fd6");
};

export const rower: Painter = (p, o) => {
  const { foot, rail, gy, wx, wy } = rowerAt(o);
  p.shadow(o.x + 6, rail + 2, o.w - 14, 12, 4);
  p.contact(o.x + o.w / 2, gy, o.w * 0.48, 4.6, 0.32);
  rod(p, o.x + 13, rail + 8, o.x + 11, gy - 2, 4, FRAME);
  skid(p, o.x + 5, gy, 14);
  // The rail: a pale alloy beam with the seat's track along it; the seat slides live.
  p.box(o.x + 4, rail + 4, foot - o.x, 6, celShade(PALE, 0.3), 2.4);
  p.box(o.x + 4, rail + 4, foot - o.x, 3.6, shade(PALE, 0.08), 2);
  p.rect(o.x + 8, rail + 5.2, foot - o.x - 10, 0.8, "rgba(40,36,60,0.35)");
  skid(p, foot - 2, gy, 36);
  // Foot plates with straps, the fan in its cage.
  p.box(foot + 3, rail - 4, 14, 15, celShade(INK, 0.3), 3);
  p.box(foot + 3, rail - 4, 12, 13, "#3d4550", 3);
  p.box(foot + 3, rail + 0.6, 13, 2.6, RED, 1);
  rod(p, wx - 4, wy - 10, wx - 1, wy - 16, 3.4, FRAME);
  readout(p, wx - 0.5, wy - 15.4, 13, 9);
  flywheel(p, wx, wy, 14, "#2f74bd");
  p.stroke(rgba(shade(FRAME, -0.2), 0.7), 0.7, (c) => {
    for (const r of [11.6, 8]) c.arc(wx, wy, r, -0.6, Math.PI * 1.1);
  });
};

export const benchpress: Painter = (p, o) => {
  const { x, y, w, h } = o;
  const { cx, rack } = benchAt(o);
  p.shadow(cx - 15, y + 8, 30, h - 16, 6);
  p.contact(cx, y + h - 4, w * 0.44, 6, 0.32);
  // Uprights with rubber-lined hooks; the bar rests on them or is in someone's hands, live.
  for (const ux of [x + 16, x + w - 21]) {
    p.box(ux - 3, y + h - 6, 11, 4, celShade(FRAME, 0.4), 1.4);
    p.box(ux, rack - 14, 5, h - 12, celShade(FRAME, 0.34), 1.6);
    p.box(ux, rack - 14, 3.4, h - 12, shade(FRAME, 0.05), 1.6);
    p.ellipse(ux + 2, rack - 10, 0.9, 0.9, INK);
    p.box(ux - 2, rack + 1.4, 9, 3.4, RED, 1.4);
    p.box(ux - 2, rack + 1.4, 2.4, 6, celShade(RED, 0.2), 1);
  }
  // The bench: a padded top over its frame, legs showing at the near end.
  for (const lx of [cx - 11, cx + 6]) p.box(lx, y + h - 13, 5, 11, celShade(FRAME, 0.3), 1.4);
  const pad = "#c9473a";
  p.box(cx - 15, y + 6, 30, h - 14, celShade(pad, 0.32), 6);
  p.box(cx - 15, y + 6, 30, h - 18, pad, 6);
  p.stroke(celShade(pad, 0.3), 0.9, (c) => {
    c.roundRect(cx - 12, y + 9, 24, h - 24, 4);
    c.moveTo(cx - 12, y + 9 + (h - 24) * 0.42);
    c.lineTo(cx + 12, y + 9 + (h - 24) * 0.42);
  });
  p.box(cx - 11, y + 7, 16, 1.4, "rgba(255,255,255,0.36)", 0.7);
};

export const squat: Painter = (p, o) => {
  const { x, y, w, h } = o;
  const { rack } = squatAt(o);
  p.shadow(x + 4, y + h - 30, w - 8, 22, 8);
  // The platform: rubber either side of a wooden middle.
  p.box(x - 6, y + h - 16, w + 12, 18, celShade(RUBBER, 0.3), 2);
  p.box(x - 6, y + h - 16, w + 12, 14, "#31363e", 2);
  p.box(x + w * 0.24, y + h - 16, w * 0.52, 14, "#b98a58", 0);
  grain(p, x + w * 0.24, y + h - 16, w * 0.5, 13, "#b98a58", 3);
  // The cage: two uprights full of pin holes, braced across the top, safety arms in red.
  const steel = "#4a525d";
  p.box(x + 4, y - 1, w - 8, 7, celShade(steel, 0.34), 1.6);
  p.box(x + 4, y - 1, w - 8, 4.6, shade(steel, 0.06), 1.6);
  p.text?.("PARADISE GYM", x + w / 2, y + 1.6, 3.6, "#f4efe2", { spacing: 0.5, width: w - 26 });
  for (const ux of [x + 4, x + w - 11]) {
    p.box(ux, y, 7, h - 6, celShade(steel, 0.34), 1.6);
    p.box(ux, y, 5, h - 6, steel, 1.6);
    for (let hy = y + 10; hy < y + h - 18; hy += 7) p.ellipse(ux + 2.6, hy, 1, 1, "#1d2127");
    p.box(ux - 2, rack + 1.4, 11, 3.6, RED, 1.4);
    p.box(ux - 2, y + h - 34, 11, 3, "#e9b93f", 1.2);
    p.box(ux - 3, y + h - 9, 13, 4, celShade(steel, 0.4), 1.2);
  }
};

export const pullup: Painter = (p, o) => {
  const { x, w, h, y } = o;
  const { bar } = pullupAt(o);
  const foot = y + h;
  p.contact(x + w / 2, foot, w * 0.6, 4, 0.24);
  for (const ux of [x, x + w - 6]) {
    p.box(ux - 5, foot - 4.6, 16, 4.6, celShade(FRAME, 0.38), 1.8);
    p.box(ux - 5, foot - 4.6, 15, 3, FRAME, 1.8);
    p.box(ux, bar - 5, 6, foot - bar + 3, celShade(FRAME, 0.32), 2);
    p.box(ux, bar - 5, 4.2, foot - bar + 3, shade(FRAME, 0.06), 2);
    p.rect(ux + 1, bar - 2, 0.9, foot - bar - 6, "rgba(255,255,255,0.34)");
    // The dip handles, half way up.
    p.box(ux + (ux === x ? 5 : -9), bar + 30, 10, 3.4, RUBBER, 1.7);
  }
  rod(p, x - 2, bar, x + w + 2, bar, 4, CHROME);
  for (const gx of [x + 9, x + w - 22]) {
    p.box(gx, bar - 2.8, 13, 5.6, celShade(RUBBER, 0.2), 2.6);
    p.box(gx, bar - 2.8, 13, 3.4, "#3f4650", 2.4);
  }
};

/** The bag's stand; the bag and its chain swing live. */
export const punchbag: Painter = (p, { x, y, w, h }) => {
  const foot = y + h;
  p.contact(x + w + 4, foot - 1, w * 0.9, 4.6, 0.3);
  p.contact(x + w / 2, foot - 1, w * 0.6, 4, 0.24);
  p.box(x + w - 6, foot - 7, 30, 7, celShade(FRAME, 0.4), 2);
  p.box(x + w - 6, foot - 7, 28.6, 4.6, FRAME, 2);
  for (const bx of [x + w - 1, x + w + 18]) p.ellipse(bx, foot - 4.8, 1.2, 1.2, CHROME);
  p.box(x + w + 6, y - 8, 7, h + 4, celShade(FRAME, 0.32), 2);
  p.box(x + w + 6, y - 8, 4.8, h + 4, shade(FRAME, 0.06), 2);
  p.box(x + w / 2 - 5, y - 9, w / 2 + 18, 7, celShade(FRAME, 0.3), 2.4);
  p.box(x + w / 2 - 5, y - 9, w / 2 + 16.6, 4.6, shade(FRAME, 0.06), 2.4);
  rod(p, x + w - 4, y - 3, x + w + 7, y + 9, 3, FRAME);
  p.ellipse(x + w / 2, y - 2, 1.8, 1.8, CHROME);
};

/** A yoga mat rolled out, its far end still curled. */
export const yoga: Painter = (p, { x, y, w, h }) => {
  const mat = "#8d80df";
  p.box(x - 0.6, y + 5, w + 2, h - 3.4, "rgba(36,22,60,0.24)", 2.4);
  p.box(x, y + 4, w, h - 4, celShade(mat, 0.24), 2);
  p.box(x, y + 4, w, h - 5.4, mat, 2);
  p.stroke("rgba(255,255,255,0.17)", 0.8, (c) => {
    for (let ly = y + 15; ly < y + h - 5; ly += 4) {
      c.moveTo(x + 5, ly);
      c.lineTo(x + w - 5, ly);
    }
  });
  p.stroke("rgba(255,255,255,0.42)", 1, (c) => {
    c.roundRect(x + 3.4, y + 12, w - 6.8, h - 18, 2);
    c.moveTo(x + w / 2 + 6, y + h * 0.56);
    c.arc(x + w / 2, y + h * 0.56, 6, 0, Math.PI * 2);
  });
  p.box(x - 1, y, w + 2, 10, celShade(mat, 0.34), 5);
  p.box(x - 1, y, w + 2, 7, shade(mat, 0.07), 3.5);
  p.rect(x + 3, y + 1.4, w - 8, 1, "rgba(255,255,255,0.4)");
  p.stroke(celShade(mat, 0.4), 0.9, (c) => c.arc(x + w - 1, y + 4.8, 2, 0, Math.PI * 1.6));
};

/** The kettlebells' rack with two of its three; the yellow one is live, on the rack or in someone's hands. */
export const kettlebells: Painter = (p, { x, y, w, h }) => {
  p.shadow(x, y + h - 10, w, 10, 3);
  slab(p, x - 2, y + h - 11, w + 4, 6, 5, "#454d58", 2);
  for (const [i, colour] of [
    [1, "#2f9e6e"],
    [2, "#c8432f"],
  ] as const) {
    const kx = x + 10 + i * 20;
    const r = 6 + i;
    const cy = y + h - 6 - r;
    p.box(kx - r * 0.8, y + h - 7, r * 1.6, 1.8, "rgba(20,14,30,0.4)", 0.9);
    p.stroke(celShade(colour, 0.36), 3, (c) => c.arc(kx, cy - r * 0.9, r * 0.66, Math.PI * 0.94, Math.PI * 2.06));
    p.stroke(shade(colour, 0.05), 1.6, (c) => c.arc(kx - 0.4, cy - r * 0.94, r * 0.66, Math.PI, Math.PI * 1.7));
    p.ellipse(kx, cy, r, r, celShade(colour, 0.32));
    p.ellipse(kx - 0.7, cy - 0.7, r - 1, r - 1, colour);
    p.box(kx - r * 0.44, cy - r * 0.3, r * 0.88, r * 0.62, "#f4efe2", 0.8);
    p.text?.(String(8 + i * 4), kx, cy + 0.2, r * 0.56, "#2b3038", { weight: 800 });
  }
};

/** The dumbbell rack: two sloped shelves; the first two pairs are live. */
export function dumbbellRack(p: Paint, x: number, y: number, w: number, h: number) {
  const steel = "#454d58";
  p.shadow(x, y, w, h, 6);
  p.contact(x + w / 2, y + h + 2, w * 0.52, 5, 0.3);
  for (const lx of [x + 3, x + w - 9]) {
    p.box(lx, y + 4, 6, h, celShade(steel, 0.4), 1.4);
    p.box(lx, y + 4, 4, h, shade(steel, 0.04), 1.4);
  }
  slab(p, x, y + 1, w, 14, 5, steel, 2);
  p.box(x, y + h - 8, w, 7, celShade(steel, 0.36), 1.6);
  p.box(x, y + h - 8, w, 4.4, shade(steel, 0.03), 1.6);
  p.text?.("DUMBBELLS  2 - 24 KG", x + w / 2, y + h - 5.6, 3.6, "#cfd6dd", { spacing: 0.4 });
  for (let i = 2; i < 8; i++) {
    const dx = x + 10 + i * 18;
    const r = 4 + (i - 2) * 0.62;
    const cy = y + 9.4 - r * 0.3;
    p.rect(dx - 1, cy - 1.1, 12, 2.2, CHROME);
    for (const s of [0, 10]) {
      p.box(dx - 2 + s, cy - r, 4, r * 2, celShade("#343a43", 0.34), 1.2);
      p.box(dx - 2 + s, cy - r, 2.6, r * 2 - 0.8, "#454c57", 1.2);
      p.rect(dx - 1.4 + s, cy - r + 1.2, 0.7, r * 1.2, "rgba(255,255,255,0.34)");
    }
  }
}

/** The locker row: six steel doors with vents, a number and a pull, under one sloping top. */
export function lockerRow(p: Paint, x: number, y: number, w: number, h: number, n = 6) {
  p.shadow(x, y, w, h, 12);
  p.contact(x + w / 2, y + h + 1, w * 0.52, 7, 0.32);
  const step = w / n;
  p.box(x - 1, y - 5, w + 2, 9, celShade("#3f78b4", 0.3), 2);
  p.box(x - 1, y - 5, w + 2, 6, "#6fa3d6", 2);
  p.rect(x + 2, y - 4.4, w - 6, 0.9, EDGE);
  for (let i = 0; i < n; i++) {
    const lx = x + i * step + 0.5;
    const door = i % 2 ? "#4d8cc9" : "#447fbc";
    panel(p, lx, y + 2, step - 1.4, h - 8, door, 1.4, 1.6);
    p.stroke(celShade(door, 0.3), 0.8, (c) => c.roundRect(lx + 3.4, y + 6, step - 9, h - 17, 1.4));
    for (let s = 0; s < 4; s++) {
      p.box(lx + 9, y + 12 + s * 4.6, step - 20, 2.2, celShade(door, 0.42), 1);
      p.rect(lx + 9.6, y + 14.2 + s * 4.6, step - 21, 0.6, shade(door, 0.12));
    }
    p.box(lx + 9, y + 36, step - 20, 9, "#f5f1e6", 1);
    p.text?.(String(i + 1).padStart(2, "0"), lx + step / 2 - 1, y + 40.8, 5.4, "#2b4a6b");
    p.box(lx + step - 11.4, y + 56, 4.6, 14, celShade(CHROME, 0.3), 1.6);
    p.box(lx + step - 11.4, y + 56, 3, 13, CHROME, 1.4);
    p.ellipse(lx + step - 9.4, y + 74, 1.5, 1.5, "#d9b26a");
  }
  p.box(x, y + h - 5, w, 5, celShade(INK, 0.1), 1);
}

/** Rolled towels in an oak cubby. */
export function towelShelf(p: Paint, x: number, y: number, w: number, h: number) {
  const oak = "#c39460";
  p.shadow(x, y, w, h, 8);
  p.contact(x + w / 2, y + h, w * 0.56, 5, 0.3);
  p.box(x, y, w, h, celShade(oak, 0.26), 2);
  slab(p, x - 1, y - 3, w + 2, 6, 2, shade(oak, 0.05), 2);
  const rows = 3;
  const rh = (h - 9) / rows;
  for (let r = 0; r < rows; r++) {
    const ry = y + 6 + r * rh;
    p.box(x + 3, ry, w - 7, rh - 2.6, "#5e4331", 1);
    p.rect(x + 3, ry + rh - 2.8, w - 7, 1, shade(oak, 0.1));
    for (let i = 0; i < 4; i++) {
      const cx = x + 10.4 + i * ((w - 20) / 3);
      const cy = ry + rh * 0.52;
      const colour = ["#f7f4ec", "#8cc7de", "#f2cd6c", "#f7f4ec", "#7fbf9b"][(i + r * 2) % 5]!;
      p.ellipse(cx, cy, 6.6, 6.8, celShade(colour, 0.24));
      p.ellipse(cx - 0.4, cy - 0.5, 6, 6.1, colour);
      p.stroke(celShade(colour, 0.3), 0.9, (c) => {
        c.moveTo(cx + 3.6, cy);
        c.arc(cx, cy, 3.6, 0, Math.PI * 1.5);
        c.moveTo(cx + 1.4, cy + 0.4);
        c.arc(cx + 0.2, cy + 0.2, 1.3, 0, Math.PI * 1.5);
      });
    }
  }
}
