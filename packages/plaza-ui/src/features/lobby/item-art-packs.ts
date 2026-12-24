/**
 * The item packs (p244) inventory items, drawn like `item-art.ts`: plain canvas 2D, no gradients
 * (tests draw on a stub context), nothing kept between calls, each item in a 24-unit box centred on
 * (0, 0). `t` is 0..1 through a play (a squeeze, a spin, a shake) or 0 at rest. `world-items.ts`
 * paints these before falling back to the play's own art.
 *
 * Same cel look as `item-art.ts` (its `cel` helper): one flat bright colour per part, chunky
 * volumes with a single hard shade step away from the upper-left light, no outlines or gloss.
 */

import { C, cel, E, P, RR } from "./item-art";
import { drawParadiseMark } from "./paradise-mark";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** A hard contact shadow, the figure kit's cool ink. */
const CONTACT = "rgba(30,20,52,0.2)";

const circle = (ctx: Ctx, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
};
const round = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  ctx.fill();
};
const poly = (ctx: Ctx, fill: string, ...p: number[]) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.closePath();
  ctx.fill();
};
const line = (ctx: Ctx, width: number, color: string, ...p: number[]) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
  ctx.stroke();
};

/** A dried gourd: round at the crown, drawn in to the neck. */
const GOURD = (c: Ctx) => {
  c.moveTo(-1.2, 2.6);
  c.bezierCurveTo(-1.8, 0.6, -4.9, -0.4, -4.9, -4.6);
  c.bezierCurveTo(-4.9, -8, -2.6, -9.6, 0, -9.6);
  c.bezierCurveTo(2.6, -9.6, 4.9, -8, 4.9, -4.6);
  c.bezierCurveTo(4.9, -0.4, 1.8, 0.6, 1.2, 2.6);
  c.closePath();
};
/** One maraca, its handle ending at (0, 10): the left one red, the right one green. */
export function paintMaraca(ctx: Ctx, side: -1 | 1) {
  // The handle, bound in cord, with a knob to stop the hand.
  cel(ctx, [RR(-1, 1.6, 2, 8, 0.8), E(0, 9.6, 1.6, 1)], "#a8693a", 0.8);
  for (let i = 0; i < 5; i++) line(ctx, 0.75, i % 2 ? "#ffd76a" : "#f6ead0", -0.95, 4 + i * 0.95, 0.95, 3.7 + i * 0.95);
  const red = side < 0;
  cel(ctx, GOURD, red ? "#ee4a3c" : "#27b566", 1.7, () => {
    ctx.save();
    ctx.beginPath();
    GOURD(ctx);
    ctx.clip();
    oval(ctx, -1.6, -6.6, 3, 2.6, red ? "#ff7a63" : "#54d489", -0.4);
    // Painted round it, so every band bends with the gourd: a stripe, a zigzag, dots.
    ctx.strokeStyle = red ? "#ffc93a" : "#ff9a2e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -5.6, 5.4, 1.6, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = red ? "#8c1f2c" : "#0f6a43";
    ctx.lineWidth = 0.75;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const x = -5 + i * 1.25;
      const y = -4 - x * x * 0.05 + (i % 2 ? -0.75 : 0.75);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = -1; i <= 1; i++) circle(ctx, i * 1.9, -1.1 - Math.abs(i) * 0.4, 0.55, "#fff4dc");
    for (let i = -1; i <= 1; i++) circle(ctx, i * 2.1, -7.4 + Math.abs(i) * 0.3, 0.55, "#fff4dc");
    ctx.restore();
  });
  line(ctx, 0.9, "rgba(255,255,255,0.75)", -3.3, -6.2, -2.2, -7.9);
}

/** Each sail's front and the back of the paper where it curls. */
const SAILS = [
  ["#ef4444", "#b52a2f"],
  ["#facc15", "#d19a0c"],
  ["#22c55e", "#15904a"],
  ["#3b82f6", "#2560c4"],
] as const;
/** The robot's three chest lamps. */
const LAMPS = ["#ff5a43", "#ffc93a", "#3fc06a"];
const EGG = (c: Ctx) => {
  c.moveTo(0, -11);
  c.bezierCurveTo(5.4, -11, 8.2, -1.4, 7.9, 3.4);
  c.bezierCurveTo(7.6, 7.8, 4.4, 10.4, 0, 10.4);
  c.bezierCurveTo(-4.4, 10.4, -7.6, 7.8, -7.9, 3.4);
  c.bezierCurveTo(-8.2, -1.4, -5.4, -11, 0, -11);
  c.closePath();
};
const LAMP_GLASS = (c: Ctx) => {
  c.moveTo(-2.3, -8.2);
  c.quadraticCurveTo(-5.2, -1, -3.9, 5);
  c.lineTo(3.9, 5);
  c.quadraticCurveTo(5.2, -1, 2.3, -8.2);
  c.closePath();
};
const LAMP_FOOT = (c: Ctx) => {
  c.moveTo(-4.3, 3.9);
  c.quadraticCurveTo(-2.6, 6.4, -2.4, 7.2);
  c.quadraticCurveTo(-2.6, 8.4, -5.2, 11.4);
  c.lineTo(5.2, 11.4);
  c.quadraticCurveTo(2.6, 8.4, 2.4, 7.2);
  c.quadraticCurveTo(2.6, 6.4, 4.3, 3.9);
  c.closePath();
};
/** A four-pointed star with hollow sides. */
const sparkle = (ctx: Ctx, x: number, y: number, r: number, fill: string) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
};

