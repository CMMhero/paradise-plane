import { between } from "./act-body";
import { box } from "./act-art";
import { celShade } from "./cel";
import { sinceTouch } from "./touch";
import type { ObjectHandler, registerObjectHandler } from "./world-objects";

/**
 * The pantry's fridge. The room's decor paints it shut; while someone takes an apple (`fridge` in act-things.ts)
 * the lower door stands open here, its light on. Nothing is taken from anywhere: it is only for show.
 */
const STEEL = "#d6dce1";
/** Where the two doors meet, as prop-appliances.ts paints them. */
const SPLIT = 0.4;

const draw: NonNullable<ObjectHandler["draw"]> = (ctx, o, now) => {
  const open = between(sinceTouch(o.id, now), 300, 640, 1_450, 1_760);
  if (open <= 0.01) return;
  const x = o.x + 2;
  const y = o.y + o.h * SPLIT + 2;
  const w = o.w - 6;
  const h = o.h * (1 - SPLIT) - 9;
  box(ctx, x, y, w, h, 2, "#fdf7e2");
  box(ctx, x + 2, y + 2, w - 4, h - 4, 1.6, "#fffdf2");
  for (const [v, row] of [
    [0.34, ["#c8323a", "#6fae3c", "#c8323a", "#f0c33a"]],
    [0.66, ["#63a8f0", "#f6f3ec", "#e8912c", "#63a8f0"]],
    [0.96, ["#6fae3c", "#6fae3c", "#c8323a", "#e8912c"]],
  ] as const) {
    ctx.fillStyle = "#c6d3da";
    ctx.fillRect(x + 2, y + h * v, w - 4, 1.2);
    row.forEach((colour, i) => box(ctx, x + 6 + i * 13, y + h * v - 9, 8, 9, v === 0.66 ? 1.4 : 4, colour));
  }
  // The door on its left hinge, coming round towards us.
  const wide = w * (1 - open * 0.86);
  const lean = open * 5;
  ctx.fillStyle = celShade(STEEL, 0.16 + 0.12 * open);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + wide, y + lean);
  ctx.lineTo(x + wide, y + h + lean);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
  box(ctx, x + Math.max(1, wide - 11 * (1 - open * 0.8)), y + lean + 6, 3 * (1 - open * 0.5), 34, 1.4, "#929ca6");
};

export function registerFridge(register: typeof registerObjectHandler) {
  register("prop:fridge", { verb: () => "Take an apple", run: () => {}, draw });
}
