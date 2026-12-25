import { aquariumStock, stockNames, tankCloudiness, type AquariumStock, type RoomObject } from "@plaza/contracts";
import { feedsOf, onYourFeed, resetFeeds, tankKey, type Feed } from "./aquarium-feeds";
import { celBox, celShadow } from "./cel";
import { spriteScale } from "./figure-kit";
import { sharpPart, sharpScale } from "./sharp-scale";
import {
  advanceSchool,
  bedAt,
  createSchool,
  drawFood,
  drawSchool,
  stepAlpha,
  type Obstacle,
  type School,
  type SchoolInput,
  type TankBox,
} from "./fish";
import { localDay, over, playFrame, readPlay, say, writePlay } from "./world-play";
import type { registerObjectHandler } from "./world-objects";
import { onCanvasReset } from "./canvas-reset";

/**
 * The aquariums (v2.35): the glass tank, its stand and everything inside it, drawn every frame in
 * the smooth style, and the fish from fish.ts swimming in it.
 *
 * A tank is an `aquarium` server object: E or a tap sends `use`, the server checks the cooldown
 * and the hour's cap and tells the room, and every browser drops the same flakes (lobby-state.ts
 * hands each feed to `aquariumUsed`). The feed times also come in the snapshot (`setTanks`), so
 * someone walking in sees the same calm or cloudy tank. The cafe's older fish tank is a local prop
 * (world-props.ts) drawn by the same code; its feeds stay in this browser (`feedLocalTank`).
 *
 * The still parts (stand, back wall, gravel, rocks, wood, castle, the glass and its sheen) are
 * painted once per tank and zoom into two offscreen canvases; the water, caustic light, plants,
 * bubbles, fish and flakes are drawn live over them. With reduced motion nothing moves: the fish
 * rest where they are, the plants stand still, and a feed shows its flakes on the water.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

// ---------------------------------------------------------------------------------------------
// Your feeds: a label with the day's count and who lives in the tank

/** Fed today on this account (this browser), for "Fed the fish (3 today)". */
function countToday(now: number): number {
  const day = localDay(now);
  const kept = readPlay<{ day: string; n: number }>("fishfed", { day, n: 0 });
  const n = (kept.day === day ? kept.n : 0) + 1;
  writePlay("fishfed", { day, n });
  return n;
}

onYourFeed((object, now) => {
  const above = over(object);
  say(`Fed the fish (${countToday(now)} today)`, above, 2_800, now);
  say(stockNames(aquariumStock(object)), { x: above.x, y: above.y - 30 }, 4_200, now);
});

/** For tests. */
export function resetAquariums() {
  resetFeeds();
  tanks.clear();
}

// ---------------------------------------------------------------------------------------------
// Geometry

type Decor = {
  rocks: readonly { x: number; r: number; tone: string }[];
  castle: { x: number; w: number; h: number } | null;
  wood: { x0: number; x1: number } | null;
  kelp: readonly number[];
  grass: readonly number[];
  anubias: number | null;
  /** Air stones: x across; bubbles also rise from the castle's tower. */
  stones: readonly number[];
};

/** Where things stand in each stock's tank, as shares of the water's width. */
const DECOR: Record<AquariumStock, Decor> = {
  feature: {
    rocks: [
      { x: 0.16, r: 0.075, tone: "#8d8a84" },
      { x: 0.24, r: 0.05, tone: "#a29d94" },
      { x: 0.52, r: 0.04, tone: "#7d7a74" },
    ],
    castle: { x: 0.78, w: 0.15, h: 0.42 },
    wood: { x0: 0.3, x1: 0.62 },
    kelp: [0.06, 0.1, 0.92],
    grass: [0.04, 0.12, 0.2, 0.36, 0.44, 0.6, 0.68, 0.9, 0.96],
    anubias: 0.42,
    stones: [],
  },
  desk: {
    rocks: [{ x: 0.3, r: 0.11, tone: "#8d8a84" }],
    castle: null,
    wood: null,
    kelp: [0.1, 0.88],
    grass: [0.08, 0.2, 0.46, 0.56, 0.84, 0.94],
    anubias: 0.32,
    stones: [0.66],
  },
  cafe: {
    rocks: [
      { x: 0.22, r: 0.08, tone: "#8d8a84" },
      { x: 0.3, r: 0.05, tone: "#a29d94" },
    ],
    castle: { x: 0.72, w: 0.17, h: 0.45 },
    wood: null,
    kelp: [0.08, 0.92],
    grass: [0.06, 0.16, 0.42, 0.52, 0.86],
    anubias: 0.48,
    stones: [],
  },
};

