import type { LobbyOutfit } from "@plaza/contracts";
import type { Torso } from "./figure-draw";
import { celShade, lighten } from "./figure-kit";
import { R_TORSO } from "./figure-wear";

/**
 * The looks pack (p243) outfits, spread into `figure-draw.ts`'s table. The head hides the top
 * three units or so of the torso, so each one reads from its chest down.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const CREAM = "#f4f1ea";
const GOLD = "#e0a526";

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function poly(ctx: Ctx, fill: string, ...pts: number[]) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

/** A flat rounded patch: pockets, panels, plates. No stitching or outline. */
function patch(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string, r = 1) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** The plain torso in `fill`. */
function body(ctx: Ctx, t: Torso, fill: string, grow = 0) {
  // Flat, the cel look: the torso sprite's light pass adds the shade step.
  ctx.fillStyle = fill;
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.roundRect(t.x - grow, t.y, t.w + grow * 2, t.h + grow, R_TORSO);
  ctx.fill();
  ctx.stroke();
}

type NewOutfit = Extract<
  LobbyOutfit,
  "tracksuit" | "hawaiian" | "sailor" | "hivis" | "coverall" | "biker" | "kimono" | "tuxedo" | "spacesuit" | "armor"
>;

export const LOOK_OUTFITS: Record<NewOutfit, (ctx: Ctx, t: Torso) => void> = {
  tracksuit(ctx, t) {
    body(ctx, t, t.colour);
    for (const s of SIDES) patch(ctx, s * (t.w / 2 - 2) - 1.1, t.y + 2, 2.2, t.h - 3, CREAM, 1.1);
    rect(ctx, -0.6, t.y + 2, 1.2, t.h - 3, CREAM);
    patch(ctx, -1.1, t.y + 4, 2.2, 2.8, "#c9c4b8", 0.8);
    patch(ctx, t.x + 0.8, t.y + t.h - 2.6, t.w - 1.6, 2.2, t.dark, 1.1);
  },
  hawaiian(ctx, t) {
    body(ctx, t, t.colour);
    const petal = lighten(t.colour, 0.75);
    for (const [fx, fy] of [
      [-6.5, 5],
      [5.5, 4],
      [-3, 10.5],
      [7, 10],
    ] as const) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        dot(ctx, fx + Math.cos(a) * 1.8, t.y + fy + Math.sin(a) * 1.8, 1.45, petal);
      }
      dot(ctx, fx, t.y + fy, 1.2, "#f2b705");
    }
    poly(ctx, t.bare, -3.5, t.y, 3.5, t.y, 0, t.y + 7);
    rect(ctx, -0.6, t.y + 7, 1.2, t.h - 7.5, t.dark);
  },
  sailor(ctx, t) {
    const navy = "#1e3a8a";
    body(ctx, t, CREAM);
    // The square collar and the knotted neckerchief.
    poly(ctx, navy, t.x + 0.8, t.y + 1, 0, t.y + 9, t.x + t.w - 0.8, t.y + 1);
    poly(ctx, CREAM, -4.5, t.y + 1, 0, t.y + 6, 4.5, t.y + 1);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(t.x + 2.4, t.y + 2);
    ctx.lineTo(0, t.y + 7.8);
    ctx.lineTo(t.x + t.w - 2.4, t.y + 2);
    ctx.stroke();
    poly(ctx, t.colour, -1.6, t.y + 8, -3.4, t.y + 12.5, 0, t.y + 10);
    poly(ctx, t.colour, 1.6, t.y + 8, 3.4, t.y + 12.5, 0, t.y + 10);
    dot(ctx, 0, t.y + 8.6, 1.7, t.colour);
  },
  hivis(ctx, t) {
    body(ctx, t, t.colour);
    const lime = "#c6f135";
    for (const s of SIDES)
      poly(
        ctx,
        lime,
        s * (t.w / 2 - 0.4),
        t.y + 1.5,
        s * 3.5,
        t.y,
        s * 0.8,
        t.y + 6,
        s * 0.8,
        t.y + t.h,
        s * (t.w / 2 - 0.4),
        t.y + t.h,
      );
    for (const y of [t.h * 0.55, t.h * 0.78]) {
      rect(ctx, t.x + 0.8, t.y + y, t.w - 1.6, 2, "#dfe4ea");
      rect(ctx, -0.8, t.y + y, 1.6, 2, t.colour);
    }
    patch(ctx, t.x + t.w * 0.64, t.y + 3.2, 4, 3, "#fbfaf6", 0.8);
  },
  coverall(ctx, t) {
    body(ctx, t, t.colour);
    rect(ctx, -0.6, t.y + 1, 1.2, t.h - 1, "#c9c4b8");
    patch(ctx, t.x + 0.5, t.y + t.h * 0.66, t.w - 1, 2.8, t.dark, 1);
    patch(ctx, -2, t.y + t.h * 0.66 + 0.3, 4, 2.2, "#aab2bd", 0.6);
    // Reflective bands on the chest and a name patch.
    rect(ctx, t.x + 0.8, t.y + 7, t.w / 2 - 2, 1.8, "#dfe4ea");
    rect(ctx, 1.2, t.y + 7, t.w / 2 - 2, 1.8, "#dfe4ea");
    patch(ctx, t.x + 2.4, t.y + 3.2, 5.4, 2.8, CREAM, 0.8);
    patch(ctx, t.x + 3.2, t.y + 4, 3.8, 1.2, "#c81e2c", 0.4);
  },
  biker(ctx, t) {
    const leather = "#25222b";
    body(ctx, t, leather);
    poly(ctx, t.colour, -3.2, t.y, 3.2, t.y, 1, t.y + t.h, -1.6, t.y + t.h);
    for (const s of SIDES) poly(ctx, "#3b3745", s * 3, t.y, s * 8.5, t.y + 2, s * 2.2, t.y + 8);
    ctx.strokeStyle = "#c9ced6";
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(6.5, t.y + 6);
    ctx.lineTo(1.6, t.y + t.h - 0.5);
    ctx.stroke();
    ctx.lineCap = "butt";
    for (const s of SIDES) dot(ctx, s * 6.4, t.y + 4, 1, "#c9ced6");
    patch(ctx, t.x + 0.6, t.y + t.h - 2.8, t.w - 1.2, 2.2, "#15131a", 1);
    patch(ctx, -1.8, t.y + t.h - 3.1, 3.6, 2.8, "#c9ced6", 0.6);
  },
  kimono(ctx, t) {
    body(ctx, t, t.colour, 0.8);
    const trim = lighten(t.colour, 0.72);
    // The left panel over the right, a wide obi and its cord.
    poly(ctx, trim, -6, t.y, -3.2, t.y, 4.4, t.y + 9, 1.8, t.y + 9);
    poly(ctx, trim, 6, t.y, 3.4, t.y, 0.8, t.y + 4.4, 2.2, t.y + 6);
    rect(ctx, t.x - 0.6, t.y + t.h * 0.62, t.w + 1.2, 3.8, "#b3202d");
    rect(ctx, t.x - 0.6, t.y + t.h * 0.62 + 1.3, t.w + 1.2, 1.2, GOLD);
    for (const [px, py] of [
      [-7, 4.5],
      [7.4, 3.8],
      [-5.5, 12.2],
      [5, 12],
    ] as const) {
      dot(ctx, px, t.y + py, 1.4, CREAM);
      dot(ctx, px, t.y + py, 0.6, "#e879a8");
    }
  },
  tuxedo(ctx, t) {
    body(ctx, t, "#17151d");
    poly(ctx, "#fbfaf6", -5, t.y, 5, t.y, 0, t.y + 11.5);
    for (const s of SIDES) poly(ctx, "#3a3646", s * 5.2, t.y, s * 8, t.y + 3, s * 0.6, t.y + 11.5);
    for (let i = 0; i < 2; i++) dot(ctx, 0, t.y + 6.6 + i * 2.4, 0.75, "#17151d");
    poly(ctx, "#b3202d", -3.6, t.y + 2.6, 0, t.y + 4, -3.6, t.y + 5.6);
    poly(ctx, "#b3202d", 3.6, t.y + 2.6, 0, t.y + 4, 3.6, t.y + 5.6);
    dot(ctx, 0, t.y + 4.1, 0.9, "#8e1520");
    dot(ctx, t.x + 4, t.y + 7, 1.5, t.colour);
  },
  spacesuit(ctx, t) {
    body(ctx, t, "#eef1f5", 1);
    rect(ctx, t.x - 1, t.y + t.h * 0.7, t.w + 2, 2, t.colour);
    patch(ctx, -5.8, t.y + 3.2, 11.6, 6.4, "#aab2bd", 1.8);
    patch(ctx, -4.6, t.y + 4.4, 4.4, 2.8, "#1f2937", 0.8);
    dot(ctx, 1.8, t.y + 5.6, 1.1, "#e23b3b");
    dot(ctx, 4.2, t.y + 5.6, 1.1, "#4ade80");
    for (const s of SIDES) dot(ctx, s * (t.w / 2 - 2), t.y + 4.6, 2, "#2a5fb4");
    patch(ctx, t.x - 1, t.y + t.h - 1.4, t.w + 2, 2.4, "#aab2bd", 1.2);
  },
  armor(ctx, t) {
    const steel = "#9aa6b6";
    body(ctx, t, steel);
    // Pauldrons, a raised breastplate, faulds and an emblem in the outfit colour.
    // A raised breastplate a step lighter, chunky faulds a step darker, round pauldrons.
    ctx.fillStyle = "#b4bfcd";
    ctx.beginPath();
    ctx.moveTo(-7, t.y + 1);
    ctx.lineTo(7, t.y + 1);
    ctx.quadraticCurveTo(7, t.y + 11, 0, t.y + 13);
    ctx.quadraticCurveTo(-7, t.y + 11, -7, t.y + 1);
    ctx.fill();
    patch(ctx, t.x + 1, t.y + t.h - 3.4, t.w - 2, 2.2, celShade(steel, 0.24), 1.1);
    for (const s of SIDES) {
      ctx.fillStyle = "#cdd4de";
      ctx.beginPath();
      ctx.ellipse(s * (t.w / 2 - 0.5), t.y + 3, 4.6, 3.6, s * 0.45, 0, TAU);
      ctx.fill();
      dot(ctx, s * (t.w / 2), t.y + 3, 1, "#5b6472");
    }
    poly(ctx, t.colour, -3, t.y + 4, 3, t.y + 4, 2.4, t.y + 7.6, 0, t.y + 9.4, -2.4, t.y + 7.6);
    rect(ctx, -0.5, t.y + 4.6, 1, 4, CREAM);
  },
};
