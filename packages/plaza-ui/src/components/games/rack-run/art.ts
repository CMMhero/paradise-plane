import { RACK_RUN_SHEET_VERSION, RACK_RUN_SPRITES, type RackRunGoods } from "@plaza/contracts";
import { apiUrl, DEFAULT_API_BASE } from "../../../lib/api-client";
import type { Truck } from "./drive";

/**
 * Everything on the floor seen from above. The goods, the racks and the forklift are the card models drawn
 * from straight overhead onto one sheet (`apps/server/scripts/cards-art/topdown`), lit the same from every
 * side, so they may turn; the shadows are drawn here and always fall one way. Units are floor units (34 to a metre).
 */

type Ctx = CanvasRenderingContext2D;
type SpriteId = keyof typeof RACK_RUN_SPRITES;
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

let sheet: HTMLImageElement | null = null;
let loading: Promise<void> | null = null;
function sheetUrl(): string {
  const path = `/public/games/rack-run.webp?v=${RACK_RUN_SHEET_VERSION}`;
  try {
    return apiUrl(path);
  } catch {
    return `${DEFAULT_API_BASE}${path}`;
  }
}
/** Fetches the sheet once. Until it is there, and if it never comes, plain shapes stand in and the game goes on. */
export function loadSheet(): Promise<void> {
  loading ??= new Promise((done) => {
    const image = new Image();
    image.onload = () => {
      sheet = image;
      sized.clear();
      done();
    };
    image.onerror = () => {
      loading = null;
      done();
    };
    image.src = sheetUrl();
  });
  return loading;
}
export const sheetReady = () => sheet !== null;

const sized = new Map<string, HTMLCanvasElement>();
/** A picture at the size it is drawn at: scaled once with care, then only copied. `scale` is device pixels a unit. */
function sprite(id: SpriteId, scale: number): HTMLCanvasElement | null {
  if (!sheet) return null;
  const key = `${id}:${scale.toFixed(2)}`;
  let canvas = sized.get(key);
  if (!canvas) {
    if (sized.size > 120) sized.clear();
    const [x, y, w, h, unitsW, unitsH] = RACK_RUN_SPRITES[id];
    const [made, ctx] = canvasOf(unitsW * scale, unitsH * scale);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sheet, x, y, w, h, 0, 0, made.width, made.height);
    canvas = made;
    sized.set(key, canvas);
  }
  return canvas;
}
/** Draws a picture with its middle on (x, y). False while the sheet is not there. */
export function drawSprite(ctx: Ctx, id: SpriteId, x: number, y: number, scale: number): boolean {
  const canvas = sprite(id, scale);
  if (!canvas) return false;
  const [, , , , w, h] = RACK_RUN_SPRITES[id];
  ctx.drawImage(canvas, x - w / 2, y - h / 2, w, h);
  return true;
}

/** The model of each product, by its name. */
const MODEL: Record<string, string> = {
  "Weld neck flange": "wn",
  "Slip-on flange": "so",
  "Blind flange": "blind",
  "90° LR elbow": "elbow90",
  "45° LR elbow": "elbow45",
  "Equal tee": "tee",
  "Pipe cap": "cap",
  "Gate valve": "gate",
  "Ball valve": "ball",
  "Check valve": "check",
};
const BY_KIND = { flange: "wn", elbow: "elbow90", tee: "tee", cap: "cap", valve: "gate", pipe: "pipe" } as const;
export function goodsSprite({ name, kind, material }: Pick<RackRunGoods, "name" | "kind" | "material">): SpriteId {
  const id = `${MODEL[name] ?? BY_KIND[kind]}-${material}`;
  return id in RACK_RUN_SPRITES ? (id as SpriteId) : kind === "pipe" ? "pipe-carbon" : "wn-carbon";
}

/** Draws goods centred on (0, 0), forks coming in along x. `scale` is device pixels a unit. */
export function drawGoods(ctx: Ctx, goods: Pick<RackRunGoods, "name" | "kind" | "material">, scale: number) {
  if (drawSprite(ctx, goodsSprite(goods), 0, 0, scale)) return;
  if (goods.kind === "pipe") box(ctx, -16, -62, 32, 124, 3, "#59636f");
  else box(ctx, -22, -22, 44, 44, 2, "#c4955d");
}

export const HOLD = "#f5c518";

/** The tag stapled to a load: white with its number, or yellow HOLD. */
export function drawTag(ctx: Ctx, text: string, hold: boolean, size: number) {
  const k = hold ? Math.min(size, 1.45) : size;
  ctx.scale(k, k);
  ctx.font = "700 9px system-ui, sans-serif";
  const w = Math.max(17, ctx.measureText(text).width + 7);
  box(ctx, -w / 2 + 0.8, -5.6 + 1, w, 12, 2, "rgba(10,14,20,0.35)");
  box(ctx, -w / 2, -6, w, 12, 2, hold ? HOLD : "#ffffff");
  ctx.fillStyle = "#1b1f24";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 0.6);
}

