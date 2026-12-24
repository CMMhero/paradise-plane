import type { RackRunGoods, RackRunKind, RackRunMaterial } from "@plaza/contracts";
import type { Truck } from "./drive";

/**
 * Everything on the floor seen from above, in the lobby's flat cel look: a base tone, a light edge from
 * the top left, a shade on the other side, soft flat shadows. Units are floor units (34 to a metre).
 * Goods are painted once into small canvases; the truck is drawn live, because all of it moves.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function canvasOf(width: number, height: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return [canvas, canvas.getContext("2d")!];
}

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
function path(ctx: Ctx, width: number, colour: string, trace: () => void, cap: CanvasLineCap = "butt") {
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.lineCap = cap;
  ctx.lineJoin = "round";
  ctx.beginPath();
  trace();
  ctx.stroke();
}

type Metal = { dark: string; base: string; light: string; glint: string };
const METAL: Record<RackRunMaterial, Metal> = {
  carbon: { dark: "#2b3138", base: "#4c555f", light: "#737e8a", glint: "#a3adb8" },
  stainless: { dark: "#7f8c99", base: "#bcc7d1", light: "#e2e9ef", glint: "#ffffff" },
  lowtemp: { dark: "#2c4a57", base: "#4b7384", light: "#7ba3b3", glint: "#b9d6e0" },
  alloy: { dark: "#553d2b", base: "#8a674a", light: "#b48f6d", glint: "#e0c5a8" },
};

/** A wooden pallet, 44 by 44, its boards across the forks. */
function pallet(ctx: Ctx, half = 22) {
  box(ctx, -half, -half, half * 2, half * 2, 1.5, "#7d5a35");
  const n = 6;
  const pitch = (half * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -half + i * pitch + 0.5;
    box(ctx, x, -half, pitch - 1.6, half * 2, 0.8, i % 2 ? "#cfa26b" : "#c4955d");
    ctx.fillStyle = "rgba(255,240,210,0.35)";
    ctx.fillRect(x, -half, 1, half * 2);
  }
}

function flange(ctx: Ctx, x: number, y: number, m: Metal) {
  disc(ctx, x + 1.6, y + 1.8, 10, "rgba(30,20,10,0.35)");
  disc(ctx, x + 0.7, y + 0.8, 10, m.dark);
  disc(ctx, x, y, 9.7, m.base);
  path(ctx, 1.1, m.light, () => ctx.arc(x, y, 9.1, Math.PI * 0.95, Math.PI * 1.75));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.39;
    disc(ctx, x + Math.cos(a) * 7.4, y + Math.sin(a) * 7.4, 1.05, "#171b20");
  }
  disc(ctx, x, y, 5.5, m.light);
  disc(ctx, x + 0.4, y + 0.4, 4.7, m.base);
  disc(ctx, x, y, 3.5, "#171b20");
  path(ctx, 0.8, m.glint, () => ctx.arc(x, y, 5.1, Math.PI, Math.PI * 1.6));
}

function tube(ctx: Ctx, width: number, m: Metal, trace: () => void) {
  ctx.save();
  ctx.translate(1.3, 1.5);
  path(ctx, width, "rgba(30,20,10,0.32)", trace);
  ctx.restore();
  path(ctx, width, m.dark, trace);
  path(ctx, width - 1.6, m.base, trace);
  ctx.save();
  ctx.translate(-0.9, -0.9);
  path(ctx, width * 0.32, m.light, trace);
  path(ctx, width * 0.1, m.glint, trace);
  ctx.restore();
}

function elbow(ctx: Ctx, x: number, y: number, turn: number, m: Metal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  tube(ctx, 8.4, m, () => ctx.arc(-7, -7, 11.5, 0, Math.PI / 2));
  box(ctx, 0, -8.6, 9, 1.8, 0.5, m.light);
  box(ctx, -8.6, 0, 1.8, 9, 0.5, m.light);
  ctx.restore();
}

