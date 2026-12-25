import type { Ctx, Point } from "./act-body";
import { celShade } from "./cel";

/**
 * What acts hold (act-food.ts, act-things.ts), drawn at the origin with the hand's grip at its middle, in body
 * units (a head is 24 across). Flat colour, one shade step to the lower right, no outline. `left` runs from 1
 * whole to 0 eaten: bites come off the top with a wavy edge.
 */

const TAU = Math.PI * 2;

export const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) => {
  if (w <= 0 || h <= 0) return;
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fill();
};
export const oval = (c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fill();
};
export const line = (c: Ctx, w: number, colour: string, ...p: number[]) => {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.stroke();
};
/** Paints `draw` at `at`, turned. */
export const place = (c: Ctx, at: Point, turn: number, draw: () => void, scale = 1) => {
  c.save();
  c.translate(at.x, at.y);
  if (turn !== 0) c.rotate(turn);
  if (scale !== 1) c.scale(scale, scale);
  draw();
  c.restore();
};

// ---------------------------------------------------------------------------------------------
// Food
// ---------------------------------------------------------------------------------------------

/** Scallops along a bitten edge, `w` wide at height `y`, in the colour of what is inside. */
function bitten(c: Ctx, w: number, y: number, inside: string) {
  c.fillStyle = inside;
  c.beginPath();
  c.moveTo(-w / 2, y + 1.4);
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + (w / 3) * i;
    c.quadraticCurveTo(x + w / 6, y - 1.1 + (i % 2) * 0.7, x + w / 3, y + 0.5);
  }
  c.lineTo(w / 2, y + 1.4);
  c.closePath();
  c.fill();
}

export type Snack = "choc" | "chips" | "bread" | "cookie" | "wafer";
export const SNACKS: readonly Snack[] = ["choc", "chips", "bread", "cookie", "wafer"];
/** The wrapper's colour and its lighter half, for the scrap that is left. */
export const WRAP: Readonly<Record<Snack, readonly [string, string]>> = {
  choc: ["#7a3fb0", "#a874d8"],
  chips: ["#e8912c", "#f7c164"],
  bread: ["#e9dcc2", "#fbf3e2"],
  cookie: ["#c8323a", "#e96a6e"],
  wafer: ["#2f8f5f", "#64be8c"],
};
export const CRUMB: Readonly<Record<Snack, string>> = {
  choc: "#5a3420",
  chips: "#f0c04c",
  bread: "#d89a52",
  cookie: "#c08646",
  wafer: "#e0b878",
};