/** The soft shadow of a rounded box, pushed away from the light by `lift`. Set the truck's transform first. */
export function castShadow(ctx: Ctx, h: number, lift: number, x: number, y: number, w: number, d: number) {
  const dx = Math.cos(-h) * lift * 0.8 - Math.sin(-h) * lift;
  const dy = Math.sin(-h) * lift * 0.8 + Math.cos(-h) * lift;
  // Two steps make a soft edge without a blur.
  box(ctx, x + dx - 1.2, y + dy - 1.2, w + 2.4, d + 2.4, 7, "rgba(16,24,36,0.12)");
  box(ctx, x + dx + 0.6, y + dy + 0.6, w - 1.2, d - 1.2, 6, "rgba(16,24,36,0.18)");
}

export type TruckLook = {
  /** Seconds, for the beacon. */
  t: number;
  still: boolean;
  reversing: boolean;
  braking: boolean;
  /** Where the driver looks, against the heading. */
  gaze: number;
  /** Device pixels a unit. */
  scale: number;
};

/** Where the model's parts are, from its front axle. */
const REAR = { x: -47.4, y: 14.7 };
const DRIVER = -24;
const BEACON = { x: -42.6, y: 9.4 };

/** The parts under a load: the forks and the carriage, reaching out along x. */
export function drawForks(ctx: Ctx, tilt: number, scale: number) {
  ctx.save();
  // Leaning back, they look a little shorter from above.
  ctx.translate(19, 0);
  ctx.scale(1 - tilt * 0.05, 1);
  ctx.translate(-19, 0);
  if (!drawSprite(ctx, "forks", 0, 0, scale)) {
    box(ctx, 19, -10, 33, 4, 1, "#23282e");
    box(ctx, 19, 6, 33, 4, 1, "#23282e");
  }
  ctx.restore();
}

/** The truck itself, the front axle at (0, 0), facing along x. */
export function drawTruck(ctx: Ctx, truck: Truck, look: TruckLook) {
  const { scale } = look;
  // The rear wheels steer, so they are drawn on their own, under the counterweight.
  for (const y of [-REAR.y, REAR.y]) {
    ctx.save();
    ctx.translate(REAR.x, y);
    ctx.rotate(-truck.steer);
    drawSprite(ctx, "wheel", 0, 0, scale);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    const tread = ((truck.rolled % 3.5) + 3.5) % 3.5;
    for (let x = -6.5 + tread; x < 6.4; x += 3.5) ctx.fillRect(x, -2.6, 0.9, 5.2);
    ctx.restore();
  }
  if (!drawSprite(ctx, "body", 0, 0, scale)) box(ctx, -62, -17, 74, 34, 8, "#f2b51d");
  // The front tyres' tread runs along the strip that shows beside the body.
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  const tread = ((truck.rolled % 4.25) + 4.25) % 4.25;
  for (let x = -8 + tread; x < 8; x += 4.25) {
    ctx.fillRect(x, -18.2, 1, 2.6);
    ctx.fillRect(x, 15.6, 1, 2.6);
  }
  ctx.save();
  ctx.translate(DRIVER, 0);
  // Leaning into the bend a little.
  if (!look.still) ctx.rotate(truck.steer * 0.08);
  drawSprite(ctx, "driver", 0, 0, scale);
  ctx.rotate(look.gaze);
  drawSprite(ctx, "hat", 0.6, 0, scale);
  ctx.restore();
  drawSprite(ctx, "mast", 0, 0, scale);
  // Light enough to see the driver through.
  const shown = ctx.globalAlpha;
  ctx.globalAlpha = shown * 0.72;
  drawSprite(ctx, "guard", 0, 0, scale);
  ctx.globalAlpha = shown;

  // Lamps at the back (red, brighter when braking, white in reverse) and the amber beacon.
  for (const y of [-11, 11]) box(ctx, -60.6, y - 2.2, 2.4, 4.4, 1, look.braking ? "#ff4a3d" : "#b3261c");
  if (look.reversing) for (const y of [-6.4, 6.4]) box(ctx, -61.4, y - 1.4, 2.2, 2.8, 0.8, "#ffffff");
  const flash = look.still ? 0.5 : Math.max(0, Math.sin(look.t * 7)) ** 3;
  disc(ctx, BEACON.x, BEACON.y, 1.9, `rgb(255,${150 + Math.round(flash * 80)},${40 + Math.round(flash * 90)})`);
  if (flash > 0.05) {
    ctx.globalAlpha *= flash * 0.26;
    disc(ctx, BEACON.x, BEACON.y, 11, "#ffb52e");
    ctx.globalAlpha /= flash * 0.26;
  }
}