function tee(ctx: Ctx, x: number, y: number, up: number, m: Metal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, up);
  tube(ctx, 8, m, () => {
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 8.6);
  });
  tube(ctx, 8.4, m, () => {
    ctx.moveTo(-9, -2);
    ctx.lineTo(9, -2);
  });
  box(ctx, -9.4, -6.4, 1.8, 8.8, 0.5, m.light);
  box(ctx, 7.6, -6.4, 1.8, 8.8, 0.5, m.light);
  ctx.restore();
}

function cap(ctx: Ctx, x: number, y: number, m: Metal) {
  disc(ctx, x + 1.4, y + 1.6, 9.2, "rgba(30,20,10,0.32)");
  disc(ctx, x, y, 9.2, m.dark);
  const dome = ctx.createRadialGradient(x - 3, y - 3.4, 0.5, x, y, 9.2);
  dome.addColorStop(0, m.glint);
  dome.addColorStop(0.35, m.light);
  dome.addColorStop(1, m.base);
  disc(ctx, x, y, 8.6, dome);
}

function valve(ctx: Ctx, x: number, y: number, m: Metal, wheel: string) {
  ctx.save();
  ctx.translate(x, y);
  box(ctx, -10, -5.4, 21, 14, 2, "rgba(30,20,10,0.25)");
  box(ctx, -10.5, -7, 4, 14, 1, m.dark);
  box(ctx, 6.5, -7, 4, 14, 1, m.dark);
  box(ctx, -10.5, -7, 3, 13.2, 1, m.light);
  box(ctx, 6.5, -7, 3, 13.2, 1, m.light);
  box(ctx, -7, -5, 14, 10, 4, m.base);
  box(ctx, -6, -4.4, 12, 3, 1.5, m.light);
  path(ctx, 2.4, "rgba(20,24,30,0.4)", () => ctx.arc(0.8, 1, 6.2, 0, TAU));
  path(ctx, 2.2, wheel, () => ctx.arc(0, 0, 6.2, 0, TAU));
  path(ctx, 1.4, wheel, () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI + 0.4;
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(-Math.cos(a) * 6, -Math.sin(a) * 6);
    }
  });
  disc(ctx, 0, 0, 1.9, "#e9edf1");
  ctx.restore();
}

/** Seven lengths strapped on two bearers, across the forks. */
function bundle(ctx: Ctx, m: Metal) {
  for (const y of [-36, 0, 36]) box(ctx, -17, y - 3, 34, 6, 1, "#b98d57");
  box(ctx, -13.5, -61, 31, 124, 2, "rgba(30,20,10,0.3)");
  const n = 7;
  const w = 30 / n;
  for (let i = 0; i < n; i++) {
    const x = -15 + i * w;
    const out = (i * 5) % 3;
    box(ctx, x, -62 + out, w, 124 - out * 1.6, 0.8, m.dark);
    ctx.fillStyle = m.base;
    ctx.fillRect(x + 0.3, -61.6 + out, w - 0.9, 123 - out * 1.6);
    ctx.fillStyle = m.light;
    ctx.fillRect(x + 0.9, -61.6 + out, 1.2, 123 - out * 1.6);
    ctx.fillStyle = m.glint;
    ctx.fillRect(x + 1.1, -61.6 + out, 0.45, 123 - out * 1.6);
  }
  for (const y of [-42, -4, 38]) {
    box(ctx, -15.6, y, 31.2, 3, 0.6, "#2f6fb5");
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(-15.6, y, 31.2, 0.9);
  }
}

const SPOTS = [
  [-10.6, -10.6],
  [10.6, -10.6],
  [-10.6, 10.6],
  [10.6, 10.6],
] as const;

