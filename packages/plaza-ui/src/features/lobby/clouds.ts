import { ROOM_PLAN, TERRACE, type LobbyRoomDef, type LobbyRoomId, type OfficeWeather } from "@plaza/contracts";
import { nightAt } from "./air";
import { onCanvasReset } from "./canvas-reset";
import { clamp01, hash1, lerp, smoothstep } from "./procedural";
import { cloudCover } from "./weather";

/**
 * Cloud shadows over everything under the open sky: the garden and its golf course, the cafe's terrace, the
 * garage's lane. One field for all of them, laid over the building's own ground, so a shadow that drifts off the
 * garden comes over the terrace next. It moves the way the wind goes (wind.ts) and is the same on every screen.
 *
 * The field is a small picture that repeats without a seam, painted once from smooth noise and drawn large, once
 * a frame, over the floor, the plants and the people alike.
 */

type Ctx = CanvasRenderingContext2D;
type View = { x0: number; y0: number; x1: number; y1: number };
type Open = { x: number; y: number; w: number; h: number };

/** How the field travels, room units a second: left to right and a little down, like the gusts. */
export const CLOUD_SPEED = { x: 27, y: 9.5 } as const;
const SIDE = 160;
/** One picture covers this many units before it repeats: more than any room is wide. */
export const FIELD = 2_560;

/** Which part of an outdoor place is open to the sky (null: all of it). Where the rooms lie: contracts `ROOM_PLAN`. */
const OPEN: Partial<Record<LobbyRoomId, Open | null>> = {
  garden: null,
  // The terrace, outside the cafe's glass wall and next to the garden.
  cafe: { x: TERRACE.x + 10, y: 0, w: TERRACE.right - TERRACE.x - 10, h: 4_000 },
  garage: { x: 0, y: 738, w: 4_000, h: 400 },
};
const HERE = { x: 0, y: 0 };

const skies = new WeakMap<LobbyRoomDef, Open | null>();
/** The part of `room` under the open sky, or null. */
export function openSky(room: LobbyRoomDef): Open | null {
  let sky = skies.get(room);
  if (sky !== undefined) return sky;
  const part = OPEN[room.id];
  const { width, height } = room.size;
  const { x, y, w, h } = part ?? { x: 0, y: 0, w: width, h: height };
  sky = part === undefined ? null : { x, y, w: Math.min(w, width - x), h: Math.min(h, height - y) };
  skies.set(room, sky);
  return sky;
}

/** Smooth noise that repeats every `across` by `down` cells, 0 to 1. */
function tileNoise(x: number, y: number, across: number, down: number, seed: number): number {
  const at = (cx: number, cy: number) => hash1((cx % across) + (cy % down) * across, seed);
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const fx = smoothstep(x - cx);
  const fy = smoothstep(y - cy);
  return lerp(lerp(at(cx, cy), at(cx + 1, cy), fx), lerp(at(cx, cy + 1), at(cx + 1, cy + 1), fx), fy);
}

/** How thick the cloud is over a point of the field, 0 to 1, with `u` and `v` as shares of it. */
export function cloudAt(u: number, v: number): number {
  // Whole numbers of cells each way, so the picture meets itself; wider than tall, as the wind draws them out.
  const n =
    tileNoise(u * 4, v * 6, 4, 6, 11) * 0.62 +
    tileNoise(u * 9, v * 13, 9, 13, 23) * 0.27 +
    tileNoise(u * 18, v * 26, 18, 26, 31) * 0.11;
  return smoothstep(clamp01((n - 0.5) / 0.18));
}

/** How dark the shadows are: plain to see in the sun, a little less under gray, gone under a closed sky and at night. */
export function shadowStrength(w: OfficeWeather, now: number): number {
  const cover = cloudCover(w);
  const broken = clamp01((0.94 - cover) / 0.2);
  const day = 0.21 - 0.05 * clamp01(cover / 0.6);
  return broken * day * (1 - nightAt(now));
}

/** Where the field's corner lies at `now` for the common ground, within one repeat. */
export function fieldOffset(now: number): { x: number; y: number } {
  const s = now / 1_000;
  offset.x = (s * CLOUD_SPEED.x) % FIELD;
  offset.y = (s * CLOUD_SPEED.y) % FIELD;
  return offset;
}
const offset = { x: 0, y: 0 };

/** How much of a cloud is over (`x`, `y`) of `room` right now, 0 to 1. */
export function shadeAt(room: LobbyRoomDef, x: number, y: number, now: number): number {
  const at = ROOM_PLAN[room.id] ?? HERE;
  const go = fieldOffset(now);
  return cloudAt((((x + at.x - go.x) / FIELD) % 1) + 1, (((y + at.y - go.y) / FIELD) % 1) + 1);
}

/** The field twice over each way, so any view lies inside one piece of it. */
let field: HTMLCanvasElement | null = null;
let tried = false;
onCanvasReset(() => {
  field = null;
  tried = false;
});
function picture(): HTMLCanvasElement | null {
  if (tried || typeof document === "undefined") return field;
  tried = true;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE * 2;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const image = g.createImageData(SIDE, SIDE);
  for (let py = 0; py < SIDE; py++)
    for (let px = 0; px < SIDE; px++) {
      const i = (py * SIDE + px) * 4;
      // A cool shade, never black.
      image.data[i] = 24;
      image.data[i + 1] = 34;
      image.data[i + 2] = 62;
      // The full range here and the low strength when it is drawn: no steps to see.
      image.data[i + 3] = Math.round(cloudAt(px / SIDE, py / SIDE) * 255);
    }
  for (const x of [0, SIDE]) for (const y of [0, SIDE]) g.putImageData(image, x, y);
  return (field = canvas);
}

/** Draws the shadows over what is open to the sky and in sight. `still`: they stand where they are. */
export function drawCloudShadows(
  ctx: Ctx,
  room: LobbyRoomDef,
  w: OfficeWeather,
  now: number,
  still: boolean,
  view: View,
  /** Less of them, 1 all to 0 none. */
  share = 1,
) {
  const open = openSky(room);
  if (!open) return;
  const strength = shadowStrength(w, now) * share;
  if (strength < 0.008) return;
  const x0 = Math.max(view.x0, open.x);
  const y0 = Math.max(view.y0, open.y);
  const x1 = Math.min(view.x1, open.x + open.w);
  const y1 = Math.min(view.y1, open.y + open.h);
  if (x1 <= x0 || y1 <= y0) return;
  const image = picture();
  if (!image) return;
  const at = ROOM_PLAN[room.id] ?? HERE;
  const go = fieldOffset(still ? 0 : now);
  const scale = SIDE / FIELD;
  // Where the view's corner lies in the field, within its first repeat.
  const u = (((x0 + at.x - go.x) % FIELD) + FIELD) % FIELD;
  const v = (((y0 + at.y - go.y) % FIELD) + FIELD) % FIELD;
  const w1 = Math.min(x1 - x0, FIELD);
  const h1 = Math.min(y1 - y0, FIELD);
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = strength;
  ctx.drawImage(image, u * scale, v * scale, w1 * scale, h1 * scale, x0, y0, w1, h1);
  ctx.globalAlpha = 1;
}
