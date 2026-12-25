import type { LobbyRoomDef } from "@plaza/contracts";
import { canvasEpoch, releaseCanvas } from "./canvas-reset";
import { shadeAt, shadowStrength } from "./clouds";
import type { ViewBox } from "./cull";
import { apart, beamPoint, boundsOf, FAINT, patchOf, sunOf, type Sun } from "./light";
import { litBoxes, NIGHT, paintNight, paintSunlight } from "./light-bake";
import { setLight, softDot, type FrameLight } from "./light-cast";
import { GLOSSY_FLOORS, lightPlan } from "./room-art";
import { OUTDOOR } from "./room-art-world";
import { skyAt, skyBucket, skyHour } from "./sky";
import { cloudCover, currentWeather, rainAmount } from "./weather";

/**
 * The room's light, frame by frame. `beginLight` runs first in every frame: it reads the sun, the
 * blinds, the switch and the lamps, and hands them to light-cast.ts for the shadows of whoever
 * moves. Two see-through layers per room hold the light itself, each a small canvas copied with
 * one `drawImage`:
 *
 * - the sun on the floor under the windows (`drawSunlit`), painted again when the sun has moved a
 *   step (`SUN_STEP_MS`) or the weather turned; the blinds only fade it;
 * - the dark of a room with its lights off, thin round the lamps (`drawNight`), which takes the
 *   place of the flat tint, so lamps cost nothing extra.
 *
 * Both are soft, so they are painted at a low scale and stretched.
 */

type Ctx = CanvasRenderingContext2D;

/** Office time between two steps of the sun on the floor: a couple of units at most. */
export const SUN_STEP_MS = 3 * 60_000;
const SUN_SCALE = 0.75;
const NIGHT_SCALE = 0.25;

type Layer = { canvas: HTMLCanvasElement; key: string; epoch: number };
/** One room is shown at a time: its layers replace the last room's. */
const layers: { sun: Layer | null; night: Layer | null } = { sun: null, night: null };
/** How many times each was painted, for tests and the bench. */
export const lightBuilds = { sun: 0, night: 0 };

function layerOf(slot: "sun" | "night", key: string, w: number, h: number, scale: number, paint: (c: Ctx) => void) {
  const kept = layers[slot];
  if (kept && kept.key === key && kept.epoch === canvasEpoch()) return kept.canvas;
  if (typeof document === "undefined") return null;
  // The same canvas again when it fits: a sun step frees and asks for no memory.
  const pw = Math.ceil(w * scale);
  const ph = Math.ceil(h * scale);
  const canvas = kept?.canvas ?? document.createElement("canvas");
  canvas.width = pw;
  canvas.height = ph;
  const c = canvas.getContext("2d");
  if (!c || typeof c.createRadialGradient !== "function") return null;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  paint(c);
  layers[slot] = { canvas, key, epoch: canvasEpoch() };
  lightBuilds[slot] += 1;
  return canvas;
}

/** Frees both layers (the room was left). */
export function disposeLight(): void {
  for (const slot of ["sun", "night"] as const) {
    if (layers[slot]) releaseCanvas(layers[slot].canvas);
    layers[slot] = null;
  }
  setLight(null);
}

const NO_SUN: Sun = { x: 0, y: 1, strength: 0, colour: "#ffffff" };
const frame = {
  ctx: null as unknown as Ctx,
  k: 1,
  x: 0,
  y: 0,
  outdoor: false,
  sun: NO_SUN,
  sunLevel: 0,
  panes: [],
  patches: [],
  floor: 0,
  lamps: [],
  ceiling: 1,
  lite: false,
} as FrameLight;
let sunKey = "";

const weatherNow = () => {
  const w = currentWeather();
  return { cloud: cloudCover(w), rain: rainAmount(w) };
};

/** The sun's step and the weather, as a key: the sun is worked out again (and repainted) only when it changes. */
const stepKey = (now: number, weather: { cloud: number; rain: number }) =>
  `${skyBucket(now, weather)}:${skyHour() ?? Math.floor(now / SUN_STEP_MS)}`;