type Geometry = {
  stock: AquariumStock;
  decor: Decor;
  /** The hood on top, the glass, and the stand below, in room units. */
  hoodH: number;
  glassY: number;
  glassH: number;
  standY: number;
  /** A cabinet under the glass, or a thin plinth on a desk. */
  cabinet: boolean;
  frame: number;
  /** The water: its top left corner (room units) and the box the fish live in. */
  wx: number;
  wy: number;
  box: TankBox;
  bubbleSources: readonly { x: number; y: number }[];
};

function geometry(object: RoomObject): Geometry {
  const stock = aquariumStock(object);
  const decor = DECOR[stock];
  const { x, y, w, h } = object;
  // A tall footprint stands on its own cabinet; a squat one sits on a desk on a thin plinth.
  const cabinet = h >= w * 0.9;
  const hoodH = clamp(h * 0.07, 3, 8);
  const glassH = cabinet ? h * 0.58 : h * 0.86;
  const glassY = y + hoodH;
  const standY = glassY + glassH;
  const frame = clamp(w * 0.016, 1.2, 2.2);
  const wx = x + frame;
  // A little air between the water line and the hood.
  const wy = glassY + Math.max(2, glassH * 0.06);
  const ww = w - frame * 2;
  const wh = standY - frame - wy;
  const bedY = wh * 0.8;
  const scale = clamp(ww / 120, 0.6, 1.1);
  const obstacles: Obstacle[] = [];
  const box: TankBox = { w: ww, h: wh, bedY, slope: wh * 0.07, obstacles, scale };
  for (const rock of decor.rocks) {
    const rx = rock.x * ww;
    const r = rock.r * ww;
    obstacles.push({ x: rx, y: bedAt(box, rx) - r * 0.35, r: r * 0.9 });
  }
  const bubbleSources: { x: number; y: number }[] = [];
  if (decor.castle) {
    const cx = decor.castle.x * ww;
    const top = bedAt(box, cx) - decor.castle.h * wh;
    obstacles.push({ x: cx, y: top + decor.castle.h * wh * 0.55, r: decor.castle.w * ww * 0.7 });
    bubbleSources.push({ x: cx + decor.castle.w * ww * 0.18, y: top + 1 });
  }
  if (decor.wood) {
    const x0 = decor.wood.x0 * ww;
    const x1 = decor.wood.x1 * ww;
    obstacles.push({ x: (x0 + x1) / 2, y: bedAt(box, (x0 + x1) / 2) - wh * 0.08, r: (x1 - x0) * 0.32 });
  }
  for (const stone of decor.stones) bubbleSources.push({ x: stone * ww, y: bedAt(box, stone * ww) - 1.5 });
  return { stock, decor, hoodH, glassY, glassH, standY, cabinet, frame, wx, wy, box, bubbleSources };
}

// ---------------------------------------------------------------------------------------------
// Still art (painted into the caches)

/** A soft blob of a rock sitting in the gravel. */
function rock(ctx: Ctx, x: number, base: number, r: number, tone: string) {
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(x - r, base);
  ctx.bezierCurveTo(x - r * 1.05, base - r * 0.7, x - r * 0.4, base - r * 1.1, x + r * 0.1, base - r);
  ctx.bezierCurveTo(x + r * 0.7, base - r * 0.95, x + r * 1.1, base - r * 0.5, x + r, base);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.25, base - r * 0.72, r * 0.38, r * 0.18, -0.35, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(10,20,30,0.22)";
  ctx.beginPath();
  ctx.moveTo(x + r * 0.15, base);
  ctx.quadraticCurveTo(x + r * 0.85, base - r * 0.35, x + r, base);
  ctx.closePath();
  ctx.fill();
}