/** The art of each pack item, by inventory id. */
export const PACK_ITEM_ART: Record<string, (ctx: Ctx, t: number) => void> = {
  "stress-ball"(ctx, t) {
    oval(ctx, 0.6, 9.4, 7.6, 1.7, CONTACT);
    paintStressBall(ctx, t > 0 ? Math.sin(t * Math.PI) : 0);
  },
  "lucky-coin": (ctx, t) => paintCoin(ctx, t > 0 ? t * TAU * 6 : 0.55),
  "spinning-top"(ctx, t) {
    oval(ctx, 0.6, 9.9, 5, 1.2, CONTACT);
    paintTop(ctx, t > 0 ? t * TAU * 10 : 0.3);
  },
  "squeaky-chicken"(ctx, t) {
    const q = t > 0 ? Math.sin(t * Math.PI) : 0;
    ctx.save();
    ctx.rotate(-0.12);
    ctx.translate(-0.8, 0.2);
    paintChicken(ctx, q, 0.62 - q * 0.5, 0.16 + q * 0.4);
    ctx.restore();
  },
  pinwheel(ctx, t) {
    const spin = t > 0 ? t * TAU * 12 : 0.3;
    line(ctx, 1.4, "#8a6a43", 0, 0, 0, 11.5);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(spin + (i * TAU) / 4);
      // A square of paper cut to the middle: its corner curls over to the pin, showing the back.
      ctx.fillStyle = SAILS[i]![0];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -10.4);
      ctx.quadraticCurveTo(7.8, -10, 7.4, -3.4);
      ctx.quadraticCurveTo(3.6, -3.4, 0, 0);
      ctx.fill();
      ctx.fillStyle = SAILS[i]![1];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -10.4);
      ctx.quadraticCurveTo(3.4, -6, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    circle(ctx, 0.2, 0.25, 1.7, "#b98a1c");
    circle(ctx, 0, 0, 1.5, "#ffd23f");
    circle(ctx, -0.4, -0.4, 0.5, "#fff3b0");
  },
  maracas(ctx) {
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 4, 2);
      ctx.rotate(side * 0.35);
      paintMaraca(ctx, side);
      ctx.restore();
    }
  },
  "music-box"(ctx, t) {
    const turn = t > 0 ? t * TAU * 3 : 0.4;
    // Lid up, lined in velvet, with a mirror behind the dancer.
    cel(ctx, P(-9.4, 2.6, 9.4, 2.6, 8.2, -10.4, -8.2, -10.4), "#8a4b2a", 1.1);
    poly(ctx, "#a32748", -7.9, 2.6, 7.9, 2.6, 6.9, -9.1, -6.9, -9.1);
    oval(ctx, 0, -3, 5.8, 5.4, "#e0a526");
    oval(ctx, 0, -3, 5.1, 4.7, "#bfe3f5");
    poly(ctx, "#e4f5fd", -3.8, -4.4, -1.4, -7.1, 0.4, -7.4, -4.4, -1.8);
    // The well and the box's front, with its gold trim.
    round(ctx, -9.4, 1.6, 18.8, 3, 1, "#6d1a34");
    // The dancer: on one toe, tutu wide, arms round over her head.
    const c = Math.cos(turn);
    oval(ctx, 0, 3.2, 2.5, 0.8, "#e0a526");
    line(ctx, 0.8, "#fbd3c0", 0, 3, 0, 0);
    line(ctx, 0.75, "#fbd3c0", 0, 0.2, 1.7 * c, 1.5, 0.3 * c, 2);
    oval(ctx, 0, -0.5, 3.4, 1.15, "#e76aa6");
    oval(ctx, -0.2, -0.8, 3.1, 0.9, "#ffb3d4");
    line(ctx, 1.7, "#ee5a9b", 0, -1.4, 0, -2.6);
    ctx.strokeStyle = "#fbd3c0";
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.ellipse(0, -4.7, Math.abs(c) * 1.6 + 0.9, 2.5, 0, 0.9, TAU - 0.9 - Math.PI + Math.PI * 1.02);
    ctx.stroke();
    circle(ctx, 0, -4.4, 1.25, "#fbd3c0");
    oval(ctx, -0.25 * c, -4.9, 1.3, 0.95, "#5b2f1a");
    circle(ctx, 0, -6, 0.65, "#5b2f1a");
    cel(ctx, RR(-9.6, 4, 19.2, 7, 1.3), "#a55f36", 1.4, () => {
      ctx.fillStyle = "#e0a526";
      ctx.fillRect(-9.6, 4, 19.2, 1.1);
      ctx.fillRect(-9.6, 9.7, 19.2, 0.7);
      poly(ctx, "#ffd76a", 0, 5.8, 1.5, 7.4, 0, 9, -1.5, 7.4);
      for (const x of [-5.4, 5.4]) circle(ctx, x, 7.4, 0.8, "#ffd76a");
    });
    // The key on the side.
    line(ctx, 1, "#c08a1c", 9.6, 7, 11, 7);
    oval(ctx, 11.3, 7, 0.7, 2 * Math.abs(Math.cos(turn)) + 0.4, "#f0bb3a");
  },
  "toy-robot"(ctx, t) {
    const bob = t > 0 ? -Math.abs(Math.sin(t * TAU * 4)) * 1.4 : 0;
    ctx.save();
    ctx.translate(0, bob);
    // Clockwork: the key in its back, the legs in slots, big shoes to waddle on.
    line(ctx, 0.9, "#b98a1c", 6, 2.4, 9, 2.4);
    ctx.strokeStyle = "#f0bb3a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(10, 1.1, 0.75, 1.25, 0, 0, TAU);
    ctx.ellipse(10, 3.7, 0.75, 1.25, 0, 0, TAU);
    ctx.stroke();
    for (const x of [-3.2, 3.2]) {
      round(ctx, x - 1, 6, 2, 3, 0.4, "#7b8797");
      cel(ctx, RR(x - 2.1, 8.6, 4.2, 2.4, 1), "#d8402f", 0.7);
    }
    // Arms: a shoulder disc, a sleeve, a grip.
    for (const s of [-1, 1] as const) {
      line(ctx, 1.7, "#8995a6", s * 7, 0.4, s * 8, 4);
      ctx.strokeStyle = "#d8402f";
      ctx.lineWidth = 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(s * 8.1, 5.4, 1.2, Math.PI * 0.72, Math.PI * 2.28);
      ctx.stroke();
      circle(ctx, s * 6.6, 0.4, 1.4, "#ffc93a");
    }
    // The body: printed tin, a panel with a gauge and three lamps, rivets in the corners.
    cel(ctx, RR(-6.2, -1.6, 12.4, 8.6, 1.4), "#2f9fb8", 1.5, () => {
      round(ctx, -5.6, -1.1, 11.2, 1.1, 0.5, "#7fd6e4");
      round(ctx, -4.4, 0.7, 8.8, 5, 0.8, "#f6ead0");
      circle(ctx, -2, 3.2, 1.8, "#2b3446");
      circle(ctx, -2, 3.2, 1.35, "#ffffff");
      const needle = t > 0 ? Math.sin(t * TAU * 6) * 0.9 : -0.6;
      line(ctx, 0.45, "#d8402f", -2, 3.6, -2 + Math.sin(needle) * 1.2, 3.6 - Math.cos(needle) * 1.2);
      for (let i = 0; i < 3; i++)
        circle(ctx, 2.6, 1.7 + i * 1.5, 0.6, t > 0 && Math.floor(t * 12) % 3 === i ? "#fff3a8" : LAMPS[i]!);
      for (const x of [-5.4, 5.4]) for (const y of [0.9, 6]) circle(ctx, x, y, 0.35, "#1b6f83");
    });
    // Neck spring, and the head: glass eyes, a grille, an aerial each side and a lamp on top.
    for (let i = 0; i < 2; i++) line(ctx, 0.6, "#8995a6", -1.8, -1.9 - i * 0.7, 1.8, -2.2 - i * 0.7);
    line(ctx, 0.7, "#8995a6", -5.2, -6.2, -6.8, -9);
    line(ctx, 0.7, "#8995a6", 5.2, -6.2, 6.8, -9);
    circle(ctx, -6.8, -9.2, 0.8, "#ffc93a");
    circle(ctx, 6.8, -9.2, 0.8, "#ffc93a");
    circle(ctx, 0, -10.4, 1.3, t > 0 && Math.floor(t * 12) % 2 ? "#fff3a8" : "#ff5a43");
    cel(ctx, RR(-5.4, -10, 10.8, 7.4, 1.8), "#dfe6ee", 1.4, () => {
      round(ctx, -4.8, -9.6, 9.6, 1.1, 0.5, "#ffffff");
      for (const s of [-1, 1] as const) {
        circle(ctx, s * 2.3, -6.8, 1.75, "#39465a");
        circle(ctx, s * 2.3, -6.8, 1.3, "#ffd23f");
        circle(ctx, s * 2.3, -6.8, 0.6, "#26202c");
        circle(ctx, s * 2.3 - 0.45, -7.3, 0.35, "#ffffff");
      }
      round(ctx, -2.6, -4.7, 5.2, 1.4, 0.4, "#39465a");
      for (let i = 0; i < 4; i++) line(ctx, 0.35, "#dfe6ee", -1.8 + i * 1.2, -4.5, -1.8 + i * 1.2, -3.5);
      for (const x of [-4.6, 4.6]) circle(ctx, x, -3.7, 0.32, "#8995a6");
    });
    ctx.restore();
  },
  "crystal-ball"(ctx, t) {
    const swirl = t > 0 ? t * TAU * 2 : 0.5;
    // A brass stand: a foot, a stem and a ring the glass sits in.
    cel(ctx, [RR(-6.6, 9.2, 13.2, 2.2, 1), P(-3, 7, 3, 7, 5, 9.6, -5, 9.6)], "#d99a2b", 0.9);
    cel(ctx, C(0, -1.8, 9), "#5b36c4", 2.4, () => {
      circle(ctx, -0.6, -2.4, 7.4, "#7a4fe0");
      // Mist drawn round a light in the middle: three arms, each a tapering curl.
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(0, -1.8);
        ctx.scale(1, 0.82);
        ctx.rotate(swirl + (i * TAU) / 3);
        ctx.fillStyle = i === 0 ? "#f3b6ff" : i === 1 ? "#c9a6ff" : "#9fd0ff";
        ctx.beginPath();
        ctx.moveTo(0.6, 0.6);
        ctx.bezierCurveTo(3, -3.6, 7.4, -2.6, 7, 3);
        ctx.bezierCurveTo(5.4, -0.6, 3, 0.4, 0.6, 0.6);
        ctx.fill();
        ctx.restore();
      }
      sparkle(ctx, 0, -1.8, t > 0 ? 3.4 + Math.sin(swirl * 3) * 0.5 : 3, "#fff2b0");
      sparkle(ctx, 4.6, -6, 1.1, "#ffffff");
      sparkle(ctx, -4.4, 2.6, 0.9, "#ffffff");
    });
    // The glass's window of light.
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, -1.8, 6.9, Math.PI * 1.08, Math.PI * 1.36);
    ctx.stroke();
    ctx.strokeStyle = "#f0bb3a";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 4.8, 6, 2, 0, 0.12, Math.PI - 0.12);
    ctx.stroke();
  },
  "lava-lamp"(ctx, t) {
    const time = t > 0 ? t * 10 : 0.6;
    ctx.fillStyle = "#6a27c9";
    ctx.beginPath();
    LAMP_GLASS(ctx);
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Lit from below: the liquid is brightest at the foot.
    oval(ctx, 0, 5, 6.4, 6.4, "#a13be0");
    // Wax: a pool on the bottom and blobs that rise, stretch and sink.
    oval(ctx, 0, 5.2, 4.8, 2.2 + Math.sin(time * 0.8) * 0.3, "#ff7a2e");
    for (let i = 0; i < 3; i++) {
      const up = Math.sin(time * (0.55 + i * 0.12) + i * 2.1);
      const y = -1.6 - up * (4.6 - i * 0.5);
      const r = 2.1 - i * 0.35;
      const x = Math.sin(time * 0.4 + i * 2.6) * 0.9;
      const long = 1 + Math.cos(time * (0.55 + i * 0.12) + i * 2.1) * 0.22;
      oval(ctx, x, y, r / long, r * long, "#ff7a2e");
      oval(ctx, x - r * 0.25, y - r * 0.25, (r / long) * 0.55, r * long * 0.5, "#ffb255");
    }
    ctx.fillStyle = "rgba(44,30,82,0.22)";
    ctx.beginPath();
    ctx.moveTo(1.4, -9);
    ctx.quadraticCurveTo(3.6, -1, 2.6, 6);
    ctx.lineTo(6, 6);
    ctx.lineTo(6, -9);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 0.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-1.7, -6.2);
    ctx.quadraticCurveTo(-3.1, -2.6, -3.3, 0.6);
    ctx.stroke();
    // Spun metal: a cap, and an hourglass foot.
    cel(ctx, P(-1.7, -11.6, 1.7, -11.6, 2.6, -7.8, -2.6, -7.8), "#dbe2ec", 0.9);
    cel(ctx, LAMP_FOOT, "#c3ccd9", 1.2, () => round(ctx, -4.4, 3.8, 8.8, 1.1, 0.4, "#eef2f7"));
  },
  "dragon-egg"(ctx, t) {
    const wobble = t > 0 ? Math.sin(t * TAU * 6) * 0.18 * Math.sin(t * Math.PI) : 0;
    oval(ctx, 0, 10, 7, 1.6, CONTACT);
    ctx.save();
    ctx.translate(0, 10);
    ctx.rotate(wobble);
    ctx.translate(0, -10);
    // A flat, hard-edged glow round it when it stirs.
    if (t > 0) circle(ctx, 0, 0, 11, "rgba(251,146,60,0.25)");
    cel(ctx, EGG, "#0f7a6d", 2.2, () => {
      ctx.save();
      ctx.beginPath();
      EGG(ctx);
      ctx.clip();
      // Plates laid like roof tiles from the foot up, smaller toward the crown, each with its lit lip.
      for (let row = 0; row < 8; row++) {
        const y = 8.8 - row * 2.5;
        const r = 2.3 - row * 0.12;
        for (let i = -3; i <= 3; i++) {
          const flat = i * r * 1.72 + (row % 2) * r * 0.86;
          const x = Math.sin(Math.max(-1.5, Math.min(1.5, flat / 8))) * 8;
          const w = r * Math.max(0.4, Math.cos(flat / 9));
          oval(ctx, x, y, w * 1.02, r, "#0b5f55");
          oval(ctx, x, y - 0.35, w * 0.94, r * 0.92, row > 3 ? "#1fae97" : "#179a86");
          oval(ctx, x - w * 0.25, y - r * 0.5, w * 0.45, r * 0.24, "#6be0c8");
        }
      }
      ctx.restore();
      // Cracked at the crown, the fire inside showing.
      line(ctx, 2.1, "#7a2a10", -2.4, -9.6, -0.4, -7.4, -2, -5.2, 0.8, -3.4, 0, -1.2);
      line(ctx, 1.2, "#ff9a35", -2.4, -9.6, -0.4, -7.4, -2, -5.2, 0.8, -3.4, 0, -1.2);
      line(ctx, 0.45, "#fff0a8", -1.4, -8.5, -0.4, -7.4, -2, -5.2, 0.2, -3.8);
      line(ctx, 0.9, "#ff9a35", -2, -5.2, -4, -4.4);
      line(ctx, 0.8, "#ff9a35", 0.8, -3.4, 2.6, -3.8);
    });
    line(ctx, 1.1, "rgba(255,255,255,0.75)", -4.9, -4.4, -3.9, -7);
    ctx.restore();
  },
};

