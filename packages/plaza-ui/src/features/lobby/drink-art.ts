import type { LobbyDrink } from "@plaza/contracts";
import { celShade } from "./cel";
import { mix } from "./room-art-kit";

/**
 * The cup of each drink the lobby's machines pour (contracts lobby-machines.ts), standing on its foot at
 * the origin, in room units: under the spout and in the hand are the same picture. Flat cel colours,
 * a shade strip down the right side and one glint on the left; `level` 0..1 is how full it is and `top`
 * how much milk or water has gone on top of the coffee.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

type Cup = {
  /** Half widths at the foot and the rim, and the height. */
  foot: number;
  rim: number;
  h: number;
  /** Glass shows what is in it; china only its rim and its pattern. */
  body: "glass" | "china";
  handle?: boolean;
};
const CUPS: Record<LobbyDrink, Cup> = {
  espresso: { foot: 2.3, rim: 3, h: 6.4, body: "glass" },
  americano: { foot: 3.1, rim: 3.7, h: 9, body: "glass", handle: true },
  latte: { foot: 2.6, rim: 3.8, h: 11.6, body: "glass" },
  cappuccino: { foot: 2.7, rim: 4.9, h: 7.6, body: "china", handle: true },
  "water-normal": { foot: 2.7, rim: 3.5, h: 10.6, body: "glass" },
  "water-cold": { foot: 2.7, rim: 3.5, h: 10.6, body: "glass" },
  "water-hot": { foot: 3.1, rim: 3.7, h: 8.6, body: "china", handle: true },
};
export const cupHeight = (drink: LobbyDrink): number => CUPS[drink].h;

const COFFEE = "#4a2817";
const CREMA = "#c98a48";
const MILKY = "#c69a70";
const FOAM = "#fbf3e6";
const WATER = "#7cc9ee";
const COLD = "#5fb6ec";
const GLASS = "rgba(214,234,242,0.42)";
const GLASS_EDGE = "rgba(255,255,255,0.72)";
const CHINA = "#fbf8f2";
const TEAL = "#3f8f86";

/** A slice of the cup between `a` and `b` of its height, `k` of its width. */
function slice(ctx: Ctx, cup: Cup, a: number, b: number, fill: string, k = 1) {
  if (b <= a) return;
  const at = (t: number) => (cup.foot + (cup.rim - cup.foot) * t) * k;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-at(a), -cup.h * a);
  ctx.lineTo(at(a), -cup.h * a);
  ctx.lineTo(at(b), -cup.h * b);
  ctx.lineTo(-at(b), -cup.h * b);
  ctx.closePath();
  ctx.fill();
}
/** The shaded strip down the right of a slice. */
function strip(ctx: Ctx, cup: Cup, a: number, b: number, fill: string) {
  const at = (t: number) => cup.foot + (cup.rim - cup.foot) * t;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(at(a) * 0.5, -cup.h * a);
  ctx.lineTo(at(a), -cup.h * a);
  ctx.lineTo(at(b), -cup.h * b);
  ctx.lineTo(at(b) * 0.55, -cup.h * b);
  ctx.closePath();
  ctx.fill();
}

const FLOOR = 0.09;
const BRIM = 0.86;