function paintGoods(ctx: Ctx, kind: RackRunKind, material: RackRunMaterial) {
  const m = METAL[material];
  if (kind === "pipe") return bundle(ctx, m);
  pallet(ctx);
  SPOTS.forEach(([x, y], i) => {
    if (kind === "flange") flange(ctx, x, y, m);
    else if (kind === "elbow") elbow(ctx, x, y, (Math.PI / 2) * [0, 1, 3, 2][i]!, m);
    else if (kind === "tee") tee(ctx, x, y, i < 2 ? 1 : -1, m);
    else if (kind === "cap") cap(ctx, x, y, m);
    else if (i % 3 === 0) valve(ctx, x, y, m, "#c8432f");
    else valve(ctx, x, y, m, "#2f6fb5");
  });
}

const sprites = new Map<string, HTMLCanvasElement>();
const HALF_W = 24;
const HALF_H = 66;

/** Draws goods centred on (0, 0), forks coming in along x. `scale` is device pixels a unit. */
export function drawGoods(ctx: Ctx, goods: Pick<RackRunGoods, "kind" | "material">, scale: number) {
  const id = `${goods.kind}:${goods.material}:${scale.toFixed(2)}`;
  const long = goods.kind === "pipe";
  const h = long ? HALF_H : HALF_W;
  let sprite = sprites.get(id);
  if (!sprite) {
    if (sprites.size > 90) sprites.clear();
    const [canvas, paint] = canvasOf(HALF_W * 2 * scale, h * 2 * scale);
    paint.scale(scale, scale);
    paint.translate(HALF_W, h);
    paintGoods(paint, goods.kind, goods.material);
    sprite = canvas;
    sprites.set(id, sprite);
  }
  ctx.drawImage(sprite, -HALF_W, -h, HALF_W * 2, h * 2);
}

export const HOLD = "#f5c518";

/** The tag stapled to a load: white with its number, or yellow HOLD. */
export function drawTag(ctx: Ctx, text: string, hold: boolean) {
  ctx.font = "700 9px system-ui, sans-serif";
  const w = Math.max(17, ctx.measureText(text).width + 7);
  box(ctx, -w / 2 + 0.8, -5.6 + 1, w, 12, 2, "rgba(10,14,20,0.35)");
  box(ctx, -w / 2, -6, w, 12, 2, hold ? HOLD : "#ffffff");
  ctx.fillStyle = "#1b1f24";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 0.6);
}

const YELLOW = { light: "#ffd75a", base: "#f2b51d", dark: "#c98a10", edge: "#8f600a" };

/** The soft shadow of a rounded box, pushed away from the light by `lift`. Set the truck's transform first. */
export function castShadow(ctx: Ctx, h: number, lift: number, x: number, y: number, w: number, d: number) {
  const dx = Math.cos(-h) * lift * 0.8 - Math.sin(-h) * lift;
  const dy = Math.sin(-h) * lift * 0.8 + Math.cos(-h) * lift;
  box(ctx, x + dx, y + dy, w, d, 6, "rgba(16,24,36,0.24)");
}

export type TruckLook = {
  /** Seconds, for the beacon. */
  t: number;
  still: boolean;
  reversing: boolean;
  braking: boolean;
  /** Where the driver looks, against the heading. */
  gaze: number;
};

/** The parts under a load: the forks and the carriage, reaching out along x. */
export function drawForks(ctx: Ctx) {
  for (const y of [-11.5, 6.5]) {
    ctx.fillStyle = "#23282e";
    ctx.beginPath();
    ctx.moveTo(19, y);
    ctx.lineTo(54, y);
    ctx.quadraticCurveTo(59, y + 0.6, 59, y + 2.5);
    ctx.quadraticCurveTo(59, y + 4.4, 54, y + 5);
    ctx.lineTo(19, y + 5);
    ctx.fill();
    ctx.fillStyle = "#7c8894";
    ctx.fillRect(20, y + 0.7, 34, 1.3);
  }
}

let bodyFill: CanvasGradient | null = null;
let bodyFor: Ctx | null = null;

