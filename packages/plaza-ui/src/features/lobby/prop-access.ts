import type { RoomObject } from "@plaza/contracts";
import { celShade } from "./cel";
import { MARK_RED, paintParadiseMark } from "./paradise-mark.ts";
import { CHROME, EDGE, IRON, OAK, rod, slab, WALNUT } from "./prop-kit";
import { rgba, shade, type Paint } from "./room-art-kit";

/**
 * Still art of the ways into Plaza's pages (contracts lobby-access.ts): the shop's counter with its
 * till and shelf of packs, the "Go to" screen on its stand, and the wall pieces that open your
 * profile, your level, SAP Lab, the season's Wrapped, your awards and the display settings. The
 * cashier is drawn live between shelf and counter (cashier-draw.ts), so the counter's middle stays
 * free of tall things.
 */

type Box = { x: number; y: number; w: number; h: number };
const INK = "#1d232c";
const GOLD = "#e3b341";

/** One foil pack standing on a shelf. */
function pack(p: Paint, x: number, y: number, foil: string) {
  p.box(x, y, 13, 18, celShade(foil, 0.26), 1.2);
  p.box(x, y, 11.8, 18, foil, 1.2);
  p.rect(x, y + 1.6, 11.8, 1, "rgba(255,255,255,0.5)");
  p.shape({ x: x + 1, y: y + 3, w: 9, h: 14 }, "rgba(255,255,255,0.32)", (c) => {
    c.moveTo(x + 4, y + 3);
    c.lineTo(x + 7.4, y + 3);
    c.lineTo(x + 4, y + 17.6);
    c.lineTo(x + 0.8, y + 17.6);
    c.closePath();
  });
  p.ellipse(x + 5.9, y + 10, 2.7, 2.7, "#fff4d8");
}

const FOILS = ["#e25c52", "#4b83c4", "#e7a93c", "#5aa776", "#8f6fd1", "#e77cc6"] as const;

/** The shop: a lit sign and two shelves of packs against the staff's floor, then the counter with the till. */
export function shop(p: Paint, { x, y, w, h }: RoomObject) {
  const foot = y + 68;
  p.shadow(x + 8, foot - 18, w - 16, 18, 10);
  p.contact(x + w / 2, foot + 1, w * 0.48, 5, 0.3);
  // The shelf's back and its two boards.
  p.box(x + 8, y + 16, w - 16, foot - y - 16, celShade(WALNUT, 0.4), 2);
  p.box(x + 11, y + 19, w - 22, foot - y - 22, celShade(WALNUT, 0.22), 1);
  for (const [i, sy] of [y + 41, y + 65].entries()) {
    for (let k = 0; k < 9; k++)
      if ((k + i) % 5 !== 4) pack(p, x + 16 + k * 17, sy - 18, FOILS[(k * 2 + i * 3) % FOILS.length]!);
    p.box(x + 11, sy, w - 22, 3.4, celShade(OAK, 0.24), 0.8);
    p.box(x + 11, sy, w - 22, 2.2, OAK, 0.8);
  }
  // The sign over it: red, lit from above, the mark and the word.
  p.box(x, y, w, 18, celShade("#c8322d", 0.3), 3);
  p.box(x, y, w, 16, "#c8322d", 3);
  p.rect(x + 4, y + 1.4, w - 8, 1, EDGE);
  p.box(x + 5, y + 3, 16, 10.6, "#ffffff", 2);
  paintParadiseMark(p, x + 13, y + 8.3, 7.4, MARK_RED, "#ffffff");
  p.text?.("PLAZA SHOP", x + w / 2 + 8, y + 8.4, 9, "#ffffff", { weight: 700, spacing: 1 });
  p.glow(x + w / 2, y + 26, w * 0.5, "#ffe2b0", 0.3, 0.5);

  // The counter: an oak top on a white front with a red band.
  const top = y + 120;
  const front = y + h;
  p.shadow(x, top + 8, w, front - top - 8, 9);
  p.contact(x + w / 2, front + 1, w * 0.52, 6, 0.34);
  p.box(x + 4, front - 4, w - 8, 4, "#24272c", 1);
  p.box(x, top + 12, w, front - top - 15, celShade("#f2efe8", 0.2), [0, 0, 3, 3]);
  p.box(x, top + 12, w - 2, front - top - 17, "#f2efe8", [0, 0, 3, 3]);
  p.rect(x, top + 24, w - 2, 5, "#c8322d");
  for (let i = 1; i < 4; i++) p.rect(x + (i * w) / 4, top + 14, 0.8, front - top - 20, "rgba(60,50,70,0.18)");
  paintParadiseMark(p, x + w / 2, top + 26.5, 13, MARK_RED, "#f2efe8");
  slab(p, x - 3, top, w + 6, 13, 4, OAK, 3);
  till(p, x + w / 2 + 18, top + 8);
  // A basket of single packs and the card reader.
  p.box(x + 16, top - 2, 34, 10, celShade("#b98a52", 0.3), [1, 1, 4, 4]);
  for (const [i, dx] of [0, 9, 18].entries()) pack(p, x + 18 + dx, top - 13, FOILS[i + 2]!);
  p.box(x + 16, top, 34, 8, "#c79a62", [1, 1, 4, 4]);
  p.rect(x + 16, top + 3, 34, 0.9, "rgba(90,55,25,0.35)");
  p.box(x + 140, top + 2, 10, 7, IRON, 1.4);
  p.box(x + 141.4, top + 3, 7, 3, "#9fe0c0", 0.6);
  // Her name plate; the name on it is live.
  p.box(x + w / 2 - 20, top + 14.6, 40, 8.4, celShade("#d9b26a", 0.3), 1.4);
  p.box(x + w / 2 - 20, top + 14.6, 39, 7.4, "#e6c480", 1.4);
}

