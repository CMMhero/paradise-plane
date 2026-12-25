import type { LobbyRoomDef, LobbyRoomId, ObjectUse } from "@plaza/contracts";
import { addMote } from "./motes";
import { clamp01, hash1, smoothstep } from "./procedural";
import { officeHour, skyHour, SUNRISE, SUNSET } from "./sky";
import { cloudCover, currentWeather, rainAmount } from "./weather";
import { gustAt, windForce } from "./wind";

/**
 * What is in the air of a place by itself: leaves and petals crossing the garden on the wind, fireflies after
 * dark, dust in the big halls, sparks under a raised car, drops off the frame of a wet door. (Dust in the sun's
 * beams is light-frame.ts, steam and fire world-ambient.ts, the tanks' bubbles aquarium.ts.)
 *
 * Everything keeps its place in the room, not on the screen, as a function of the clock. Few of each, and only
 * those in sight are drawn. None of it under reduced motion.
 */

type Ctx = CanvasRenderingContext2D;
type View = { x0: number; y0: number; x1: number; y1: number };

export const MAX_DRIFT = 30;
export const MAX_FIREFLIES = 26;
export const MAX_DUST = 34;

const DRIFT_COLORS = ["#7fae52", "#a9b84a", "#f2a0c4", "#ffffff", "#6f9f48"] as const;
const DUSTY: Partial<Record<LobbyRoomId, string>> = {
  warehouse: "#fff2d2",
  archive: "#fff0d8",
  library: "#fff0d8",
  garage: "#ffffff",
};

/** 0 by day to 1 in the dark, over the half hour round sunset and sunrise. */
export function nightAt(now: number): number {
  const hour = skyHour() ?? officeHour(now);
  return clamp01(Math.max((hour - SUNSET) / 0.7, (SUNRISE - hour) / 0.7));
}

/** A path across the room and in again on the other side. */
const across = (from: number, speed: number, s: number, span: number) => {
  const x = (from * span + speed * s) % span;
  return x < 0 ? x + span : x;
};

/** What sets each leaf apart, worked out once. */
const LEAVES = Array.from({ length: MAX_DRIFT }, (_, i) => ({
  pace: 16 + hash1(i, 1) * 16,
  from: hash1(i, 2),
  row: hash1(i, 3),
  shy: hash1(i, 4) * 0.45,
  spin: 1.4 + hash1(i, 5),
}));