// ---------------------------------------------------------------------------------------------
// The stress ball
// ---------------------------------------------------------------------------------------------

const BALL_R = 9;
/** How hard it is squeezed while `ballShape` traces it: 0 round, 1 pinched, below 0 swollen back. */
let pinch = 0;
/** Foam held at the sides swells out above and below the fingers. */
const ballShape = (c: Ctx) => {
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * TAU;
    const sy = Math.sin(a);
    const held = Math.exp(-(sy * sy) * 5.5);
    const x = Math.cos(a) * BALL_R * (1 + pinch * (0.12 - 0.44 * held));
    const y = sy * BALL_R * (1 + pinch * 0.2);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
};
/** Foam pores, `x, y, r`. */
const PORES = [
  -5.4, 3.6, 0.5, -3.2, 6.2, 0.4, 6.1, 1.4, 0.45, 4.4, 5.4, 0.55, 1, 7.2, 0.35, 0.6, -7, 0.4, 5.8, -3.8, 0.4,
];
const ballFace = () => {
  const ctx = ballCtx!;
  const q = Math.max(-0.4, Math.min(1.1, pinch));
  for (let i = 0; i < PORES.length; i += 3) circle(ctx, PORES[i]!, PORES[i + 1]!, PORES[i + 2]!, "#e8742a");
  // One soft matte highlight, no gloss: it is foam.
  oval(ctx, -3.6 * (1 - q * 0.25), -5.6 - q * 1.2, 2.9, 1.5, "#ffb67a", -0.5);
  const ink = "#6b2a10";
  const wide = 1 - Math.max(0, q) * 0.34;
  for (const s of [-1, 1] as const) {
    oval(ctx, s * 3 * wide, -1.4 - q * 1.1, 1.15 + q * 0.25, Math.max(0.35, 1.8 - q * 1.35), ink);
    oval(ctx, s * 5.4 * wide, 1.6, 1.3 * wide, 0.8, "#ff6d4a");
  }
  // The printed smile puckers into an "oh" as it is squeezed.
  if (q > 0.5) oval(ctx, 0, 3.4 + q * 0.6, 1.5, 1.2 + q * 0.7, ink);
  else {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.25;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0.9, 3.7 * wide, 0.35, Math.PI - 0.35);
    ctx.stroke();
  }
};
let ballCtx: Ctx | null = null;
/** The foam ball squeezed from both sides, `q` 0 (round) to 1; a little below 0 as it springs past its shape. */
export function paintStressBall(ctx: Ctx, q = 0) {
  pinch = q;
  ballCtx = ctx;
  cel(ctx, ballShape, "#ff8f3f", 2.4, ballFace);
  if (q > 0.35) {
    // Folds running in from the fingers.
    const fold = `rgba(160,62,16,${Math.min(0.55, (q - 0.35) * 0.9)})`;
    const x = BALL_R * (1 - q * 0.32);
    for (const s of [-1, 1] as const) {
      line(ctx, 0.7, fold, s * (x - 0.6), -1.8, s * (x - 2.6), -2.8);
      line(ctx, 0.7, fold, s * (x - 0.6), 1.8, s * (x - 2.6), 2.8);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The lucky coin: clover on heads, the Paradise mark on tails
// ---------------------------------------------------------------------------------------------

const COIN_R = 9;
const COIN_THICK = 2.6;
const COIN_AXIS = -0.42;

/** One face of the coin, flat on, in the 24-unit box (radius 9): raised rim, sunk field, struck emblem. */
export function paintCoinFace(ctx: Ctx, tails: boolean) {
  circle(ctx, 0, 0, COIN_R, "#ffd653");
  circle(ctx, 0, 0, 7.4, "#c98a12");
  circle(ctx, 0.35, 0.4, 7.1, "#f3b52b");
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    circle(ctx, Math.cos(a) * 6.1, Math.sin(a) * 6.1, 0.32, "#d49a1c");
  }
  if (tails) {
    drawParadiseMark(ctx, 0.45, 0.35, 6.6, "#a86f0a");
    drawParadiseMark(ctx, 0, -0.1, 6.6, "#ffe48a");
    return;
  }
  for (const [d, fill, stem] of [
    [0.45, "#a86f0a", "#a86f0a"],
    [0, "#ffe48a", "#ffe48a"],
  ] as const) {
    ctx.strokeStyle = stem;
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(d, d);
    ctx.quadraticCurveTo(0.4 + d, 3 + d, 2.2 + d, 4.6 + d);
    ctx.stroke();
    // Four heart-shaped leaves.
    ctx.fillStyle = fill;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(d, d - 0.5);
      ctx.rotate((i * TAU) / 4 + Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-3.6, -2, -2.2, -5.6, 0, -3.8);
      ctx.bezierCurveTo(2.2, -5.6, 3.6, -2, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * The coin turned `angle` about an axis across it (0 face on, a quarter turn edge on, half a turn
 * tails up). `face` draws a side in place of `paintCoinFace` (a stamp of it, in flight).
 */
export function paintCoin(ctx: Ctx, angle: number, face: (ctx: Ctx, tails: boolean) => void = paintCoinFace) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const open = Math.max(0.02, Math.abs(c));
  const ry = COIN_R * open;
  // The side the rim shows on, and how much of it.
  const edge = COIN_THICK * s * (c < 0 ? -1 : 1);
  ctx.save();
  ctx.rotate(COIN_AXIS);
  ctx.translate(0, -edge / 2);
  ctx.fillStyle = "#b67810";
  ctx.beginPath();
  ctx.ellipse(0, edge, COIN_R, ry, 0, 0, TAU);
  ctx.rect(-COIN_R, Math.min(0, edge), COIN_R * 2, Math.abs(edge));
  ctx.fill();
  if (Math.abs(edge) > 0.5) {
    // Reeding: closer together where the rim turns away.
    ctx.strokeStyle = "#80500a";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    const side = edge < 0 ? -1 : 1;
    for (let i = 1; i < 18; i++) {
      const a = (i / 18) * Math.PI;
      const x = Math.cos(a) * COIN_R;
      const y = Math.sin(a) * ry * side;
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + edge);
    }
    ctx.stroke();
  }
  ctx.save();
  ctx.scale(1, open);
  ctx.save();
  // The emblem stays upright however the coin is tilted.
  ctx.rotate(-COIN_AXIS);
  face(ctx, c < 0);
  ctx.restore();
  // The light runs across the metal as it turns.
  const glint = Math.max(0, 1 - Math.abs(angle - Math.round(angle / Math.PI) * Math.PI - 0.55) / 0.5);
  if (glint > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, COIN_R, 0, TAU);
    ctx.clip();
    ctx.fillStyle = `rgba(255,252,226,${0.55 * glint})`;
    ctx.beginPath();
    ctx.moveTo(-7.5, -10);
    ctx.lineTo(-3.6, -10);
    ctx.lineTo(-7.2, 10);
    ctx.lineTo(-11.1, 10);
    ctx.fill();
    ctx.fillRect(-1.9, -10, 0.9, 20);
  }
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// The spinning top (gasing): turned wood, a red band, a brass tip
// ---------------------------------------------------------------------------------------------

/** Where the tip touches down, in the top's own box. */
export const TOP_TIP = 10.2;
const TOP_BODY = (c: Ctx) => {
  c.moveTo(-9.2, -1.6);
  c.bezierCurveTo(-9.4, 2.6, -4.4, 4.2, -2, 7.4);
  c.lineTo(2, 7.4);
  c.bezierCurveTo(4.4, 4.2, 9.4, 2.6, 9.2, -1.6);
  c.closePath();
};
const TOP_NAIL = P(-1.5, 6.8, 1.5, 6.8, 0.35, TOP_TIP, -0.35, TOP_TIP);
const TOP_PEG = [RR(-1.5, -8.4, 3, 7.4, 1.1), E(0, -8.8, 2.2, 1.7)];

/** How much of the top's face shows when it stands straight. */
export const TOP_OPEN = 0.36;
/** The body under the face, standing on its tip. */
export function paintTopBody(ctx: Ctx) {
  const open = TOP_OPEN;
  cel(ctx, TOP_NAIL, "#d9b04a", 0.8);
  cel(ctx, TOP_BODY, "#c98544", 2.3, () => {
    ctx.save();
    ctx.beginPath();
    TOP_BODY(ctx);
    ctx.clip();
    // The turned red band and two grooves, bent round the body.
    ctx.strokeStyle = "#dd3b30";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0.6, 8.8, 8.8 * open, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = "#8a5426";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.ellipse(0, 2.6, 6.6, 6.6 * open, 0, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 4.6, 4.2, 4.2 * open, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  });
}
/**
 * Its face: pale wood with painted wedges, turned by `angle` and smeared into rings as `blur` nears
 * 1. `open` is how much of it shows (its tilt to or from us as it wobbles).
 */
export function paintTopFace(ctx: Ctx, angle: number, blur: number, open = TOP_OPEN) {
  ctx.save();
  ctx.translate(0, -1.6);
  ctx.scale(1, open);
  circle(ctx, 0, 0, 9.2, "#9c5f2a");
  circle(ctx, 0, -0.5, 8.7, "#efc186");
  circle(ctx, 0, -0.3, 7.2, "#fff0d2");
  if (blur < 0.98) {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(221,59,48,${1 - blur})`;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 7.2, a, a + TAU / 10);
    }
    ctx.fill();
    ctx.restore();
  }
  if (blur > 0.02) {
    ctx.strokeStyle = `rgba(236,120,96,${0.75 * blur})`;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.arc(0, -0.3, 5, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,240,210,${0.85 * blur})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, -0.3, 6, angle, angle + 1.8);
    ctx.moveTo(Math.cos(angle + 3.4) * 4.2, Math.sin(angle + 3.4) * 4.2 - 0.3);
    ctx.arc(0, -0.3, 4.2, angle + 3.4, angle + 5.2);
    ctx.stroke();
  }
  circle(ctx, 0, -0.2, 3, "#c98544");
  circle(ctx, 0, -0.5, 2.5, "#efc186");
  ctx.restore();
}
/** The peg the string is wound on. */
export function paintTopPeg(ctx: Ctx) {
  cel(ctx, TOP_PEG, "#b26d33", 1.1);
  oval(ctx, -0.6, -9.3, 0.8, 0.5, "#e9b37a", -0.3);
}
/** All of it, upright. */
export function paintTop(ctx: Ctx, angle = 0, blur = 0) {
  paintTopBody(ctx);
  paintTopFace(ctx, angle, blur);
  paintTopPeg(ctx);
}

// ---------------------------------------------------------------------------------------------
// The squeaky chicken: long, limp and rubber
// ---------------------------------------------------------------------------------------------

/** Where a hand holds it by the neck, in the chicken's box. */
export const HEN_NECK = -5;
/** The middle of its belly, where two hands squeeze. */
export const HEN_BELLY = 2.4;
const hen = { q: 0, hx: 0, hy: 0 };
const henBody = (c: Ctx) => {
  // A pear: slim shoulders, a round bottom; squeezed at the waist it bulges below.
  const w = 1 - hen.q * 0.34;
  const low = 4 * (1 + hen.q * 0.2);
  c.moveTo(-1.8, -4);
  c.bezierCurveTo(-2 * w, -1.4, -3.9 * w, -0.6, -low, 3);
  c.bezierCurveTo(-low, 5.8, -2.4, 7, 0, 7);
  c.bezierCurveTo(2.4, 7, low, 5.8, low, 3);
  c.bezierCurveTo(3.9 * w, -0.6, 2 * w, -1.4, 1.8, -4);
  c.closePath();
};
/** The neck: a ribbon along a curve from the shoulders to the head, traced the same way round as the body. */
const henNeck = (c: Ctx) => {
  const ky = -6.6;
  for (let side = -1; side <= 1; side += 2)
    for (let i = 0; i <= 6; i++) {
      const u = side < 0 ? 1 - i / 6 : i / 6;
      const m = 1 - u;
      const x = u * u * hen.hx;
      const y = m * m * -2.6 + 2 * m * u * ky + u * u * hen.hy;
      const dx = 2 * u * hen.hx;
      const dy = 2 * m * (ky + 2.6) + 2 * u * (hen.hy - ky);
      const d = Math.hypot(dx, dy) || 1;
      const r = (1.9 - u * 0.2) * side;
      if (side < 0 && i === 0) c.moveTo(x - (dy / d) * r, y + (dx / d) * r);
      else c.lineTo(x - (dy / d) * r, y + (dx / d) * r);
    }
  c.closePath();
};
const henHead = (c: Ctx) => {
  const r = 2.9 + hen.q * 0.35;
  c.moveTo(hen.hx + r, hen.hy);
  c.arc(hen.hx, hen.hy, r, 0, TAU, true);
};
const HEN = [henBody, henNeck, henHead];
const HEN_WING = (c: Ctx) => {
  c.moveTo(-2.6, -0.4);
  c.bezierCurveTo(0.4, -0.8, 1.2, 1.8, -0.4, 4.2);
  c.quadraticCurveTo(-1.2, 3.7, -1.6, 4.6);
  c.quadraticCurveTo(-2.4, 3.6, -3.1, 4);
  c.bezierCurveTo(-4.2, 2.8, -4.4, 0.4, -2.6, -0.4);
  c.closePath();
};
/** Plucked skin. */
const DIMPLES = [1.9, 1.2, 2.9, 3.2, 1.1, 4, 2, 5.4, -0.8, 5.9, 1, -1];

/**
 * The rubber chicken upright, facing right. `q` is the squeeze (0..1, below 0 springing back),
 * `head` how far its neck has flopped forward (radians), `legs` how far the feet swing.
 */
export function paintChicken(ctx: Ctx, q = 0, head = 0.62, legs = 0.12) {
  hen.q = q;
  const reach = 5.4 + q * 0.7;
  hen.hx = Math.sin(head) * reach;
  hen.hy = -3.6 - Math.cos(head) * reach;
  // Limp legs hang from under the body, the feet pointing down and trailing after them.
  for (const s of [-1, 1] as const) {
    const foot = s < 0 ? "#dd6c1a" : "#f58a2c";
    ctx.save();
    ctx.translate(s * 1.8, 5.9 + Math.max(0, q) * 0.4);
    ctx.rotate(-legs * (s < 0 ? 1.25 : 0.8) - s * 0.1);
    line(ctx, 1.9, s < 0 ? "#e0ab30" : "#f5c744", 0, 0, 0, 1.2);
    line(ctx, 1.25, s < 0 ? "#e0ab30" : "#f5c744", 0, 1, 0, 3.4);
    ctx.translate(0, 3.6);
    ctx.rotate(-legs * 0.9 + s * 0.12);
    line(ctx, 0.95, foot, 0, 0, -1.3, 1.7);
    line(ctx, 0.95, foot, 0, 0, 0.1, 2.3);
    line(ctx, 0.95, foot, 0, 0, 1.4, 1.6);
    ctx.restore();
  }
  // Comb behind the head; beak, wattle and eye on it: all turn with the head.
  const turn = head * 0.85;
  ctx.save();
  ctx.translate(hen.hx, hen.hy);
  ctx.rotate(turn);
  circle(ctx, -1.9, -2.5, 1.35, "#d92f2b");
  circle(ctx, -0.1, -3.2, 1.6, "#ec3d36");
  circle(ctx, 1.7, -2.6, 1.3, "#ec3d36");
  ctx.restore();
  cel(ctx, HEN, "#ffd95a", 1.7);
  for (let i = 0; i < DIMPLES.length; i += 2) circle(ctx, DIMPLES[i]!, DIMPLES[i + 1]!, 0.32, "#e3ac35");
  cel(ctx, HEN_WING, "#ffe481", 1);
  ctx.save();
  ctx.translate(hen.hx, hen.hy);
  ctx.rotate(turn);
  const gape = 0.34 + Math.max(0, q) * 0.4;
  // The mouth, then two halves of the beak, open; the wattle swings under it.
  poly(ctx, "#7c1f1a", 1.8, -0.9, 4.6, -0.2, 4.4, 1.2, 1.8, 1.5);
  oval(ctx, 2.1, 3, 0.95, 1.6, "#ec3d36", -0.15);
  ctx.save();
  ctx.translate(1.9, 0.9);
  ctx.rotate(gape);
  poly(ctx, "#e5741c", 0, -0.7, 3.1, 0, 0, 0.9);
  ctx.restore();
  ctx.save();
  ctx.translate(1.8, -0.4);
  ctx.rotate(-gape * 0.6);
  poly(ctx, "#ff9a35", 0, -1.3, 4.3, 0.2, 0, 0.7);
  ctx.restore();
  // Bug eyes, popping when squeezed.
  const eye = 1.25 + Math.max(0, q) * 0.45;
  circle(ctx, 0.5, -0.9, eye, "#ffffff");
  circle(ctx, 0.9, -0.9, 0.62, "#26202c");
  ctx.restore();
}