export type LightScene = {
  room: LobbyRoomDef;
  now: number;
  camera: { x: number; y: number };
  /** Device pixels per room unit. */
  k: number;
  /** 0 lit to 1 with the lights off, and the blinds 0 up to 1 shut (world-fx.ts). */
  dark: number;
  blinds: number;
  lite: boolean;
};

export function beginLight(ctx: Ctx, scene: LightScene): void {
  const { room, now } = scene;
  const plan = lightPlan(room);
  const weather = weatherNow();
  const key = stepKey(now, weather);
  if (key !== sunKey || frame.panes !== plan.panes) {
    sunKey = key;
    frame.sun = sunOf(skyAt(now, weather));
    frame.panes = plan.panes;
    frame.patches = plan.panes.map((pane) => patchOf(pane, plan.floor, frame.sun));
    // From the glass down to the end of its patch, and the mirrored window under it.
    sunBoxes = apart(
      frame.patches.map((patch, i) => {
        const { x0, x1, hi } = plan.panes[i]!;
        return boundsOf([...patch, x0, plan.floor - hi, x1, plan.floor + 62], 8);
      }),
    );
  }
  frame.ctx = ctx;
  frame.k = scene.k;
  frame.x = scene.camera.x;
  frame.y = scene.camera.y;
  frame.outdoor = OUTDOOR.has(room.id);
  frame.floor = plan.floor;
  frame.lamps = plan.lamps;
  frame.ceiling = 1 - scene.dark;
  frame.lite = scene.lite;
  frame.sunLevel = frame.outdoor || plan.panes.length > 0 ? frame.sun.strength * (1 - scene.blinds) : 0;
  setLight(frame);
}

type Box = { x: number; y: number; w: number; h: number };
/** Where each layer has anything on it: only that is copied, since stretching a whole screen is what costs. */
let sunBoxes: readonly Box[] = [];
let nightBoxes: { key: string; boxes: readonly Box[] } = { key: "", boxes: [] };

/**
 * Copies the boxes of a layer that are on screen, stretched smoothly and landing on whole device
 * pixels. With `around`, the rest of the room (`w` by `h`) is filled with it, flush against them.
 */
function copy(
  ctx: Ctx,
  canvas: HTMLCanvasElement,
  scale: number,
  boxes: readonly Box[],
  w: number,
  h: number,
  around?: string,
) {
  const { k, x: camX, y: camY } = frame;
  const smooth = ctx.imageSmoothingEnabled;
  const m = ctx.getTransform();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  const left = Math.max(0, Math.round(-camX * k));
  const top = Math.max(0, Math.round(-camY * k));
  const right = Math.min(ctx.canvas.width, Math.round((w - camX) * k));
  const bottom = Math.min(ctx.canvas.height, Math.round((h - camY) * k));
  if (around) {
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
  }
  const f = scale / k;
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i]!;
    const x0 = Math.max(left, Math.round((box.x - camX) * k));
    const y0 = Math.max(top, Math.round((box.y - camY) * k));
    const bw = Math.min(right, Math.round((box.x + box.w - camX) * k)) - x0;
    const bh = Math.min(bottom, Math.round((box.y + box.h - camY) * k)) - y0;
    if (bw <= 0 || bh <= 0) continue;
    ctx.drawImage(canvas, (x0 + camX * k) * f, (y0 + camY * k) * f, bw * f, bh * f, x0, y0, bw, bh);
    if (around) ctx.rect(x0, y0, bw, bh);
  }
  if (around) {
    ctx.fillStyle = around;
    ctx.fill("evenodd");
  }
  ctx.imageSmoothingEnabled = smooth;
  ctx.setTransform(m);
}

const mote = { x: 0, y: 0 };
const MOTES_PER_PANE = 5;
const MAX_MOTES = 36;
const frac = (v: number) => v - Math.floor(v);
const spread = (i: number, j: number) => frac(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);