function castle(ctx: Ctx, g: Geometry) {
  const c = g.decor.castle;
  if (!c) return;
  const { box } = g;
  const cx = c.x * box.w;
  const w = c.w * box.w;
  const h = c.h * box.h;
  const base = bedAt(box, cx) + 1;
  const top = base - h;
  const stone = "#b9b1a3";
  // The main tower, a lower wing, crenels, a door arch and windows.
  ctx.fillStyle = "#9f978a";
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.95, base - h * 0.55, w * 0.8, h * 0.55, 1);
  ctx.fill();
  ctx.fillStyle = stone;
  ctx.beginPath();
  ctx.roundRect(cx - w * 0.35, top, w * 0.7, h, 1.2);
  ctx.fill();
  const notch = (w * 0.7) / 5;
  for (let k = 0; k < 5; k += 2) {
    ctx.beginPath();
    ctx.roundRect(cx - w * 0.35 + k * notch, top - notch * 0.9, notch, notch, 0.5);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fillRect(cx - w * 0.3, top + 1, w * 0.12, h - 2);
  ctx.fillStyle = "#2a2622";
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.14, base);
  ctx.lineTo(cx - w * 0.14, base - h * 0.22);
  ctx.arc(cx, base - h * 0.22, w * 0.14, Math.PI, 0);
  ctx.lineTo(cx + w * 0.14, base);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, top + h * 0.3, w * 0.07, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - w * 0.6, base - h * 0.35, w * 0.06, 0, TAU);
  ctx.fill();
}

function driftwood(ctx: Ctx, g: Geometry) {
  const wood = g.decor.wood;
  if (!wood) return;
  const { box } = g;
  const x0 = wood.x0 * box.w;
  const x1 = wood.x1 * box.w;
  const b0 = bedAt(box, x0);
  const b1 = bedAt(box, x1);
  const lift = box.h * 0.32;
  ctx.fillStyle = "#6b4a2e";
  ctx.beginPath();
  ctx.moveTo(x0, b0 + 1);
  ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, b0 - lift * 0.2, x0 + (x1 - x0) * 0.55, b1 - lift * 0.9, x1, b1 - lift);
  ctx.lineTo(x1 + 1.2, b1 - lift + 1.5);
  ctx.bezierCurveTo(x0 + (x1 - x0) * 0.6, b1 - lift * 0.55, x0 + (x1 - x0) * 0.4, b0 + 0.5, x0 + 4, b0 + 1.5);
  ctx.closePath();
  ctx.fill();
  // A side branch and the grain.
  ctx.strokeStyle = "#6b4a2e";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x0 + (x1 - x0) * 0.45, b0 - lift * 0.35);
  ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.35, b0 - lift * 0.75, x0 + (x1 - x0) * 0.22, b0 - lift * 0.82);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,220,180,0.25)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(x0 + 3, b0 - 0.5);
  ctx.bezierCurveTo(
    x0 + (x1 - x0) * 0.35,
    b0 - lift * 0.25,
    x0 + (x1 - x0) * 0.6,
    b1 - lift * 0.8,
    x1 - 1,
    b1 - lift + 0.3,
  );
  ctx.stroke();
}

