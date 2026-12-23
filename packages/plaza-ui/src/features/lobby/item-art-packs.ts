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

/** One maraca, its handle ending at (0, 10): the left one red, the right one green. */
export function paintMaraca(ctx: Ctx, side: -1 | 1) {
  round(ctx, -1, 1, 2, 9, 1, "#a16207");
  cel(ctx, E(0, -3.6, 4.4, 5.4), side < 0 ? "#ef4444" : "#22c55e", 1.6, () => {
    line(ctx, 1.8, side < 0 ? "#facc15" : "#f97316", -4, -3, 4, -3);
    for (const dx of [-2, 0, 2]) circle(ctx, dx, -5.8, 0.75, "#ffffff");
  });
}

/** The art of each pack item, by inventory id. */
export const PACK_ITEM_ART: Record<string, (ctx: Ctx, t: number) => void> = {
  "stress-ball"(ctx, t) {
    const squash = t > 0 ? Math.sin(t * Math.PI) : 0;
    oval(ctx, 0.6, 8.6, 8, 1.8, CONTACT);
    // A smiley that squints when squeezed, shaded with the ball.
    cel(ctx, E(0, 1 + squash * 2, 8.5 + squash * 2.5, 8.5 - squash * 2.5), "#f97316", 2.2, () => {
      circle(ctx, -2.8, -0.5 + squash * 2, 1.2, "#7c2d12");
      circle(ctx, 2.8, -0.5 + squash * 2, 1.2, "#7c2d12");
      ctx.strokeStyle = "#7c2d12";
      ctx.lineWidth = 1.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 2 + squash * 2, 3, 0.2, Math.PI - 0.2);
      ctx.stroke();
    });
  },
  "lucky-coin"(ctx, t) {
    // Edge-on while it flips, face-on at rest.
    const k = t > 0 ? Math.abs(Math.cos(t * TAU * 6)) : 1;
    oval(ctx, 0, 0, 9 * k + 0.8, 9, "#a16207");
    cel(ctx, E(0, 0, 8 * k + 0.4, 8), "#eab308", 1.6);
    if (k > 0.4) {
      ctx.save();
      ctx.scale(k, 1);
      ctx.strokeStyle = "#a16207";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, TAU);
      ctx.stroke();
      // A four-leaf clover stamped in the middle.
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4 + Math.PI / 4;
        circle(ctx, Math.cos(a) * 1.8, Math.sin(a) * 1.8 - 0.6, 1.7, "#ca8a04");
      }
      line(ctx, 1.1, "#ca8a04", 0, 0.6, 0.8, 4);
      ctx.restore();
    }
  },
  "spinning-top"(ctx, t) {
    const spin = t > 0 ? t * TAU * 10 : 0;
    oval(ctx, 0, 9.6, 6, 1.4, CONTACT);
    // Body: a wide wooden cone with painted bands that slide as it spins.
    cel(ctx, P(-9, -1, 9, -1, 0.8, 9.4, -0.8, 9.4), "#d6a565", 2.4);
    oval(ctx, 0, -1, 9, 2.8, "#e3b77c");
    for (let i = 0; i < 3; i++) {
      const off = Math.sin(spin + i * 2.1) * 4;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-9, -1);
      ctx.lineTo(9, -1);
      ctx.lineTo(0.8, 9.4);
      ctx.lineTo(-0.8, 9.4);
      ctx.closePath();
      ctx.clip();
      line(ctx, 1.6, ["#dc2626", "#2563eb", "#16a34a"][i]!, off - 5 + i * 3, 0.5, off * 0.3 - 1 + i, 7);
      ctx.restore();
    }
    round(ctx, -7.4, 1.4, 14.8, 1.8, 0.9, "#dc2626");
    round(ctx, -1.4, -9, 2.8, 8, 1.2, "#7c4a21");
    circle(ctx, 0, -9, 1.6, "#9a6431");
  },
  "squeaky-chicken"(ctx, t) {
    const squash = t > 0 ? Math.sin(t * Math.PI) : 0;
    ctx.save();
    ctx.translate(0, squash * 1.5);
    ctx.scale(1 + squash * 0.12, 1 - squash * 0.15);
    // A long rubber chicken, head up on the right.
    const chicken = (c: Ctx) => {
      c.moveTo(-10, 4);
      c.quadraticCurveTo(-8, -2, 0, -1);
      c.quadraticCurveTo(5, -1, 5.6, -6);
      c.lineTo(8.4, -6.4);
      c.quadraticCurveTo(9, 3, 1, 6);
      c.quadraticCurveTo(-6, 8, -10, 4);
      c.closePath();
    };
    cel(ctx, [chicken, C(7, -7, 3)], "#fde68a", 1.8);
    poly(ctx, "#ef4444", 5.4, -9.6, 6.6, -12, 7.6, -9.8, 8.6, -11.6, 9.2, -9.2);
    poly(ctx, "#f97316", 9.6, -7.8, 12.4, -6.6, 9.6, -5.8);
    oval(ctx, 9, -4.6, 0.9, 1.4, "#ef4444");
    // Squeezed shut eyes, the famous ones.
    line(ctx, 1.1, "#1f2937", 6.4, -7.8, 7.8, -7.2, 6.4, -6.6);
    for (const x of [-4, -1.6]) line(ctx, 1.3, "#f97316", x, 6.6, x - 0.6, 10, x + 1.2, 10);
    ctx.restore();
  },
  pinwheel(ctx, t) {
    const spin = t > 0 ? t * TAU * 12 : 0.3;
    line(ctx, 1.4, "#8a6a43", 0, 0, 0, 11.5);
    const colours = ["#ef4444", "#facc15", "#22c55e", "#3b82f6"];
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(spin + (i * TAU) / 4);
      poly(ctx, colours[i]!, 0, 0, 0, -9.5, 6.5, -6.5);
      poly(ctx, "rgba(44,30,82,0.2)", 0, 0, 6.5, -6.5, 3, -3);
      ctx.restore();
    }
    circle(ctx, 0, 0, 1.4, "#f8fafc");
    circle(ctx, 0, 0, 0.6, "#64748b");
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
    const turn = t > 0 ? t * TAU * 3 : 0;
    // A small wooden box, lid up, a dancer turning on the mirror.
    cel(ctx, RR(-9, 1, 18, 9, 1.4), "#8a4b2a", 1.6);
    round(ctx, -9, 1, 18, 2, 1, "#a8603a");
    poly(ctx, "#7a3f22", -9, 1, 9, 1, 7, -9, -7, -9);
    poly(ctx, "#cbd5e1", -6, -0.4, 6, -0.4, 4.8, -7, -4.8, -7);
    for (const x of [-6, 0, 6]) circle(ctx, x, 5.6, 0.9, "#e0a526");
    // The dancer: a spinning skirt and arms up.
    const w = Math.abs(Math.cos(turn)) * 2 + 1.2;
    poly(ctx, "#f9a8d4", -w, 0.6, w, 0.6, 0.6, -2.4, -0.6, -2.4);
    line(ctx, 0.7, "#fbcfe8", 0, -2.4, 0, -5);
    circle(ctx, 0, -5.8, 1, "#fde2cf");
    line(ctx, 0.5, "#fde2cf", -1.4 * Math.cos(turn), -6.8, 0, -4.4, 1.4 * Math.cos(turn), -6.8);
    // The key on the side.
    line(ctx, 1, "#e0a526", 9, 5, 11, 5);
    oval(ctx, 11.6, 5, 0.8, 2 * Math.abs(Math.cos(turn)) + 0.3, "#e0a526");
  },
  "toy-robot"(ctx, t) {
    const bob = t > 0 ? -Math.abs(Math.sin(t * TAU * 4)) * 1.4 : 0;
    ctx.save();
    ctx.translate(0, bob);
    for (const x of [-3.4, 1.4]) round(ctx, x, 6.4, 2, 4, 0.6, "#64748b");
    cel(ctx, RR(-6, -1, 12, 8, 1.6), "#94a3b8", 1.4);
    round(ctx, -3.8, 0.8, 7.6, 3.6, 0.8, "#1e293b");
    for (let i = 0; i < 3; i++) circle(ctx, -2 + i * 2, 2.6, 0.7, ["#ef4444", "#facc15", "#22c55e"][i]!);
    for (const s of [-1, 1]) round(ctx, s * 7.6 - 1, 0, 2, 5.6, 1, "#64748b");
    cel(ctx, RR(-5, -9, 10, 7.4, 2), "#cbd5e1", 1.4);
    circle(ctx, -2.2, -5.6, 1.4, "#0ea5e9");
    circle(ctx, 2.2, -5.6, 1.4, "#0ea5e9");
    line(ctx, 1.1, "#475569", -1.6, -3.2, 1.6, -3.2);
    line(ctx, 1, "#475569", -2, -9, -3, -11.4);
    line(ctx, 1, "#475569", 2, -9, 3, -11.4);
    circle(ctx, -3, -11.6, 0.9, "#ef4444");
    circle(ctx, 3, -11.6, 0.9, t > 0 && Math.floor(t * 12) % 2 ? "#facc15" : "#ef4444");
    // The wind-up key at the back.
    line(ctx, 1, "#e0a526", 6, 3, 9, 3);
    oval(ctx, 9.6, 3, 0.8, 2.2, "#e0a526");
    ctx.restore();
  },
  "crystal-ball"(ctx, t) {
    const swirl = t > 0 ? t * TAU * 2 : 0;
    // The stand.
    poly(ctx, "#7c4a21", -6.5, 10.5, 6.5, 10.5, 4.6, 5.6, -4.6, 5.6);
    round(ctx, -7, 9.6, 14, 1.8, 0.8, "#5b3417");
    // The glass with mist inside, turning while it is used, under one hard shade step.
    cel(ctx, C(0, -1.6, 8.6), "#7c3aed", 2.2, () => {
      for (let i = 0; i < 4; i++) {
        const a = swirl + i * 1.6;
        oval(ctx, Math.cos(a) * 3, -1.6 + Math.sin(a) * 2.4, 3.4, 1.4, "#a78bfa", a);
      }
      circle(ctx, 0, -1.6, 1.8, t > 0 ? "#fde68a" : "#e9c46a");
    });
  },
  "lava-lamp"(ctx, t) {
    const time = t > 0 ? t * 10 : 0;
    // Metal base and cap, the glass in between with warm blobs.
    cel(ctx, P(-5, 11, 5, 11, 3, 4, -3, 4), "#94a3b8", 1.2);
    poly(ctx, "#94a3b8", -2, -11, 2, -11, 2.6, -8, -2.6, -8);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-2.6, -8);
    ctx.lineTo(2.6, -8);
    ctx.lineTo(4.2, 4);
    ctx.lineTo(-4.2, 4);
    ctx.closePath();
    ctx.fillStyle = "#7c3aed";
    ctx.fill();
    ctx.clip();
    for (const [x, y, r] of [
      [-1, 1.6, 2.4],
      [1.2, -3, 1.8],
      [-0.6, -6, 1.2],
    ] as const)
      circle(ctx, x + Math.sin(time + y) * 0.8, y + Math.sin(time * 0.7 + x) * 1.6, r, "#fb923c");
    ctx.fillStyle = "rgba(44,30,82,0.2)";
    ctx.fillRect(1.6, -9, 4, 14);
    ctx.restore();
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
    const egg = (c: Ctx) => {
      c.moveTo(0, -11);
      c.bezierCurveTo(7, -11, 8.4, 2, 7, 6);
      c.bezierCurveTo(5.6, 10, -5.6, 10, -7, 6);
      c.bezierCurveTo(-8.4, 2, -7, -11, 0, -11);
      c.closePath();
    };
    // Scales, a gold band and a glowing crack, all under the shell's one shade step.
    cel(ctx, egg, "#14917f", 2.4, () => {
      for (let row = 0; row < 4; row++)
        for (let i = -2; i <= 2; i++) {
          const x = i * 2.8 + (row % 2) * 1.4;
          const y = -6 + row * 3.4;
          if (Math.abs(x) > 6.4 - Math.abs(y + 1) * 0.2) continue;
          ctx.strokeStyle = "#5fd1bd";
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0.1, Math.PI - 0.1);
          ctx.stroke();
        }
      line(ctx, 1.8, "#e0a526", -7, 3.4, 7, 3.4);
      line(ctx, 1.3, "#fdba74", -1, -10, 0.6, -7, -1.2, -5, 1, -2.4);
    });
    ctx.restore();
  },
};
