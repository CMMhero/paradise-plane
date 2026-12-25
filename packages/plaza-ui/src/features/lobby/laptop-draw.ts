import type { RoomObject } from "@plaza/contracts";
import { facesAway } from "./desk-side";
import { playFrame, readPlay } from "./world-play";

/** Which app the laptop last had open, and its lid screen in the room (see panel-laptop.tsx). */

export type AppId = "type" | "snake" | "calc";
export const APPS: readonly AppId[] = ["type", "snake", "calc"];
export const isApp = (value: unknown): value is AppId => APPS.includes(value as AppId);

export const lastApp = (): AppId => {
  const app = readPlay<string>("laptop.app", "type");
  return isApp(app) ? app : "type";
};

/** Paints the laptop's screen: a glow with a tiny moving picture of the app this person opened last. */
export function drawLaptop(ctx: CanvasRenderingContext2D, object: RoomObject, now: number): void {
  const still = playFrame()?.reducedMotion ?? false;
  if (facesAway(object)) {
    // Its screen is on the other side: only its light on the base and past the lid.
    ctx.fillStyle = `rgba(125,211,252,${still ? 0.22 : 0.2 + 0.06 * Math.sin(now / 700)})`;
    ctx.fillRect(object.x + 1.4, object.y + 0.2, object.w - 2.8, 2.6);
    return;
  }
  const app = lastApp();
  const t = still ? 0 : now;
  const sx = object.x + 2;
  const sy = object.y + 1;
  const sw = object.w - 4;
  const sh = object.h - 5;
  ctx.save();
  ctx.fillStyle = "#0b1320";
  ctx.fillRect(sx, sy, sw, sh);
  if (app === "type") {
    ctx.fillStyle = "#7dd3fc";
    const bars = Math.min(4, 1 + (Math.floor(t / 600) % 4));
    for (let i = 0; i < bars; i++) ctx.fillRect(sx + 1.5, sy + 1.5 + i * 2.6, sw - 3 - (i % 2) * 5, 1.4);
  } else if (app === "snake") {
    ctx.fillStyle = "#4ade80";
    const head = Math.floor(t / 250) % 6;
    for (let i = 0; i < 3; i++) ctx.fillRect(sx + 1.5 + ((head + i) % 6) * 2.6, sy + sh / 2 - 1, 2, 2);
    ctx.fillStyle = "#f87171";
    ctx.fillRect(sx + sw - 4, sy + 2, 2, 2);
  } else {
    ctx.fillStyle = "#fbbf24";
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) ctx.fillRect(sx + 1.5 + c * 3.6, sy + 5 + r * 2.6, 2.4, 1.6);
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(sx + 1.5, sy + 1.2, sw - 3, 2.2);
  }
  // A soft glow over the keys below.
  ctx.globalAlpha = still ? 0.12 : 0.1 + 0.04 * Math.sin(t / 700);
  ctx.fillStyle = "#7dd3fc";
  ctx.fillRect(object.x, object.y + object.h - 4, object.w, 4);
  ctx.restore();
}