/** A snack in the hand. `open` 0 sealed .. 1 the wrapper folded down. */
export function drawSnack(c: Ctx, kind: Snack, left: number, open: number) {
  const [wrap, lit] = WRAP[kind];
  if (kind === "chips") {
    // A pillow bag; what is left is in the bag, the hand goes in.
    const puff = 0.75 + 0.25 * left;
    box(c, -5.4, -7.4 + (1 - puff) * 3, 10.8, 13.4 * puff, 2.2, celShade(wrap, 0.24));
    box(c, -5.4, -7.4 + (1 - puff) * 3, 9.2, 12.6 * puff, 2.2, wrap);
    oval(c, -0.4, -0.4, 3, 2.6, lit);
    oval(c, -0.4, -0.4, 1.7, 1.2, "#fff4d8", -0.4);
    box(c, -5.6, 5 - (1 - puff) * 2, 11.2, 1.3, 0.4, lit);
    if (open > 0.05) {
      box(c, -4.6, -8 + (1 - puff) * 3, 9.2, 1.8, 0.6, "#5c3a14");
      line(c, 0.9, lit, -5.2, -8.4 + (1 - puff) * 3, -2, -7.6, 1, -8.6, 5.2, -7.8);
    } else box(c, -5.6, -8 + (1 - puff) * 3, 11.2, 1.3, 0.4, lit);
    return;
  }
  const tall = kind === "cookie" ? 8.6 : 12.4;
  const w = kind === "cookie" ? 8.8 : kind === "bread" ? 7.6 : 6;
  const top = -tall / 2 - 1.6;
  // What is inside shows as the wrapper comes down.
  const inner = tall * (0.28 + 0.72 * left);
  const y = top + tall - inner;
  const down = top + tall * (0.1 + 0.52 * open);
  if (open > 0.02 && left > 0.02) {
    const [body, dark, fill] = (
      {
        choc: ["#6b3f26", "#4c2a18", "#8a5434"],
        bread: ["#e0a45a", "#b97a38", "#fbeecb"],
        cookie: ["#d29a58", "#a8743a", "#e5b97c"],
        wafer: ["#e6bd7c", "#bd8f50", "#f6dfae"],
        chips: ["", "", ""],
      } as const
    )[kind];
    if (kind === "cookie") {
      c.save();
      c.beginPath();
      c.rect(-w, y, w * 2, tall);
      c.clip();
      oval(c, 0.2, top + tall / 2 + 0.2, w / 2, tall / 2, dark);
      oval(c, 0, top + tall / 2, w / 2 - 0.3, tall / 2 - 0.4, body);
      for (const [x, v] of [
        [-1.8, -1.6],
        [1.6, -0.4],
        [-0.6, 1.8],
        [2, 2],
        [0.6, -2.4],
      ] as const)
        // prettier-ignore
        oval(c, x, top + tall / 2 + v, 0.85, 0.75, "#4c2a18");
      c.restore();
    } else {
      box(c, -w / 2, y, w, inner, left > 0.98 ? 1.6 : 0.4, dark);
      box(c, -w / 2, y, w - 1.2, inner, left > 0.98 ? 1.6 : 0.4, body);
      if (kind === "choc")
        for (let v = top + 3.1; v < top + tall; v += 3.1) if (v > y) box(c, -w / 2, v, w, 0.5, 0, dark);
      if (kind === "wafer")
        for (let v = top + 1.6; v < top + tall; v += 1.7) if (v > y) box(c, -w / 2, v, w, 0.55, 0, "#7a4a28");
      if (kind === "bread" && left > 0.98) oval(c, -0.8, y + 1.6, 1.8, 0.8, "#f3cf90");
    }
    if (left < 0.98) bitten(c, kind === "cookie" ? w * 0.86 : w, y, fill);
  }
  // The wrapper: up to the top while sealed, folded back in two flaps once open.
  const low = top + tall + 1.4;
  const from = open < 0.02 ? top - 1.4 : down;
  box(c, -w / 2 - 0.7, from, w + 1.4, low - from, 0.9, celShade(wrap, 0.24));
  box(c, -w / 2 - 0.7, from, w, low - from - 0.6, 0.9, wrap);
  box(c, -w / 2 + 0.6, from + (low - from) * 0.4, w - 2.4, 1.5, 0.6, lit);
  if (open < 0.02) {
    line(c, 1, lit, -w / 2 - 0.4, top - 1.6, w / 2 + 0.4, top - 1.6);
    line(c, 1, lit, -w / 2 - 0.4, low, w / 2 + 0.4, low);
  } else {
    c.fillStyle = lit;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * (w / 2 + 0.7), from + 0.2);
      c.quadraticCurveTo(s * (w / 2 + 3 * open), from + 0.6, s * (w / 2 + 2.4 * open), from + 3.4 * open);
      c.lineTo(s * (w / 2 + 0.6), from + 2.2);
      c.closePath();
      c.fill();
    }
  }
}
/** The scrap that is left: a crumpled ball. */
export function drawScrap(c: Ctx, wrap: readonly [string, string], k = 1) {
  const r = 2.5 * k;
  c.fillStyle = celShade(wrap[0], 0.2);
  c.beginPath();
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * TAU;
    const q = r * (i % 2 ? 1.08 : 0.82);
    c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  c.fill();
  oval(c, -r * 0.24, -r * 0.24, r * 0.62, r * 0.54, wrap[0]);
  line(c, 0.5, wrap[1], -r * 0.6, -r * 0.2, 0, -r * 0.5, r * 0.4, 0);
}
/** A soda can; `open` shows the hole. */
export function drawCan(c: Ctx, colour: string, open: number) {
  box(c, -3, -5.6, 6, 11.2, 1.3, celShade(colour, 0.26));
  box(c, -3, -5.6, 4.7, 11.2, 1.3, colour);
  box(c, -3, -1.6, 6, 2.6, 0, "rgba(255,255,255,0.86)");
  box(c, -2.6, -6.3, 5.2, 1.3, 0.6, "#d3dae0");
  if (open > 0.5) box(c, -0.8, -6.3, 1.9, 0.6, 0.3, "#30363d");
  box(c, -2.1, -4.7, 0.8, 8.4, 0.4, "rgba(255,255,255,0.5)");
}
/** A lunch box with rice, an egg and greens; `left` how much, `lid` 0 off .. 1 on. */
export function drawLunch(c: Ctx, left: number, lid: number) {
  box(c, -7.2, -1.6, 14.4, 6.6, 1.8, celShade("#d9534a", 0.26));
  box(c, -7.2, -1.6, 13, 6, 1.8, "#d9534a");
  box(c, -7.6, -2.6, 15.2, 2, 0.9, "#f3efe6");
  if (lid < 0.5) {
    const h = 2.6 * left;
    if (left > 0.02) {
      oval(c, -2.6, -2.5, 3.8 * (0.5 + 0.5 * left), 0.4 + h * 0.5, "#fffdf5");
      if (left > 0.35) {
        oval(c, 2.4, -2.7, 2.4, 0.4 + h * 0.4, "#fff7df");
        oval(c, 2.3, -3 - h * 0.1, 1.1, 0.8, "#f5b52e");
      }
      oval(c, 5.4, -2.5, 1.3, 0.3 + h * 0.34, "#5fae58");
    }
  } else {
    box(c, -7.4, -4.2, 14.8, 2.4, 1, "#a8d8ea");
    box(c, -6.4, -4.2, 5, 0.8, 0.4, "rgba(255,255,255,0.7)");
  }
}
/** A spoon from the grip at the origin, its bowl up and forward; `full` 0..1. */
export function drawSpoon(c: Ctx, full: number) {
  line(c, 0.95, "#aeb8c1", 0, 1.6, 0, -4.4);
  oval(c, 0, -5.6, 1.5, 1.9, "#c9d1d8");
  if (full > 0.1) oval(c, 0, -6.2, 1.5 * full, 1.3 * full, "#fffdf5");
}
/** Crumbs falling from `at` since `ms`. */
export function drawCrumbs(c: Ctx, at: Point, floor: number, ms: number, colour: string, seed: number) {
  if (ms < 0 || ms > 620) return;
  const s = ms / 1000;
  c.fillStyle = colour;
  for (let i = 0; i < 4; i++) {
    const vx = Math.sin(seed * 9 + i * 2.4) * 13;
    const y = at.y + 2 + s * (10 + i * 5) + 190 * s * s;
    if (y > floor) continue;
    const r = 0.45 + (i % 3) * 0.18;
    c.fillRect(at.x + vx * s - r, y - r, r * 2, r * 2);
  }
}