function drift(ctx: Ctx, room: LobbyRoomDef, now: number, view: View) {
  const w = currentWeather();
  // Heavy rain keeps them on the ground.
  const dry = 1 - clamp01((rainAmount(w) - 0.2) / 0.4);
  if (dry <= 0) return;
  const force = windForce(w, true);
  const s = (now / 1_000) % 86_400;
  const span = room.size.width + 160;
  for (let i = 0; i < MAX_DRIFT; i++) {
    const leaf = LEAVES[i]!;
    const speed = leaf.pace * (0.7 + force * 1.8);
    const x = across(leaf.from, speed, s, span) - 80;
    if (x < view.x0 - 10 || x > view.x1 + 10) continue;
    const y = 90 + leaf.row * (room.size.height - 180) + Math.sin(s * 0.7 + i * 2.1) * 16 + Math.sin(s * 1.9 + i) * 5;
    if (y < view.y0 - 10 || y > view.y1 + 10) continue;
    // They come up with a gust and settle out of sight between.
    const shown = smoothstep(clamp01(gustAt(x, y, now) * 1.5 - leaf.shy)) * dry;
    if (shown < 0.04) continue;
    const turn = s * leaf.spin + i;
    const flat = 0.25 + 0.75 * Math.abs(Math.sin(turn * 1.3));
    const long = i % 5 === 2 || i % 5 === 3 ? 1.5 : 2.3;
    const c = Math.cos(turn) * long;
    const n = Math.sin(turn) * long * 0.7;
    ctx.globalAlpha = shown * 0.9;
    ctx.fillStyle = DRIFT_COLORS[i % 5]!;
    ctx.beginPath();
    ctx.moveTo(x - c, y - n);
    ctx.quadraticCurveTo(x - n * flat, y + c * flat, x + c, y + n);
    ctx.quadraticCurveTo(x + n * flat, y - c * flat, x - c, y - n);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Slow wanderers over the grass, each breathing its own light: no blinking. After the night's tint. */
export function drawFireflies(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean, view: View): void {
  if (room.id !== "garden") return;
  const dark = nightAt(now) * (1 - clamp01(rainAmount(currentWeather()) * 4));
  if (dark <= 0) return;
  const s = still ? 0 : (now / 1_000) % 86_400;
  for (let i = 0; i < MAX_FIREFLIES; i++) {
    const x =
      70 + hash1(i, 11) * (room.size.width - 140) + Math.sin(s * 0.23 + i) * 34 + Math.sin(s * 0.61 + i * 3) * 9;
    const y =
      110 + hash1(i, 12) * (room.size.height - 210) + Math.cos(s * 0.19 + i * 2) * 22 + Math.sin(s * 0.83 + i) * 6;
    if (x < view.x0 - 8 || x > view.x1 + 8 || y < view.y0 - 8 || y > view.y1 + 8) continue;
    const glow = still ? 0.7 : smoothstep(clamp01(Math.sin(s * (0.9 + hash1(i, 13) * 0.5) + i * 1.7) * 0.8 + 0.45));
    if (glow < 0.03) continue;
    ctx.fillStyle = "#e9ff8f";
    ctx.globalAlpha = glow * dark * 0.16;
    ctx.beginPath();
    ctx.arc(x, y, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = glow * dark * 0.95;
    ctx.beginPath();
    ctx.arc(x, y, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function dust(ctx: Ctx, room: LobbyRoomDef, colour: string, now: number, view: View) {
  const s = (now / 1_000) % 86_400;
  const top = room.walk.minY - 10;
  const high = room.size.height - top - 30;
  ctx.fillStyle = colour;
  for (let i = 0; i < MAX_DUST; i++) {
    const x = across(hash1(i, 21), 3 + hash1(i, 22) * 3, s, room.size.width - 40) + 20 + Math.sin(s * 0.4 + i) * 5;
    if (x < view.x0 || x > view.x1) continue;
    const k = across(hash1(i, 23), 0.012 + hash1(i, 24) * 0.01, s, 1);
    const y = top + k * high;
    if (y < view.y0 || y > view.y1) continue;
    ctx.globalAlpha = Math.sin(k * Math.PI) * (0.16 + 0.12 * Math.sin(s * 0.9 + i * 2));
    const size = 1 + hash1(i, 25) * 0.6;
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;
}

/** Drops off the frame of the door to the garden while it rains, each with a small ring where it lands. */
function drips(ctx: Ctx, room: LobbyRoomDef, now: number, view: View) {
  const rain = rainAmount(currentWeather());
  if (rain <= 0) return;
  for (const door of room.doors) {
    if (door.to !== "garden" || door.y < view.y0 - 60 || door.x > view.x1 || door.x + door.w < view.x0) continue;
    const from = door.y - 22;
    for (let i = 0; i < 4; i++) {
      const period = 1_500 + hash1(i, 31) * 900 - rain * 500;
      const cycle = Math.floor(now / period + hash1(i, 32));
      const k = now / period + hash1(i, 32) - cycle;
      const x = door.x + 10 + hash1(cycle + i * 7, 33) * (door.w - 20);
      const fall = clamp01((k - 0.35) / 0.2);
      if (k < 0.55) {
        // It swells on the frame, then lets go.
        ctx.fillStyle = "#cfe8f8";
        ctx.globalAlpha = 0.85 * clamp01(k / 0.2);
        ctx.fillRect(x - 0.6, from + fall * fall * 20, 1.2, 1.4 + fall * 1.4);
      } else {
        const r = (k - 0.55) / 0.45;
        ctx.strokeStyle = "#dceefa";
        ctx.lineWidth = 0.7;
        ctx.globalAlpha = (1 - r) * 0.6;
        ctx.beginPath();
        ctx.ellipse(x, from + 21.5, 0.8 + r * 4.6, 0.4 + r * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

let sparkedAt = 0;
/** Somebody works under the raised car: now and then a short spray of sparks, never a flash. */
function sparks(room: LobbyRoomDef, objects: ReadonlyMap<string, ObjectUse> | undefined, now: number) {
  const lift = room.objects.find((object) => object.kind === "carlift");
  const use = lift && objects?.get(lift.id);
  if (!lift || !use || use.until < now) return;
  const slot = Math.floor(now / 160);
  // Half a second of it in every five.
  if (slot === sparkedAt || slot % 31 > 3) return;
  sparkedAt = slot;
  for (let i = 0; i < 3; i++) {
    const a = hash1(slot * 3 + i, 41);
    addMote("spark", room.id, lift.x + lift.w * 0.42, lift.y + lift.h * 0.55, now, {
      floor: lift.y + lift.h * 0.9,
      vx: (a - 0.5) * 120,
      up: 20 + hash1(slot + i, 42) * 40,
      size: 1.2,
      color: i % 2 ? "#ffd98a" : "#ffb347",
    });
  }
}

/** The room's own air, over its things and under its people. */
export function drawAir(
  ctx: Ctx,
  room: LobbyRoomDef,
  objects: ReadonlyMap<string, ObjectUse> | undefined,
  now: number,
  still: boolean,
  view: View,
): void {
  if (still) return;
  if (room.id === "garden") drift(ctx, room, now, view);
  else drips(ctx, room, now, view);
  const colour = DUSTY[room.id];
  // On a gray day the halls' lamps show less of it.
  if (colour && cloudCover(currentWeather()) < 0.95) dust(ctx, room, colour, now, view);
  if (room.id === "garage") sparks(room, objects, now);
}