/** The till: its screen faces the cashier, its drawer and the slip of paper face us. */
function till(p: Paint, x: number, base: number) {
  p.contact(x + 18, base + 1, 20, 3, 0.3);
  p.box(x, base - 10, 37, 11, celShade("#4d555f", 0.3), 2);
  p.box(x, base - 10, 35.4, 9.6, "#4d555f", 2);
  p.box(x + 4, base - 6, 28, 3.6, "#5f6873", 0.8);
  p.box(x + 15, base - 5, 6, 1.4, CHROME, 0.6);
  p.box(x + 14, base - 16, 8, 7, celShade("#4d555f", 0.36), 1);
  p.box(x + 3, base - 28, 30, 15, celShade(INK, 0.1), 2);
  p.box(x + 3, base - 28, 28.8, 14, "#39424d", 2);
  p.ellipse(x + 17.6, base - 21, 1.6, 1.6, "#77828e");
  p.box(x + 30, base - 15, 7, 6, "#5f6873", 1);
  p.box(x + 31, base - 21, 5, 7, "#fdfaf1", 0.6);
  p.rect(x + 32, base - 19, 3, 0.7, "#a9b2bd");
  p.rect(x + 32, base - 17, 2.2, 0.7, "#a9b2bd");
}

/** The "Go to" screen: a tall touch screen on a steel foot, its page always lit. */
export function goKiosk(p: Paint, { x, y, w, h }: Box) {
  const foot = y + h;
  const cx = x + w / 2;
  p.contact(cx, foot, w * 0.5, 5, 0.34);
  p.box(cx - 14, foot - 6, 28, 6, celShade(IRON, 0.2), 2);
  p.box(cx - 14, foot - 6, 27, 4.4, "#565e69", 2);
  p.box(cx - 5, foot - 14, 10, 10, celShade(CHROME, 0.3), 1);
  p.box(cx - 5, foot - 14, 7, 10, CHROME, 1);
  p.box(x, y, w, h - 12, celShade(INK, 0.1), 4);
  p.box(x, y, w - 1.4, h - 13.2, "#323b47", 4);
  p.box(x + 3, y + 3, w - 7.4, h - 19.4, "#f6f8fb", 2);
  p.box(x + 3, y + 3, w - 7.4, 8.4, "#c8322d", [2, 2, 0, 0]);
  p.text?.("GO TO", cx - 0.6, y + 7.5, 5.4, "#ffffff", { weight: 700, spacing: 0.4 });
  // A search line and six page tiles.
  p.box(x + 5.4, y + 13.6, w - 12.2, 4.4, "#dfe5ec", 2);
  p.ellipse(x + 8, y + 15.8, 1.1, 1.1, "#8a95a3");
  const tiles = ["#4b83c4", "#e7a93c", "#5aa776", "#8f6fd1", "#e25c52", "#3aa5b5"];
  tiles.forEach((colour, i) => {
    const tx = x + 5.6 + (i % 3) * 8.2;
    const ty = y + 20.6 + Math.floor(i / 3) * 8.4;
    p.box(tx, ty, 6.6, 6.6, celShade(colour, 0.22), 1.6);
    p.box(tx, ty, 6, 6, colour, 1.6);
  });
  p.glow(cx, foot + 4, 34, "#dfeaff", 0.24, 0.5);
}