/** Inside the glass: the back wall's water, faint plants far back, the gravel and the decor. */
function paintWater(ctx: Ctx, g: Geometry) {
  const { box } = g;
  // Water in hard bands, bright at the surface and deeper below (no blend).
  ctx.fillStyle = "#5cc0dc";
  ctx.fillRect(0, 0, box.w, box.h);
  ctx.fillStyle = "#86d8e8";
  ctx.fillRect(0, 0, box.w, box.h * 0.22);
  ctx.fillStyle = "#3a9cc0";
  ctx.fillRect(0, box.h * 0.55, box.w, box.h * 0.45);
  // Far plants: soft silhouettes on the back wall.
  ctx.fillStyle = "rgba(20,80,70,0.35)";
  for (let k = 0; k < 7; k++) {
    const x = (k + 0.5) * (box.w / 7);
    const base = bedAt(box, x);
    const tall = box.h * (0.25 + ((k * 37) % 10) / 30);
    ctx.beginPath();
    ctx.moveTo(x - 3, base);
    ctx.quadraticCurveTo(x - 4, base - tall * 0.6, x + ((k % 2) * 2 - 1) * 2, base - tall);
    ctx.quadraticCurveTo(x + 3, base - tall * 0.5, x + 3, base);
    ctx.fill();
  }
  // The gravel bank: sand, then speckles of stone, darker at the front lip.
  ctx.beginPath();
  ctx.moveTo(0, box.h);
  for (let k = 0; k <= 16; k++) ctx.lineTo((k / 16) * box.w, bedAt(box, (k / 16) * box.w));
  ctx.lineTo(box.w, box.h);
  ctx.closePath();
  // Flat sand with a few chunky pebbles and its shade step along the front lip.
  ctx.fillStyle = "#e2cfa2";
  ctx.fill();
  ctx.save();
  ctx.clip();
  const tones = ["#c2a77a", "#f3ead2"];
  for (let k = 0; k < 14; k++) {
    const x = ((k * 7919) % 1000) / 1000;
    const y = ((k * 104729) % 1000) / 1000;
    ctx.fillStyle = tones[k % tones.length]!;
    ctx.beginPath();
    ctx.arc(x * box.w, box.bedY - box.slope + y * (box.h - box.bedY + box.slope), 0.9 + (k % 3) * 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#c4a874";
  ctx.fillRect(0, box.h - 3, box.w, 3);
  ctx.restore();
  driftwood(ctx, g);
  for (const r of g.decor.rocks) rock(ctx, r.x * box.w, bedAt(box, r.x * box.w) + 1, r.r * box.w, r.tone);
  castle(ctx, g);
  for (const stone of g.decor.stones) {
    const x = stone * box.w;
    ctx.fillStyle = "#5d6670";
    ctx.beginPath();
    ctx.ellipse(x, bedAt(box, x) - 0.6, 2.6, 1.1, 0, 0, TAU);
    ctx.fill();
  }
}

/** The stand under the glass: a wooden cabinet with two doors, or a slim plinth on a desk. */
function paintStand(ctx: Ctx, object: RoomObject, g: Geometry) {
  const { x, w } = object;
  const bottom = object.y + object.h;
  celShadow(ctx, x + w / 2, bottom, w * 0.52, Math.max(2, w * 0.045), 0.2);
  if (!g.cabinet) {
    ctx.fillStyle = "#23262d";
    ctx.beginPath();
    ctx.roundRect(x - 1, g.standY - 1, w + 2, bottom - g.standY + 1, 1.5);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(x, g.standY, w, 0.8);
    return;
  }
  celBox(ctx, x - 2, g.standY, w + 4, bottom - g.standY - 2, 3, "#7a5233");
  ctx.fillStyle = "#3a2516";
  ctx.beginPath();
  ctx.roundRect(x + 1, bottom - 4, w - 2, 4, 1);
  ctx.fill();
  ctx.fillStyle = "#8d6440";
  ctx.beginPath();
  ctx.roundRect(x - 3, g.standY - 1, w + 6, 3, 1.5);
  ctx.fill();
  // Two doors with a soft bevel and round knobs.
  const top = g.standY + 4;
  const doorH = bottom - 6 - top;
  const doorW = (w - 6) / 2;
  for (let k = 0; k < 2; k++) {
    const dx = x + 2 + k * (doorW + 2);
    // A flat recessed panel, no bevel lines.
    ctx.fillStyle = "rgba(44,30,82,0.16)";
    ctx.beginPath();
    ctx.roundRect(dx + 2, top + 2, doorW - 4, doorH - 4, 1.5);
    ctx.fill();
    ctx.fillStyle = "#d8c3a0";
    ctx.beginPath();
    ctx.arc(k === 0 ? dx + doorW - 3 : dx + 3, top + doorH / 2, 1, 0, TAU);
    ctx.fill();
  }
}

/** The back layer: stand, and the water with everything still inside it. */
function paintBack(ctx: Ctx, object: RoomObject, g: Geometry) {
  paintStand(ctx, object, g);
  ctx.fillStyle = "#1b2a33";
  ctx.beginPath();
  ctx.roundRect(object.x, g.glassY, object.w, g.glassH, 2);
  ctx.fill();
  ctx.save();
  ctx.translate(g.wx, g.glassY + g.frame);
  // Air under the hood, then the water.
  ctx.fillStyle = "#d6eef4";
  ctx.fillRect(0, 0, g.box.w, g.wy - g.glassY);
  ctx.restore();
  ctx.save();
  ctx.translate(g.wx, g.wy);
  paintWater(ctx, g);
  ctx.restore();
}

/** The front layer: the hood with its LED glow, the light it throws, the glass's sheen and frame. */
function paintFront(ctx: Ctx, object: RoomObject, g: Geometry) {
  const { x, w } = object;
  const waterH = g.box.h;
  // The light cone from the LEDs.
  ctx.fillStyle = "rgba(240,252,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(g.wx + 2, g.wy);
  ctx.lineTo(g.wx + g.box.w - 2, g.wy);
  ctx.lineTo(g.wx + g.box.w, g.wy + waterH);
  ctx.lineTo(g.wx, g.wy + waterH);
  ctx.closePath();
  ctx.fill();
  // Sheen: two soft diagonal bands across the glass, and a bright edge on the left.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, g.glassY, w, g.glassH);
  ctx.clip();
  // One hard-edged glint band across the glass.
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(x + w * 0.18, g.glassY);
  ctx.lineTo(x + w * 0.3, g.glassY);
  ctx.lineTo(x + w * 0.12, g.glassY + g.glassH);
  ctx.lineTo(x, g.glassY + g.glassH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // The frame: dark silicone edges and a rim catching the light.
  ctx.strokeStyle = "#20262c";
  ctx.lineWidth = g.frame;
  ctx.beginPath();
  ctx.roundRect(x + g.frame / 2, g.glassY + g.frame / 2, w - g.frame, g.glassH - g.frame, 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillRect(x + 2, g.standY - g.frame - 0.6, w - 4, 0.6);
  // The hood: a rounded dark lid with a strip of LEDs glowing underneath.
  const hoodY = object.y;
  ctx.fillStyle = "#2a2f36";
  ctx.beginPath();
  ctx.roundRect(x - 1, hoodY, w + 2, g.hoodH + 1, [2.5, 2.5, 1, 1]);
  ctx.fill();
  ctx.fillStyle = "#3b414a";
  ctx.beginPath();
  ctx.roundRect(x - 1, hoodY, w * 0.8, g.hoodH * 0.7, [2.5, 1, 1, 1]);
  ctx.fill();
  // The LED strip: one flat bright bar.
  ctx.fillStyle = "rgba(220,248,255,0.95)";
  ctx.fillRect(x + 3, hoodY + g.hoodH - 0.8, w - 6, 1.6);
}

// ---------------------------------------------------------------------------------------------
// Caches

type Layer = { canvas: OffscreenCanvas; scale: number } | null;
type Tank = {
  object: RoomObject;
  geom: Geometry;
  school: School;
  back: Layer;
  front: Layer;
  /** The whole tank as it was at `at`, for someone looking from across the room (`drawAquarium`). */
  far: Layer;
  farAt: number;
  input: SchoolInput & { feeds: Feed[] };
};

const tanks = new Map<string, Tank>();
// A GPU reset wipes the painted tank layers (canvas-reset.ts); the fish keep swimming where they were.
onCanvasReset(() => {
  for (const tank of tanks.values()) tank.back = tank.front = tank.far = null;
});
/** Room units of padding round a layer (the floor shadow pokes out). */
const PAD = 6;

function tankFor(room: string, object: RoomObject): Tank {
  const key = tankKey(room, object.id);
  let tank = tanks.get(key);
  if (!tank || tank.object !== object) {
    const geom = geometry(object);
    tank = {
      object,
      geom,
      school: createSchool(key, geom.stock, geom.box),
      back: null,
      front: null,
      far: null,
      farAt: 0,
      input: { feeds: feedsOf(room, object.id), curiousX: 0, curious: 0 },
    };
    tanks.set(key, tank);
  }
  tank.input.feeds = feedsOf(room, object.id);
  return tank;
}

/** Paints `paint` into an offscreen canvas at `scale` device pixels per unit, or null where there is none. */
function layer(object: RoomObject, scale: number, paint: (ctx: Ctx) => void): Layer {
  if (typeof OffscreenCanvas !== "function" || scale <= 0) return null;
  const canvas = new OffscreenCanvas(Math.ceil((object.w + PAD * 2) * scale), Math.ceil((object.h + PAD * 2) * scale));
  const ctx = canvas.getContext("2d") as unknown as Ctx | null;
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.translate(PAD - object.x, PAD - object.y);
  paint(ctx);
  return { canvas, scale };
}

/** Draws a cached layer (repainting it at a new zoom), or paints it live. */
function blit(ctx: Ctx, tank: Tank, which: "back" | "front", paint: (ctx: Ctx) => void) {
  const shown = spriteScale(Math.abs(ctx.getTransform?.().a ?? 1));
  const { object } = tank;
  const box = { x: object.x - PAD, y: object.y - PAD, w: object.w + PAD * 2, h: object.h + PAD * 2 };
  const scale = Math.min(shown, sharpScale(shown, box.w, box.h, 1_600_000));
  // Up close only the part on screen is that sharp (sharp-scale.ts).
  if (scale < shown && sharpPart(ctx, `tank:${object.id}:${which}`, box, paint)) return;
  let cached = tank[which];
  if (!cached || cached.scale !== scale) {
    cached = layer(tank.object, scale, paint);
    tank[which] = cached;
  }
  if (!cached) return paint(ctx);
  ctx.drawImage(cached.canvas, box.x, box.y, box.w, box.h);
}

// ---------------------------------------------------------------------------------------------
// Live parts

/** Caustic light: wavy bright threads drifting over the back wall, and patches on the gravel. */
function caustics(ctx: Ctx, box: TankBox, t: number) {
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255,255,255,0.075)";
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 6; k++) {
    const y0 = box.h * (0.08 + k * 0.12);
    ctx.beginPath();
    for (let s = 0; s <= 10; s++) {
      const x = (s / 10) * box.w;
      const y = y0 + 2.2 * Math.sin(x * 0.07 + t * 0.8 + k * 1.7) + 1.3 * Math.sin(x * 0.15 - t * 1.15 + k);
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let k = 0; k < 7; k++) {
    const drift = t * (k % 2 === 0 ? 3 : -2.4);
    const x = (((((k + 0.5) / 7) * box.w + drift) % box.w) + box.w) % box.w;
    const y = bedAt(box, x) + 1.5 + (k % 3);
    ctx.fillStyle = `rgba(255,250,220,${(0.06 + 0.05 * Math.sin(t * 1.7 + k * 2)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + (k % 3), 1.1, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
}

/** A ribbon of kelp from the gravel, swaying in the current, the tip moving most. */
function kelp(ctx: Ctx, box: TankBox, bx: number, tall: number, t: number, seed: number) {
  const base = bedAt(box, bx) + 1;
  const segs = 7;
  ctx.fillStyle = seed % 2 === 0 ? "#2f7d46" : "#3b8f4f";
  ctx.beginPath();
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k <= segs; k++) {
      const j = pass === 0 ? k : segs - k;
      const u = j / segs;
      const sway = 4 * u ** 1.4 * Math.sin(t * 0.9 - j * 0.45 + seed) + 1.5 * u * Math.sin(t * 0.4 + seed);
      const half = (1 - u * 0.65) * 1.3 * (pass === 0 ? -1 : 1);
      const x = bx + sway + half;
      const y = base - tall * u;
      if (pass === 0 && k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.fill();
}

/** A tuft of grass blades at the front of the gravel. */
function grass(ctx: Ctx, box: TankBox, bx: number, t: number, seed: number) {
  const base = bedAt(box, bx) + 2;
  ctx.lineCap = "round";
  ctx.lineWidth = 0.9;
  for (let shade = 0; shade < 2; shade++) {
    ctx.strokeStyle = shade === 0 ? "#4fae55" : "#3c8f45";
    ctx.beginPath();
    for (let k = shade; k < 5; k += 2) {
      const h = 5 + ((seed * 3 + k * 7) % 5);
      const lean = (k - 2) * 1.1 + 1.6 * Math.sin(t * 1.3 + seed + k * 0.7);
      ctx.moveTo(bx + (k - 2) * 0.8, base);
      ctx.quadraticCurveTo(bx + (k - 2) * 0.8 + lean * 0.3, base - h * 0.6, bx + (k - 2) * 0.8 + lean, base - h);
    }
    ctx.stroke();
  }
}

/** Anubias: broad dark leaves on short stems, rocking gently. */
function anubias(ctx: Ctx, box: TankBox, bx: number, t: number) {
  const base = bedAt(box, bx);
  for (let k = 0; k < 4; k++) {
    const angle = -1.9 + k * 0.55 + 0.08 * Math.sin(t * 0.8 + k);
    const stem = 4 + (k % 2) * 2;
    const lx = bx + Math.cos(angle) * stem;
    const ly = base + Math.sin(angle) * stem;
    ctx.strokeStyle = "#2c5d34";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(bx, base);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.fillStyle = k % 2 === 0 ? "#2e6b3a" : "#357a43";
    ctx.beginPath();
    ctx.ellipse(lx + Math.cos(angle) * 2.4, ly + Math.sin(angle) * 2.4, 3.2, 1.6, angle, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(170,230,170,0.35)";
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.cos(angle) * 5, ly + Math.sin(angle) * 5);
    ctx.stroke();
  }
}

/** Bubbles rising from the castle or an air stone, wobbling as they go and popping at the surface. */
function bubbles(ctx: Ctx, sources: Geometry["bubbleSources"], t: number, still: boolean) {
  for (let s = 0; s < sources.length; s++) {
    const src = sources[s]!;
    for (let k = 0; k < 6; k++) {
      const period = 3 + ((k * 0.37 + s * 0.5) % 1.2);
      const f = still ? (k + 0.5) / 6 : ((((t + (k * period) / 6) % period) + period) % period) / period;
      const y = src.y - f * (src.y - 0.6);
      const x = src.x + Math.sin(f * TAU * 2.2 + k) * 1.3 * f + (k % 2) * 0.6;
      if (f > 0.95 && !still) {
        // Pop: a ring that widens and fades.
        const p = (f - 0.95) / 0.05;
        ctx.strokeStyle = `rgba(235,250,255,${(0.6 * (1 - p)).toFixed(3)})`;
        ctx.lineWidth = 0.35;
        ctx.beginPath();
        ctx.ellipse(x, 0.9, 0.8 + p * 1.6, 0.35 + p * 0.5, 0, 0, TAU);
        ctx.stroke();
        continue;
      }
      const r = 0.45 + f * 0.75;
      ctx.strokeStyle = "rgba(235,250,255,0.75)";
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, TAU);
      ctx.fill();
    }
  }
}

/** The water line: a bright meniscus with a moving shimmer. */
function surface(ctx: Ctx, box: TankBox, t: number) {
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(0, 0, box.w, 1.6);
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let s = 0; s <= 24; s++) {
    const x = (s / 24) * box.w;
    const y = 0.5 + 0.35 * Math.sin(x * 0.25 + t * 2) + 0.2 * Math.sin(x * 0.6 - t * 3.1);
    if (s === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/** Who stands at the glass: their place across the water and how close they are (0..1). */
function curiosity(tank: Tank) {
  const frame = playFrame();
  const { object, geom, input } = tank;
  input.curious = 0;
  if (!frame) return;
  let best = Infinity;
  let bx = 0;
  for (const p of frame.people) {
    if (p.y < object.y + object.h - 10) continue;
    const d = Math.hypot(p.x - object.stand.x, p.y - object.stand.y);
    if (d < best) {
      best = d;
      bx = p.x;
    }
  }
  const reach = 110;
  if (best < reach) {
    input.curious = clamp(1 - best / reach, 0, 1);
    input.curiousX = clamp(bx - geom.wx, 0, geom.box.w);
  }
}

/** From further than this from the glass the fish are a few pixels long... */
const FAR = 190;
/** ...and the tank is repainted this often. Its three hundred strokes are half of an empty lobby's frame. */
const FAR_MS = 60;
/** Closer than this the whole tank is too big a picture, and little of it is on screen: drawn live. */
const FAR_SCALE = 6;

/** Draws a whole aquarium at `now`: from its last picture when you are far off and it is fresh, else live. */
export function drawAquarium(ctx: Ctx, object: RoomObject, now: number, room = playFrame()?.room.id ?? "") {
  const tank = tankFor(room, object);
  const frame = playFrame();
  const self = frame && !frame.reducedMotion ? frame.self : null;
  const scale = self ? spriteScale(Math.abs(ctx.getTransform?.().a ?? 1)) : 0;
  if (!self || Math.hypot(self.x - object.stand.x, self.y - object.stand.y) < FAR || scale <= 0 || scale > FAR_SCALE) {
    tank.far = null;
    return paintAquarium(ctx, tank, object, now);
  }
  let far = tank.far;
  if (!far || far.scale !== scale || now - tank.farAt >= FAR_MS || now < tank.farAt) {
    const c = far?.scale === scale ? (far.canvas.getContext("2d") as unknown as Ctx) : null;
    if (c) {
      c.clearRect(object.x - PAD, object.y - PAD, object.w + PAD * 2, object.h + PAD * 2);
      paintAquarium(c, tank, object, now);
    } else far = layer(object, scale, (fresh) => paintAquarium(fresh, tank, object, now));
    tank.far = far;
    tank.farAt = now;
  }
  if (!far) return paintAquarium(ctx, tank, object, now);
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(far.canvas, object.x - PAD, object.y - PAD, object.w + PAD * 2, object.h + PAD * 2);
  ctx.imageSmoothingEnabled = smooth;
}

/** The tank itself: stand, water, plants, fish, food, bubbles, glass. */
function paintAquarium(ctx: Ctx, tank: Tank, object: RoomObject, now: number) {
  const { geom, school } = tank;
  const still = playFrame()?.reducedMotion ?? false;
  const t = still ? 0 : now / 1000;
  curiosity(tank);
  if (!still) advanceSchool(school, now, tank.input);
  blit(ctx, tank, "back", (c) => paintBack(c, object, geom));
  const { box, decor } = geom;
  ctx.save();
  ctx.translate(geom.wx, geom.wy);
  ctx.beginPath();
  ctx.rect(0, 0, box.w, box.h);
  ctx.clip();
  if (!still) caustics(ctx, box, t);
  for (let k = 0; k < decor.kelp.length; k++)
    kelp(ctx, box, decor.kelp[k]! * box.w, box.h * (0.62 + (k % 2) * 0.12), t, k);
  const alpha = still ? 1 : stepAlpha(now);
  drawSchool(ctx, school, alpha, still, "back");
  if (decor.anubias !== null) anubias(ctx, box, decor.anubias * box.w, t);
  if (still) drawStillFood(ctx, tank, now);
  else drawFood(ctx, school, still);
  drawSchool(ctx, school, alpha, still, "front");
  for (let k = 0; k < decor.grass.length; k++) grass(ctx, box, decor.grass[k]! * box.w, t, k);
  bubbles(ctx, geom.bubbleSources, t, still);
  const cloud = tankCloudiness(
    tank.input.feeds.map((feed) => feed.at),
    now,
  );
  if (cloud > 0) {
    ctx.fillStyle = `rgba(200,214,186,${(cloud * 0.45).toFixed(3)})`;
    ctx.fillRect(0, 0, box.w, box.h);
  }
  surface(ctx, box, t);
  ctx.restore();
  blit(ctx, tank, "front", (c) => paintFront(c, object, geom));
}

/** Reduced motion: a recent feed shows as flakes resting on the water, nothing sinking. */
function drawStillFood(ctx: Ctx, tank: Tank, now: number) {
  const last = tank.input.feeds[tank.input.feeds.length - 1];
  if (!last || now - last.at > 30_000) return;
  ctx.fillStyle = "#e0b05c";
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.ellipse(tank.geom.box.w * (0.35 + k * 0.06), 1.2 + (k % 2) * 0.5, 0.9, 0.45, 0, 0, TAU);
    ctx.fill();
  }
}

/** The cafe's older tank (a local `prop`): drawn as a cafe-stock aquarium in the same footprint. */
const cafeStandIns = new WeakMap<RoomObject, RoomObject>();
export function drawCafeTank(ctx: Ctx, object: RoomObject, now: number) {
  let standIn = cafeStandIns.get(object);
  if (!standIn) cafeStandIns.set(object, (standIn = { ...object, kind: "aquarium", bind: "cafe" }));
  drawAquarium(ctx, standIn, now);
}

/** For tests: the school drawn in a tank (creating it). */
export const schoolOf = (room: string, object: RoomObject): School => tankFor(room, object).school;

/**
 * Plugs the aquarium kind into the object registry: the server feeds, this draws. The registry
 * hands its `register` in, so this module never waits on world-objects.ts loading.
 */
export function registerAquariumHandlers(register: typeof registerObjectHandler) {
  register("aquarium", {
    verb: () => "Feed the fish",
    draw: (ctx, object, now) => drawAquarium(ctx, object, now),
  });
}