// ---------------------------------------------------------------------------------------------
// Things
// ---------------------------------------------------------------------------------------------

export function drawHandset(c: Ctx, colour = "#2f353d") {
  line(c, 2.3, celShade(colour, 0.2), 0.5, -4.2, 1.6, 0, 0.5, 4.2);
  line(c, 2.1, colour, 0, -4.2, 1.1, 0, 0, 4.2);
  oval(c, -0.7, -4.6, 1.6, 1.5, colour);
  oval(c, -0.7, 4.6, 1.6, 1.5, colour);
}
export function drawSheet(c: Ctx, w = 9, h = 11, ink = true) {
  box(c, -w / 2 + 0.4, -h + 0.5, w, h, 0.5, "rgba(40,34,60,0.18)");
  box(c, -w / 2, -h, w, h, 0.5, "#ffffff");
  if (!ink) return;
  c.fillStyle = "#9aa5b4";
  for (let i = 0; i < 5; i++) c.fillRect(-w / 2 + 1.2, -h + 1.8 + i * 1.7, w - (i === 4 ? 5 : 2.4), 0.6);
  c.fillStyle = "#e4182a";
  c.fillRect(-w / 2 + 1.2, -h + 0.7, 1.6, 0.8);
}
/** An open book, both covers; `turn` 0..1 a page on its way over. */
export function drawBook(c: Ctx, cover: string, turn: number) {
  for (const s of [-1, 1]) {
    c.fillStyle = s < 0 ? cover : celShade(cover, 0.18);
    c.beginPath();
    c.moveTo(0, -5);
    c.lineTo(s * 7.4, -6.2);
    c.lineTo(s * 7.4, 3.2);
    c.lineTo(0, 4.4);
    c.closePath();
    c.fill();
    c.fillStyle = s < 0 ? "#fffdf6" : "#efe9dc";
    c.beginPath();
    c.moveTo(0, -4.4);
    c.quadraticCurveTo(s * 3.4, -6.4, s * 6.7, -5.4);
    c.lineTo(s * 6.7, 2.4);
    c.quadraticCurveTo(s * 3.4, 1.6, 0, 3.6);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(90,96,110,0.5)";
    for (let i = 0; i < 3; i++) c.fillRect(s < 0 ? -5.6 : 1.4, -3.4 + i * 1.9, 4.2 - (i === 2 ? 1.4 : 0), 0.5);
  }
  if (turn > 0.01 && turn < 0.99) {
    const x = Math.cos(turn * Math.PI) * 6.6;
    const rise = Math.sin(turn * Math.PI) * 3.4;
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.moveTo(0, -4.4);
    c.quadraticCurveTo(x * 0.5, -6 - rise, x, -5.2 - rise);
    c.lineTo(x, 2.4 - rise);
    c.quadraticCurveTo(x * 0.5, 1.4 - rise, 0, 3.6);
    c.closePath();
    c.fill();
  }
}
export function drawWateringCan(c: Ctx, tip: number) {
  // A watering can, its spout to the right: `tip` turns it from the handle.
  c.save();
  c.rotate(tip);
  line(c, 1.1, "#2f7f63", -3.6, -3.4, -5.2, 0.4, -3.2, 3.4);
  line(c, 1.7, "#2f7f63", 2.6, 2.2, 7, -2.6);
  oval(c, 7.4, -3, 1.9, 0.9, "#57b791", 0.85);
  box(c, -3.6, -2.6, 7, 7.2, 1.3, celShade("#3f9d7b", 0.24));
  box(c, -3.6, -2.6, 5.4, 7.2, 1.3, "#3f9d7b");
  line(c, 1.1, "#2f7f63", -2.6, -2.8, 0, -5, 2.6, -2.8);
  c.restore();
}
/** Drops falling from `at`. */
export function drawPour(c: Ctx, at: Point, down: number, now: number, colour = "#8fd3f2") {
  c.fillStyle = colour;
  for (let i = 0; i < 7; i++) {
    const u = (((now / 420 + i / 7) % 1) + 1) % 1;
    const x = at.x + ((i % 3) - 1) * 1.1 + u * 1.4;
    c.fillRect(x - 0.45, at.y + u * u * down, 0.9, 1.7);
  }
}
/** Seed or feed let go from `at` over the first part of a throw, `ms` since. */
export function drawPinch(c: Ctx, at: Point, dir: number, down: number, ms: number, colour: string) {
  if (ms < 0 || ms > 900) return;
  const s = ms / 1000;
  c.fillStyle = colour;
  for (let i = 0; i < 8; i++) {
    const late = s - (i % 4) * 0.05;
    if (late < 0) continue;
    const y = at.y + (-16 + (i % 3) * 5) * late + 120 * late * late;
    if (y - at.y > down) continue;
    c.fillRect(at.x + dir * (6 + i * 3.4) * late * 2 - 0.5, y - 0.5, 1, 1);
  }
}
export function drawPen(c: Ctx, colour = "#2f6fd0") {
  line(c, 1.1, colour, 1.6, -4, -0.4, 1.2);
  line(c, 0.8, "#23272e", -0.5, 1.4, -0.9, 2.4);
}
export function drawRemote(c: Ctx) {
  box(c, -1.7, -5.6, 3.4, 9, 1, "#2b3038");
  oval(c, 0, -4, 0.7, 0.7, "#e4182a");
  c.fillStyle = "#8b95a1";
  for (let i = 0; i < 6; i++) c.fillRect(-1 + (i % 2) * 1.3, -2.4 + Math.floor(i / 2) * 1.5, 0.8, 0.8);
}
export function drawPad(c: Ctx) {
  box(c, -6.2, -3, 12.4, 6.2, 2.8, "#2f353e");
  oval(c, -3.2, -0.2, 1.6, 1.6, "#565f6b");
  oval(c, 3.2, -0.2, 1.6, 1.6, "#565f6b");
  line(c, 0.6, "#8b95a1", 0, -3, 0, -8);
}
export function drawCoin(c: Ctx, spin: number) {
  oval(c, 0, 0, Math.max(0.5, 2 * Math.abs(Math.cos(spin))), 2, "#c98f1e");
  oval(c, -0.2, -0.2, Math.max(0.3, 1.5 * Math.abs(Math.cos(spin))), 1.5, "#f6cd4c");
}
export function drawPlaster(c: Ctx) {
  box(c, -3, -1.2, 6, 2.4, 1.2, "#e8b98a");
  box(c, -1.1, -1.2, 2.2, 2.4, 0.2, "#f6dcc0");
}
export function drawBoxed(c: Ctx, colour = "#c39460") {
  box(c, -6, -4.6, 12, 9.2, 0.8, celShade(colour, 0.2));
  box(c, -6, -4.6, 12, 3, 0.8, colour);
  box(c, -1.1, -4.6, 2.2, 9.2, 0, "#e9d6b0");
}
/** Little lines or stars of a reaction round a head at (0, `y`): `k` 0..1 through it. */
export function drawBurst(c: Ctx, y: number, k: number, colours: readonly string[], n = 7) {
  if (k <= 0 || k >= 1) return;
  const e = 1 - (1 - k) ** 3;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.08 + (0.84 * i) / (n - 1));
    const r = 17 + e * 11;
    const s = (1 - k) * 2.2;
    const x = Math.cos(a) * r;
    const v = y + Math.sin(a) * r;
    c.fillStyle = colours[i % colours.length]!;
    c.beginPath();
    c.moveTo(x, v - s * 1.5);
    c.lineTo(x + s * 0.5, v - s * 0.5);
    c.lineTo(x + s * 1.5, v);
    c.lineTo(x + s * 0.5, v + s * 0.5);
    c.lineTo(x, v + s * 1.5);
    c.lineTo(x - s * 0.5, v + s * 0.5);
    c.lineTo(x - s * 1.5, v);
    c.lineTo(x - s * 0.5, v - s * 0.5);
    c.closePath();
    c.fill();
  }
}