/** A frame on the wall with its paper; `body` paints inside the paper's box. */
function framed(p: Paint, { x, y, w, h }: Box, frame: string, paper: string, body: (box: Box) => void) {
  p.shadow(x, y, w, h, 3);
  p.box(x, y, w, h, celShade(frame, 0.3), 2);
  p.box(x, y, w - 1.2, h - 1.2, frame, 2);
  const inner = { x: x + 3, y: y + 3, w: w - 7, h: h - 7 };
  p.box(inner.x, inner.y, inner.w, inner.h, paper, 1);
  p.clip(
    (c) => c.rect(inner.x, inner.y, inner.w, inner.h),
    () => body(inner),
  );
  p.rect(x + 2, y + 0.8, w - 6, 0.8, EDGE);
}

const SKIN = ["#f1c7a3", "#c98f63", "#8d5a3b", "#e6b48c"] as const;
const HAIR = ["#3b2a1f", "#1f1a1a", "#6b4526", "#a0522d"] as const;
const CLOTH = ["#2f9e8e", "#c8322d", "#4b83c4", "#e7a93c"] as const;

/** The staff wall: eight portraits under one title. */
export function staffWall(p: Paint, o: Box) {
  framed(p, o, WALNUT, "#f3ede0", ({ x, y, w, h }) => {
    p.text?.("OUR PEOPLE", x + w / 2, y + 5, 5, "#3a2c22", { weight: 700, spacing: 0.4 });
    const cw = (w - 6) / 4;
    const ch = (h - 12) / 2;
    for (let i = 0; i < 8; i++) {
      const px = x + 3 + (i % 4) * cw;
      const py = y + 10 + Math.floor(i / 4) * ch;
      p.box(px + 0.6, py, cw - 1.6, ch - 1.8, "#cfdde6", 1);
      p.clip(
        (c) => c.rect(px + 0.6, py, cw - 1.6, ch - 1.8),
        () => {
          const cx = px + cw / 2;
          p.ellipse(cx, py + ch + 1, 6, 6.6, CLOTH[(i * 3) % 4]!);
          p.ellipse(cx, py + ch * 0.46, 4.4, 4.8, HAIR[(i * 5 + 1) % 4]!);
          p.ellipse(cx, py + ch * 0.54, 3.7, 3.9, SKIN[(i * 3 + 2) % 4]!);
        },
      );
    }
  });
}