/** The truck itself, the front axle at (0, 0), facing along x. */
export function drawTruck(ctx: Ctx, truck: Truck, look: TruckLook) {
  if (bodyFor !== ctx || !bodyFill) {
    bodyFill = ctx.createLinearGradient(0, -19, 0, 19);
    bodyFill.addColorStop(0, YELLOW.light);
    bodyFill.addColorStop(0.35, YELLOW.base);
    bodyFill.addColorStop(1, YELLOW.dark);
    bodyFor = ctx;
  }
  // Wheels: the rear ones steer.
  for (const y of [-18, 18]) {
    box(ctx, -8, y - 3.8, 17, 7.6, 2, "#171a1e");
    const tread = ((truck.rolled % 4.25) + 4.25) % 4.25;
    ctx.fillStyle = "#3b4149";
    for (let x = -7.5 + tread; x < 8; x += 4.25) ctx.fillRect(x, y - 3.2, 1.1, 6.4);
  }
  for (const y of [-15.5, 15.5]) {
    ctx.save();
    ctx.translate(-40, y);
    ctx.rotate(-truck.steer);
    box(ctx, -7, -3.6, 14, 7.2, 2, "#171a1e");
    ctx.fillStyle = "#3b4149";
    const tread = ((truck.rolled % 3.5) + 3.5) % 3.5;
    for (let x = -6.5 + tread; x < 6.4; x += 3.5) ctx.fillRect(x, -3, 1, 6);
    ctx.restore();
  }

  // The mast: two channels, the cross heads, chains and the lift cylinder.
  box(ctx, 10, -16, 8, 32, 1.5, "#1d2126");
  for (const y of [-15.5, 9.5]) {
    box(ctx, 10.5, y, 7.5, 6, 1, "#454d56");
    ctx.fillStyle = "#8d98a4";
    ctx.fillRect(11, y + 0.6, 6.4, 1.2);
  }
  const up = truck.mast;
  box(ctx, 12.4, -9.5, 3.4, 19, 1, up > 0.05 ? "#a9b4bf" : "#5c6670");
  disc(ctx, 14, 0, 2.4, "#cfd8e0");
  // The carriage with its load guard.
  box(ctx, 18, -18, 3.4, 36, 1, "#2a3037");
  ctx.fillStyle = "#59636e";
  ctx.fillRect(18.4, -17.4, 1, 34.8);

  // Body: the counterweight rounded at the back, the cowl, the step plates.
  ctx.fillStyle = YELLOW.edge;
  ctx.beginPath();
  ctx.moveTo(11, -17.6);
  ctx.lineTo(-40, -17.6);
  ctx.bezierCurveTo(-52, -17.6, -56, -10, -56, 0);
  ctx.bezierCurveTo(-56, 10, -52, 17.6, -40, 17.6);
  ctx.lineTo(11, 17.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = bodyFill;
  ctx.beginPath();
  ctx.moveTo(10, -16.4);
  ctx.lineTo(-40, -16.4);
  ctx.bezierCurveTo(-51, -16.4, -54.6, -9, -54.6, 0);
  ctx.bezierCurveTo(-54.6, 9, -51, 16.4, -40, 16.4);
  ctx.lineTo(10, 16.4);
  ctx.closePath();
  ctx.fill();
  path(ctx, 1.1, "rgba(255,255,255,0.55)", () => {
    ctx.moveTo(8, -15);
    ctx.lineTo(-40, -15);
    ctx.bezierCurveTo(-47, -15, -51, -11, -52.6, -5);
  });
  // Black and yellow stripes across the counterweight, and the grille.
  box(ctx, -51, -8, 7, 16, 2, "#2a2e33");
  ctx.fillStyle = "#525a63";
  for (let y = -6; y < 7; y += 3.2) ctx.fillRect(-49.6, y, 4.2, 1.2);
  // The cab floor.
  box(ctx, -33, -13, 40, 26, 4, "#2d333a");
  box(ctx, 1, -11, 7, 22, 2, "#444c55");

  drawDriver(ctx, truck, look);

  // Overhead guard: four legs and bars, light enough to see the driver through.
  path(ctx, 2.6, "#1f2429", () => ctx.roundRect(-34, -14.5, 41, 29, 4));
  path(ctx, 1.1, "rgba(120,132,145,0.9)", () => {
    ctx.moveTo(-33, -15);
    ctx.lineTo(6, -15);
  });
  path(ctx, 1.5, "rgba(31,36,41,0.62)", () => {
    for (const y of [-8.4, -2.8, 2.8, 8.4]) {
      ctx.moveTo(-33, y);
      ctx.lineTo(6, y);
    }
  });

  // Lamps: working lights at the front, red (white in reverse) at the back, an amber beacon.
  for (const y of [-14, 14]) disc(ctx, 8.6, y, 2, "#fff7d6");
  for (const y of [-12, 12]) box(ctx, -53, y - 2.2, 2.6, 4.4, 1, look.braking ? "#ff4a3d" : "#a8231b");
  if (look.reversing) for (const y of [-6.8, 6.8]) box(ctx, -55, y - 1.4, 2.2, 2.8, 0.8, "#ffffff");
  const flash = look.still ? 0.5 : Math.max(0, Math.sin(look.t * 7)) ** 3;
  disc(ctx, -37.5, 0, 3.6, "#7a4a08");
  disc(ctx, -37.5, 0, 2.9, `rgb(255,${150 + Math.round(flash * 70)},${30 + Math.round(flash * 70)})`);
  if (flash > 0.05) {
    ctx.globalAlpha = flash * 0.26;
    disc(ctx, -37.5, 0, 11, "#ffb52e");
    ctx.globalAlpha = 1;
  }
}

/** Seen through the guard: orange vest, white helmet, one hand on the wheel. Looks where the truck goes. */
function drawDriver(ctx: Ctx, truck: Truck, look: TruckLook) {
  box(ctx, -29, -8.5, 15, 17, 4, "#15181c");
  // Steering wheel, turning with the wheels.
  path(ctx, 1.7, "#0f1114", () => ctx.arc(-3.5, 0, 5, 0, TAU));
  const spin = truck.steer * 3;
  path(ctx, 1.2, "#4b535c", () => {
    ctx.moveTo(-3.5 - Math.cos(spin) * 4.6, -Math.sin(spin) * 4.6);
    ctx.lineTo(-3.5 + Math.cos(spin) * 4.6, Math.sin(spin) * 4.6);
  });
  // Both hands on the wheel, moving round it a little as it turns.
  const grip = Math.max(-0.7, Math.min(0.7, truck.steer * 0.7));
  for (const side of [-1, 1]) {
    const at = side * 2 + grip;
    const hx = -3.5 + Math.cos(at) * 5;
    const hy = Math.sin(at) * 5;
    path(
      ctx,
      3.6,
      "#d96a1c",
      () => {
        ctx.moveTo(-17, side * 7.6);
        ctx.quadraticCurveTo(-11, side * 8.6, hx - 1, hy);
      },
      "round",
    );
    disc(ctx, hx, hy, 1.9, "#d9a27a");
  }
  box(ctx, -23.5, -10, 10.5, 20, 5, "#f0802a");
  ctx.fillStyle = "#e6f06a";
  ctx.fillRect(-19.6, -9.6, 1.8, 19.2);
  ctx.save();
  ctx.translate(-18, 0);
  ctx.rotate(look.gaze);
  box(ctx, 0, -5, 8.6, 10, 4.5, "#cfd6dc");
  disc(ctx, 0, 0, 6.6, "#dfe5ea");
  disc(ctx, -0.7, -0.9, 5.2, "#ffffff");
  box(ctx, -5, -1, 9.5, 2, 1, "#d3dade");
  ctx.restore();
}