/** The sun on the floor under the windows and the dust in its beams. Right after the room layer, under everyone. */
export function drawSunlit(ctx: Ctx, room: LobbyRoomDef, now: number, still: boolean, seen: ViewBox): void {
  const { sun, sunLevel, outdoor, panes, floor } = frame;
  if (outdoor || panes.length === 0 || sunLevel <= FAINT) return;
  const reach = Math.min(room.size.height, floor + sun.y * (floor - 8) + 24);
  if (seen.y0 < reach) {
    const canvas = layerOf("sun", `${room.id}:${sunKey}`, room.size.width, reach, SUN_SCALE, (c) =>
      paintSunlight(c, panes, lightPlan(room).casters, floor, sun, GLOSSY_FLOORS.has(room.id)),
    );
    if (canvas) {
      // A cloud over the building dims the patch slowly and lets it come back.
      const cloud = shadeAt(room, room.size.width / 2, 0, still ? 0 : now) * shadowStrength(currentWeather(), now);
      ctx.globalAlpha = Math.min(1, sunLevel) * (1 - 0.7 * cloud);
      copy(ctx, canvas, SUN_SCALE, sunBoxes, room.size.width, reach);
      ctx.globalAlpha = 1;
    }
  }
  const dot = still || frame.lite || sun.strength < 0.2 ? null : softDot();
  if (!dot) return;
  // Dust: each grain falls slowly down its pane's beam, drifting a little.
  ctx.fillStyle = "#fff6dc";
  const n = Math.min(MAX_MOTES, panes.length * MOTES_PER_PANE);
  for (let i = 0; i < n; i++) {
    const pane = panes[i % panes.length]!;
    const t = frac(spread(i, 21) + now / (30_000 + spread(i, 22) * 16_000));
    const u = pane.x0 + frac(spread(i, 23) + Math.sin(now / 5_200 + i) * 0.05 + 1) * (pane.x1 - pane.x0);
    const up = pane.lo + spread(i, 24) * (pane.hi - pane.lo);
    beamPoint(floor, sun, u, up, t * up, mote);
    if (mote.x < seen.x0 || mote.x > seen.x1 || mote.y < seen.y0 || mote.y > seen.y1) continue;
    const r = 0.5 + spread(i, 25) * 0.55;
    ctx.globalAlpha = sunLevel * Math.sin(t * Math.PI) * (0.4 + 0.3 * Math.sin(now / 1_100 + i * 2.3));
    ctx.beginPath();
    ctx.arc(mote.x + Math.sin(now / 2_700 + i * 1.7) * 3, mote.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The dark of a room `level` of the way to lights off. False when there is no layer to draw (the caller tints flat). */
export function drawNight(ctx: Ctx, room: LobbyRoomDef, level: number, dark: number): boolean {
  if (frame.ctx !== ctx) return false;
  const { panes, floor, lamps, sun } = frame;
  // The blinds move in eighths here: a few cheap repaints while they roll.
  const day = Math.round(frame.sunLevel * 8) / 8;
  // Daylight through the windows keeps a room from going as dark as at night.
  const tint = dark - 0.16 * day;
  const key = `${room.id}:${dark}:${day}:${day > 0 ? sunKey : ""}`;
  if (nightBoxes.key !== key) nightBoxes = { key, boxes: litBoxes(lamps, day > 0 ? frame.patches : []) };
  const canvas = layerOf("night", key, room.size.width, room.size.height, NIGHT_SCALE, (c) =>
    paintNight(c, room.size, tint, lamps, day > 0 ? { panes, floor, sun, level: day } : null),
  );
  if (!canvas) return false;
  ctx.globalAlpha = level;
  copy(ctx, canvas, NIGHT_SCALE, nightBoxes.boxes, room.size.width, room.size.height, `rgba(${NIGHT},${tint})`);
  ctx.globalAlpha = 1;
  return true;
}