/** The ladder of levels: rising bars, a flag on the top one. */
export function levelChart(p: Paint, o: Box) {
  framed(p, o, "#39424d", "#fbf6ea", ({ x, y, w, h }) => {
    p.text?.("LEVEL UP", x + w / 2, y + 6.4, 6.2, "#2b3038", { weight: 700, spacing: 0.4 });
    const base = y + h - 5;
    const bw = (w - 12) / 5;
    for (let i = 0; i < 5; i++) {
      const bh = 9 + i * 7.4;
      const bx = x + 6 + i * bw;
      const colour = i === 4 ? "#c8322d" : shade("#e7a93c", 0.1 - i * 0.05);
      p.box(bx, base - bh, bw - 1.8, bh, celShade(colour, 0.24), [1.4, 1.4, 0, 0]);
      p.box(bx, base - bh, bw - 3, bh, colour, [1.4, 1.4, 0, 0]);
    }
    const fx = x + 6 + 4 * bw + 3;
    rod(p, fx, base - 38.6, fx, base - 49, 1, IRON);
    p.shape({ x: fx, y: base - 49, w: 8, h: 6 }, "#3aa05f", (c) => {
      c.moveTo(fx, base - 49);
      c.lineTo(fx + 7, base - 46.4);
      c.lineTo(fx, base - 43.8);
      c.closePath();
    });
    p.rect(x + 4, base, w - 8, 1, "#9b9384");
  });
}

/** The SAP Lab poster: a screen with a form on it, over the training room's green. */
export function sapPoster(p: Paint, o: Box) {
  framed(p, o, "#39424d", "#1f6f78", ({ x, y, w, h }) => {
    p.text?.("SAP LAB", x + w / 2, y + 7, 6.4, "#ffffff", { weight: 700, spacing: 0.3 });
    const sx = x + 5;
    const sy = y + 14;
    const sw = w - 10;
    p.box(sx, sy, sw, 27, INK, 2);
    p.box(sx + 1.6, sy + 1.6, sw - 3.2, 22, "#eaf2f8", 1);
    p.rect(sx + 1.6, sy + 1.6, sw - 3.2, 4, "#2f74bd");
    for (let i = 0; i < 4; i++) {
      p.box(sx + 4, sy + 8 + i * 3.8, 9, 1.8, "#9fb2c3", 0.6);
      p.box(sx + 15, sy + 7.6 + i * 3.8, sw - 20, 2.6, i === 1 ? "#ffe08a" : "#ffffff", 0.6);
    }
    p.box(x + w / 2 - 3, sy + 27, 6, 3, INK, 0.5);
    p.box(x + w / 2 - 8, sy + 30, 16, 1.8, INK, 0.8);
    p.text?.("PRACTICE", x + w / 2, y + h - 5, 4, "#cdeef0", { weight: 700, spacing: 0.3 });
  });
}

/** The season's poster: the year in lights, for Wrapped. */
export function seasonPoster(p: Paint, o: Box) {
  framed(p, o, "#5a3a26", "#3d2c6d", ({ x, y, w, h }) => {
    const cx = x + w / 2;
    const cy = y + h * 0.44;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = a + 0.26;
      p.shape({ x: cx - 34, y: cy - 34, w: 68, h: 68 }, i % 2 ? "#6a4bb0" : "#e25c8e", (c) => {
        c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
        c.lineTo(cx + Math.cos(b) * 34, cy + Math.sin(b) * 34);
        c.closePath();
      });
    }
    p.ellipse(cx, cy, 11.4, 11.4, celShade(GOLD, 0.2));
    p.ellipse(cx - 0.4, cy - 0.5, 10.6, 10.6, GOLD);
    star(p, cx - 0.4, cy - 0.4, 6.4, "#fff7dc");
    p.box(x, y + h - 10, w, 10, "#241a45", 0);
    p.text?.("WRAPPED", cx, y + h - 5, 6, "#ffffff", { weight: 700, spacing: 0.5 });
  });
}

function star(p: Paint, cx: number, cy: number, r: number, fill: string) {
  p.shape({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, fill, (c) => {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.46 : r;
      if (i === 0) c.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      else c.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    }
    c.closePath();
  });
}