export function drawCup(ctx: Ctx, drink: LobbyDrink, level: number, top = 1) {
  const cup = CUPS[drink];
  const { rim, h } = cup;
  const china = cup.body === "china";
  if (cup.handle) {
    ctx.strokeStyle = china ? celShade(CHINA) : "rgba(196,220,230,0.9)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(rim * 0.94, -h * 0.55, 2.3, h * 0.24, 0, -1.5, 1.5);
    ctx.stroke();
  }
  slice(ctx, cup, 0, 1, china ? CHINA : GLASS);
  const full = FLOOR + (BRIM - FLOOR) * level;
  if (china) {
    slice(ctx, cup, 0.24, 0.42, drink === "water-hot" ? "#e07a5f" : TEAL);
    strip(ctx, cup, 0, 1, "rgba(44,30,82,0.16)");
    ctx.fillStyle = CHINA;
    ctx.beginPath();
    ctx.ellipse(0, -h, rim, rim * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#d9d2c6";
    ctx.beginPath();
    ctx.ellipse(0, -h + 0.1, rim * 0.84, rim * 0.22, 0, 0, TAU);
    ctx.fill();
    if (level > 0.03) {
      // What shows from the front is its surface; near the top the foam stands over the rim.
      const water = drink === "water-hot";
      ctx.fillStyle = water ? "#bfe4f4" : top > 0.1 ? FOAM : COFFEE;
      ctx.beginPath();
      const dome = water ? 0 : Math.max(0, top - 0.55) * 3.2;
      ctx.ellipse(0, -h + 0.3 - dome * 0.25, rim * (0.55 + level * 0.3), rim * 0.2 * level + dome * 0.62, 0, 0, TAU);
      ctx.fill();
      if (!water && top > 0.9) {
        ctx.fillStyle = "#8a5632";
        for (const [x, y] of [
          [-1.6, -0.9],
          [0.2, -1.3],
          [1.7, -0.8],
          [0.7, -0.5],
        ] as const)
          ctx.fillRect(x - 0.35, -h + y - 0.3, 0.7, 0.55);
      }
    }
  } else {
    if (level > 0.01) {
      switch (drink) {
        case "espresso":
          slice(ctx, cup, FLOOR, full, COFFEE, 0.88);
          slice(ctx, cup, Math.max(FLOOR, full - 0.2 * Math.min(1, level * 2)), full, CREMA, 0.88);
          break;
        case "americano":
          slice(ctx, cup, FLOOR, full, COFFEE, 0.88);
          slice(ctx, cup, Math.max(FLOOR, full - 0.07), full, CREMA, 0.88);
          break;
        case "latte": {
          // The milk goes through the coffee: the bottom lightens first, the foam settles on top.
          const low = top <= 0 ? COFFEE : top >= 1 ? MILKY : mix(COFFEE, MILKY, top);
          const foam = Math.min(0.24, top * 0.26);
          slice(ctx, cup, FLOOR, full, low, 0.88);
          if (top > 0.15) slice(ctx, cup, FLOOR, FLOOR + (full - FLOOR) * 0.34, "#e6cba8", 0.88);
          slice(ctx, cup, Math.max(FLOOR, full - (foam || 0.06)), full, top > 0.05 ? FOAM : CREMA, 0.88);
          break;
        }
        default:
          slice(ctx, cup, FLOOR, full, drink === "water-cold" ? COLD : WATER, 0.88);
          slice(ctx, cup, Math.max(FLOOR, full - 0.08), full, "#d9f2fd", 0.88);
          if (drink === "water-cold" && level > 0.35) {
            // Two cubes ride near the top; frost sits low on the glass.
            ctx.fillStyle = "rgba(255,255,255,0.85)";
            const y = -h * full;
            ctx.fillRect(-2.1, y - 0.5, 2.1, 2);
            ctx.fillRect(0.4, y + 0.3, 1.9, 1.9);
          }
      }
      strip(ctx, cup, FLOOR, full, "rgba(44,30,82,0.16)");
    }
    if (drink === "latte") slice(ctx, cup, 0.36, 0.52, "rgba(63,143,134,0.92)", 1.04);
    ctx.fillStyle = GLASS_EDGE;
    ctx.fillRect(-rim, -h - 0.35, rim * 2, 0.7);
    ctx.fillRect(-rim * 0.68, -h * 0.86, 0.8, h * 0.56);
    ctx.fillStyle = "rgba(150,186,200,0.85)";
    ctx.fillRect(-cup.foot, -0.7, cup.foot * 2, 0.7);
  }
}