/** Your awards: a wall shelf with two cups, a medal and a framed badge. */
export function trophyShelf(p: Paint, { x, y, w, h }: Box) {
  const base = y + h - 8;
  p.shadow(x + 2, y + 6, w - 4, h - 8, 3);
  p.box(x, base, w, 7, celShade(WALNUT, 0.34), 1.6);
  p.box(x, base, w, 4.6, WALNUT, 1.6);
  p.rect(x + 2, base + 0.6, w - 4, 0.8, EDGE);
  for (const bx of [x + 10, x + w - 14]) p.box(bx, base + 6, 4, 3, celShade(WALNUT, 0.5), 0.6);
  const cup = (cx: number, k: number, metal: string) => {
    p.box(cx - 6 * k, base - 4 * k, 12 * k, 4 * k, "#3a3f47", 1);
    p.rect(cx - 1.2 * k, base - 11 * k, 2.4 * k, 7.4 * k, celShade(metal, 0.16));
    p.stroke(metal, 1.5 * k, (c) => {
      c.moveTo(cx - 6 * k, base - 22 * k);
      c.quadraticCurveTo(cx - 11.4 * k, base - 19 * k, cx - 4 * k, base - 14 * k);
      c.moveTo(cx + 6 * k, base - 22 * k);
      c.quadraticCurveTo(cx + 11.4 * k, base - 19 * k, cx + 4 * k, base - 14 * k);
    });
    p.shape({ x: cx - 7 * k, y: base - 24 * k, w: 14 * k, h: 14 * k }, metal, (c) => {
      c.moveTo(cx - 7 * k, base - 24 * k);
      c.lineTo(cx + 7 * k, base - 24 * k);
      c.quadraticCurveTo(cx + 6 * k, base - 12 * k, cx, base - 10.6 * k);
      c.quadraticCurveTo(cx - 6 * k, base - 12 * k, cx - 7 * k, base - 24 * k);
      c.closePath();
    });
    p.rect(cx - 4.6 * k, base - 22.4 * k, 1.6 * k, 7 * k, "rgba(255,255,255,0.55)");
  };
  cup(x + 14, 1.25, GOLD);
  cup(x + 33, 0.95, "#c3cad1");
  // A medal on its ribbon against the wall.
  p.box(x + 44, base - 26, 3, 12, "#c8322d", 0.5);
  p.ellipse(x + 45.5, base - 11, 4.2, 4.2, GOLD);
}

/** The display tablet: a small screen on the wall showing the board it runs. */
export function displayTablet(p: Paint, { x, y, w, h }: Box) {
  p.shadow(x, y, w, h, 2.6);
  p.box(x, y, w, h, celShade(INK, 0.1), 3.4);
  p.box(x, y, w - 1.2, h - 1.2, "#323b47", 3.4);
  p.box(x + 2.6, y + 2.6, w - 6.4, h - 6.4, "#152434", 1.6);
  p.text?.("DISPLAY", x + 4.6, y + 7, 3.8, "#9fc6ea", { weight: 700, align: "left" });
  const colours = ["#e7a93c", "#5aa776", "#4b83c4"];
  colours.forEach((colour, i) => p.box(x + 4.6 + i * 12, y + 11.4, 10.4, 7, rgba(colour, 0.9), 1.2));
  p.box(x + 4.6, y + 20.4, 22, 5.4, "#24425f", 1.2);
  p.box(x + 28.6, y + 20.4, 10.4, 5.4, "#c8322d", 1.2);
  p.ellipse(x + w - 3, y + h / 2, 0.7, 0.7, "#77828e");
}

type Painter = (p: Paint, o: RoomObject) => void;
export const ACCESS_ART: Record<string, Painter> = {
  cashier: shop,
  gokiosk: goKiosk,
  staffwall: staffWall,
  levelchart: levelChart,
  saplab: sapPoster,
  seasonposter: seasonPoster,
  trophyshelf: trophyShelf,
  displaytablet: displayTablet,
};
