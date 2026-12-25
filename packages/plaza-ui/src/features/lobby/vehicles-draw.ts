import { drawParadiseMark } from "./paradise-mark.ts";
import type { LobbyRoomDef } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import { celShadow } from "./cel";
import { boxInView, type ViewBox } from "./cull";
import { canvasFont, FALLBACK_FONT } from "./lobby-font";
import { crate, OVERHEAD, richPaint, type Box, type Paint } from "./room-art-kit";
import { listPaint, play } from "./room-list";
import { sharpPart, sharpScale, sharpStep } from "./sharp-scale";
import { skyAt } from "./sky";
import {
  AXLES,
  boxTruckBody,
  boxTruckUnder,
  CAR,
  carBody,
  carUnder,
  forkliftBody,
  forkliftForks,
  forkliftMast,
  forkliftUnder,
  paintRim,
  paintTyre,
  PARADISE_RED,
  pickupBody,
  pickupUnder,
  tipperBody,
  tipperUnder,
  vanBody,
  vanUnder,
  type CarLook,
  type WheelLook,
} from "./vehicle-art";
import { CYCLE_S, LENGTH, vehiclesIn, type VehicleKind, type VehiclePose } from "./vehicles";

/**
 * Draws the vehicles that move or change, every frame (vehicles.ts says where the garage's are). Their
 * art (vehicle-art.ts) is painted once per kind, colour, side and zoom into sprites: what is behind
 * the wheels, a tyre, a rim, the body. A frame copies those, turns the rims, dips the body on its
 * springs and adds the lights, exhaust and reversing beeps, a few small fills each.
 *
 * Each vehicle is drawn in its own frame: origin on the ground under its middle, x towards the cab
 * (mirrored for `dir` -1, the lettering never), y up negative.
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------
// Sprites
// ---------------------------------------------------------------------------------------------

type Sprite = Box & {
  image: HTMLCanvasElement;
  /** For one kept softer than it is shown: paints a part of it. */
  part: { key: string; paint: (g: Ctx, scale: number, view: Box) => void } | null;
};
const sprites = new Map<string, Sprite>();
onCanvasReset(() => {
  sprites.clear();
  pixels = 0;
});
const MAX_SPRITES = 72;
/** A bigger picture than this is kept softer, and what is seen of it up close is painted in tiles (sharp-scale.ts). */
const MAX_PIXELS = 1_400_000;
/** All of them together. */
const ALL_PIXELS = 12_000_000;
let pixels = 0;

/** The step to paint at for what `ctx` draws at now. */
export const spriteScale = (ctx: Ctx): number => {
  const m = ctx.getTransform?.();
  return sharpStep(m ? Math.hypot(m.a, m.b) : 2) || 2;
};

/** The sprite `key`: `box` round the origin, painted by `paint` (mirrored for `dir` -1) and then `letter` (not mirrored). */
export function vehicleSprite(
  key: string,
  box: Box,
  scale: number,
  dir: 1 | -1,
  paint: (p: Paint, ctx: Ctx) => void,
  letter?: (ctx: Ctx, dir: 1 | -1) => void,
): Sprite | null {
  if (typeof document === "undefined") return null;
  const at = Math.min(scale, sharpScale(scale, box.w, box.h, MAX_PIXELS));
  const id = `${key}|${dir}@${at}${at < scale ? "+" : ""}`;
  const known = sprites.get(id);
  if (known) return known;
  const image = document.createElement("canvas");
  image.width = Math.ceil(box.w * at);
  image.height = Math.ceil(box.h * at);
  const g = image.getContext("2d");
  if (!g) return null;
  const x = dir === 1 ? box.x : -box.x - box.w;
  const place = (to: Ctx, k: number, left: number, top: number, way: number) =>
    to.setTransform(k * way, 0, 0, k, -left * k, -top * k);
  place(g, at, x, box.y, dir);
  paint(richPaint(g, { scale: at }).p, g);
  if (letter) {
    place(g, at, x, box.y, 1);
    letter(g, dir);
  }
  /** One part, from the picture written down once (room-list.ts). */
  let list: ReturnType<typeof listPaint> | null = null;
  const paintPart = (to: Ctx, k: number, view: Box) => {
    if (list?.p.scale !== k) {
      list = listPaint({ scale: k, light: OVERHEAD, lampsOn: false, crown: false });
      paint(list.p, to);
    }
    place(to, k, view.x, view.y, dir);
    const seen = { x: dir === 1 ? view.x : -view.x - view.w, y: view.y, w: view.w, h: view.h };
    play(list.steps, richPaint(to, { scale: k }).p, seen, to, null);
    if (!letter) return;
    place(to, k, view.x, view.y, 1);
    letter(to, dir);
  };
  const made: Sprite = {
    image,
    x,
    y: box.y,
    w: image.width / at,
    h: image.height / at,
    part: at < scale ? { key: `${key}|${dir}`, paint: paintPart } : null,
  };
  pixels += image.width * image.height;
  while (sprites.size > 0 && (sprites.size >= MAX_SPRITES || pixels > ALL_PIXELS)) {
    const [oldest, was] = sprites.entries().next().value!;
    pixels -= was.image.width * was.image.height;
    sprites.delete(oldest);
  }
  sprites.set(id, made);
  return made;
}
/** Copies a sprite to its place: from its sharp tiles where it is shown larger than it was painted. */
export const putSprite = (ctx: Ctx, s: Sprite | null): void => {
  if (!s) return;
  if (s.part && sharpPart(ctx, `v:${s.part.key}`, s, s.part.paint)) return;
  ctx.drawImage(s.image, s.x, s.y, s.w, s.h);
};

/** A wheel at (`x`, `y`): the tyre, and the rim turned by `angle`. */
export function drawWheel(ctx: Ctx, look: WheelLook, r: number, x: number, y: number, angle: number, scale: number) {
  const box = { x: -r - 1, y: -r - 1, w: r * 2 + 2, h: r * 2 + 2 };
  const tyre = vehicleSprite(`tyre-${look}-${r}`, box, scale, 1, (p) => paintTyre(p, r, look));
  const rim = vehicleSprite(`rim-${look}-${r}`, box, scale, 1, (p) => paintRim(p, r, look));
  ctx.translate(x, y);
  putSprite(ctx, tyre);
  // Five or six alike spokes: only the part of the turn that shows is applied.
  const turn = angle % TAU;
  ctx.rotate(turn);
  putSprite(ctx, rim);
  ctx.rotate(-turn);
  ctx.translate(-x, -y);
}

// ---------------------------------------------------------------------------------------------
// The company's name on its vehicles
// ---------------------------------------------------------------------------------------------

const NAME = "PARADISE PERKASA";
const TAGLINE = "PIPES \u00b7 FLANGES \u00b7 FITTINGS";
/** `lines` of text left-aligned at (`x`, `y`), the first `size` high. */
function text(ctx: Ctx, words: string, x: number, y: number, size: number, colour: string, wide?: number) {
  ctx.font = canvasFont(FALLBACK_FONT, size, 700);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = colour;
  ctx.fillText(words, x, y, wide);
}
/** The mark with the name beside it, centred on (`cx`, `cy`): on one line, or stacked. */
function logo(ctx: Ctx, cx: number, cy: number, h: number, stacked: boolean, mark: string, ink: string, tag = false) {
  const [first, second] = NAME.split(" ") as [string, string];
  const size = stacked ? h * 0.46 : h * 0.56;
  ctx.font = canvasFont(FALLBACK_FONT, size, 700);
  const wide = ctx.measureText(stacked ? first : NAME).width;
  const markW = h * 1.12;
  const x = cx - (markW + h * 0.24 + wide) / 2;
  drawParadiseMark(ctx, x + markW / 2, cy, h, mark);
  const tx = x + markW + h * 0.24;
  if (stacked) {
    text(ctx, first, tx, cy - h * 0.03, size, ink);
    text(ctx, second, tx, cy + h * 0.46, size, ink, wide);
    return;
  }
  text(ctx, NAME, tx, cy + (tag ? h * 0.1 : h * 0.2), size, ink);
  if (tag) text(ctx, TAGLINE, tx, cy + h * 0.44, size * 0.42, ink, wide);
}
const INK = "#2b3038";
const BRANDS: Partial<Record<VehicleKind, (ctx: Ctx, dir: 1 | -1) => void>> = {
  boxtruck: (ctx, d) => {
    logo(ctx, -37 * d, -113, 27, false, PARADISE_RED, INK, true);
    drawParadiseMark(ctx, 116 * d, -54, 13, "#ffffff");
  },
  van: (ctx, d) => logo(ctx, -36 * d, -87, 21, true, PARADISE_RED, INK),
  pickup: (ctx, d) => logo(ctx, 13 * d, -42, 13, true, PARADISE_RED, INK),
  flatbed: (ctx, d) => {
    logo(ctx, -59.5 * d, -80.2, 11.5, false, "#ffffff", "#ffffff");
    drawParadiseMark(ctx, 80 * d, -53, 12, "#ffffff");
  },
  forklift: (ctx, d) => drawParadiseMark(ctx, -9 * d, -21, 9, INK),
};

const ART: Record<VehicleKind, { box: Box; under: (p: Paint) => void; body: (p: Paint, colour: string) => void }> = {
  boxtruck: { box: { x: -197, y: -156, w: 394, h: 160 }, under: boxTruckUnder, body: boxTruckBody },
  pickup: { box: { x: -122, y: -122, w: 244, h: 126 }, under: pickupUnder, body: pickupBody },
  van: { box: { x: -115, y: -118, w: 230, h: 122 }, under: vanUnder, body: vanBody },
  flatbed: { box: { x: -158, y: -122, w: 316, h: 126 }, under: tipperUnder, body: tipperBody },
  forklift: { box: { x: -58, y: -112, w: 140, h: 118 }, under: forkliftUnder, body: forkliftBody },
};

// ---------------------------------------------------------------------------------------------
// Lights and engine
// ---------------------------------------------------------------------------------------------

/** A lit lamp: its lens bright, a soft halo round it. */
function lit(ctx: Ctx, x: number, y: number, w: number, h: number, rgb: string, k: number) {
  if (k <= 0) return;
  ctx.globalAlpha = 0.16 * k;
  ctx.fillStyle = `rgb(${rgb})`;
  for (const r of [15, 9]) {
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = k;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.35);
  ctx.fill();
  ctx.globalAlpha = 1;
}
/** Where each kind's lamps are: head, then tail, as x, y, w, h. */
const LAMPS: Record<VehicleKind, { head: readonly number[]; tail: readonly number[] }> = {
  boxtruck: { head: [180, -39, 9, 5], tail: [-192, -42, 6, 6] },
  pickup: { head: [99.6, -50.8, 11, 6], tail: [-113, -53, 5, 13] },
  van: { head: [95.4, -55.6, 11.6, 6.6], tail: [-109, -73, 5, 17] },
  flatbed: { head: [140, -39, 9, 5], tail: [-151, -42, 6, 6] },
  forklift: { head: [24.6, -51.4, 5, 5], tail: [-52.6, -39, 3, 6] },
};

/** A headlight's beam along the ground ahead, at dusk and after dark. */
function beam(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = "rgba(255,244,200,0.16)";
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 180, y - 30);
  ctx.lineTo(x + 180, y + 40);
  ctx.closePath();
  ctx.fill();
}

type Lights = { head: boolean; t: number };

/** Pulses from a reversing beeper behind the vehicle, and a small "beep". */
function beeper(ctx: Ctx, v: VehiclePose, x: number, y: number, t: number) {
  if (!v.reversing || v.speed === 0) return;
  // Each beep is a ripple that spreads and fades.
  ctx.strokeStyle = "rgb(255,176,46)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const k = (((t * 1.1 - i * 0.12) % 1) + 1) % 1;
    if (k > 0.6) continue;
    ctx.globalAlpha = 0.8 * Math.sin((k / 0.6) * Math.PI);
    ctx.beginPath();
    ctx.arc(x, y, 7 + k * 26, Math.PI * 0.75, Math.PI * 1.25);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Exhaust puffs from (x, y), drifting back and up, while the engine runs. */
function exhaust(ctx: Ctx, v: VehiclePose, x: number, y: number, t: number, up: boolean) {
  if (!v.engine) return;
  // The puffs keep one beat and grow with the work: a beat that followed the speed would skip about.
  const work = 0.75 + Math.min(0.6, Math.abs(v.speed) / 200);
  for (let i = 0; i < 6; i++) {
    const age = (((t * 1.7 + i / 6) % 1) + 1) % 1;
    const px = x - (up ? 6 : 14) * age - (v.speed * v.dir * age) / 30;
    const py = y - (up ? 30 : 10) * age - age * age * 6;
    ctx.fillStyle = `rgba(200,204,210,${0.35 * (1 - age)})`;
    ctx.beginPath();
    ctx.arc(px, py, (3 + age * 7) * work, 0, TAU);
    ctx.fill();
  }
}

const CRATE = { w: 30, h: 28 } as const;
const crateSprite = (scale: number) =>
  vehicleSprite("crate", { x: -1, y: -1, w: CRATE.w + 4, h: CRATE.h + 4 }, scale, 1, (p) =>
    crate(p, 0, 0, CRATE.w, CRATE.h),
  );
/** A crate with its lower left corner at (`x`, `y`), never mirrored. */
function putCrate(ctx: Ctx, x: number, y: number, scale: number, k = 1) {
  const s = crateSprite(scale);
  if (s) ctx.drawImage(s.image, x - k, y - (CRATE.h + 1) * k, s.w * k, s.h * k);
}

/** The delivery's open back: the dark box, the crates still in it, the door swung out. */
function openDoors(ctx: Ctx, v: VehiclePose, scale: number) {
  if (v.doors <= 0) return;
  ctx.globalAlpha = Math.min(1, v.doors * 4);
  ctx.fillStyle = "#23262c";
  ctx.beginPath();
  ctx.roundRect(-190, -140, 34, 92, 2);
  ctx.fill();
  ctx.fillStyle = "#3a3f47";
  ctx.fillRect(-190, -52, 34, 4);
  for (let i = 0; i < v.load; i++) putCrate(ctx, -188, -52 - i * 21.4, scale, 0.76);
  ctx.globalAlpha = 1;
  // The near door swings out past the tail.
  const out = Math.sin(v.doors * Math.PI * 0.5) * 32;
  ctx.fillStyle = "#c9cfd6";
  ctx.beginPath();
  ctx.moveTo(-190, -142);
  ctx.lineTo(-190 - out, -138);
  ctx.lineTo(-190 - out, -44);
  ctx.lineTo(-190, -48);
  ctx.fill();
  ctx.fillStyle = "#8b949d";
  ctx.fillRect(-190 - out * 0.62, -139, 2, 92);
  ctx.fillRect(-191 - out, -138, 2, 94);
}

/** One vehicle at its pose. */
export function drawVehicle(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const L = LENGTH[v.kind];
  const { box, under, body } = ART[v.kind];
  const { wheels, r, look } = AXLES[v.kind];
  const scale = spriteScale(ctx);
  const smooth = ctx.imageSmoothingEnabled;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.translate(v.x, v.y);
  // The shadow under it, a touch wider than the body, and the one the lights throw.
  celShadow(ctx, 0, 0, L / 2 + 8, (L / 2 + 8) * 0.14, 0.24, 60);
  const on = lights.head && v.engine;
  // Mirrored for lights and puffs; the sprites come ready for their side.
  ctx.scale(v.dir, 1);
  if (on) beam(ctx, L / 2 - 4, -12);
  beeper(ctx, v, -L / 2 - 6, -60, lights.t);
  ctx.scale(v.dir, 1);
  // The body rides on its springs; the wheels stay on the ground.
  const sprung = (paint: () => void) => {
    ctx.save();
    ctx.translate(0, v.bob);
    ctx.rotate(v.pitch);
    paint();
    ctx.restore();
  };
  sprung(() => putSprite(ctx, vehicleSprite(`${v.kind}-under`, box, scale, v.dir, under)));
  for (const wx of wheels) drawWheel(ctx, look, r, wx * v.dir, -r, v.wheel, scale);
  sprung(() => {
    putSprite(
      ctx,
      vehicleSprite(`${v.kind}-${v.colour}`, box, scale, v.dir, (p) => body(p, v.colour), BRANDS[v.kind]),
    );
    ctx.scale(v.dir, 1);
    if (v.kind === "forklift") mast(ctx, v, lights, scale);
    if (v.kind === "boxtruck") openDoors(ctx, v, scale);
    const { head, tail } = LAMPS[v.kind];
    lit(ctx, head[0]!, head[1]!, head[2]!, head[3]!, "255,250,232", on ? 1 : 0);
    lit(ctx, tail[0]!, tail[1]!, tail[2]!, tail[3]! * 0.7, "255,74,66", v.braking ? 1 : on ? 0.45 : 0);
    lit(ctx, tail[0]!, tail[1]! + tail[3]! * 0.72, tail[2]!, tail[3]! * 0.28, "255,252,240", v.reversing ? 0.9 : 0);
    const [ex, ey, up] = EXHAUST[v.kind];
    exhaust(ctx, v, ex, ey, lights.t, up);
  });
  ctx.imageSmoothingEnabled = smooth;
  ctx.restore();
}

const EXHAUST: Record<VehicleKind, readonly [x: number, y: number, up: boolean]> = {
  boxtruck: [72, -40, false],
  pickup: [-112, -16, false],
  van: [-108, -14, false],
  flatbed: [38, -38, false],
  forklift: [-52, -14, false],
};

/** The mast and what slides on it: forks, and the crate as it comes across from the truck. */
function mast(ctx: Ctx, v: VehiclePose, lights: Lights, scale: number) {
  const { box } = ART.forklift;
  const up = -6 - v.lift * 38;
  ctx.translate(0, up);
  putSprite(ctx, vehicleSprite("forklift-forks", box, scale, 1, forkliftForks));
  if (v.load > 0) putCrate(ctx, 43 + (1 - v.load) * 32, 0, scale);
  ctx.translate(0, -up);
  putSprite(ctx, vehicleSprite("forklift-mast", box, scale, 1, forkliftMast));
  // The beacon flashes amber while it works.
  const flash = v.engine ? Math.max(0, Math.sin(lights.t * 9)) ** 2 : 0;
  ctx.fillStyle = flash > 0.3 ? "#ffb52e" : "#a5682a";
  ctx.beginPath();
  ctx.roundRect(-18, -110, 9, 7, [4, 4, 1, 1]);
  ctx.fill();
  lit(ctx, -17, -109, 7, 5, "255,190,60", flash);
}

/** A car in its own frame (origin on the ground under its middle), wheels turned by `angle`; `over` draws on its paint. */
export function drawCar(ctx: Ctx, look: CarLook, dir: 1 | -1, angle = 0, drop = 0, over?: (scale: number) => void) {
  const { half, top, wheels, r } = CAR[look.shape];
  const scale = spriteScale(ctx);
  const box = { x: -half - 3, y: -top - 6, w: half * 2 + 6, h: top + 10 };
  putSprite(
    ctx,
    vehicleSprite(`car-${look.shape}-under`, box, scale, dir, (p) => carUnder(p, look.shape)),
  );
  for (const wx of wheels) drawWheel(ctx, look.electric ? "aero" : "alloy", r, wx * dir, -r + drop, angle, scale);
  putSprite(
    ctx,
    vehicleSprite(`car-${look.shape}-${look.colour}-${look.roof ?? ""}`, box, scale, dir, (p) => carBody(p, look)),
  );
  over?.(scale);
}

let lampCache = { at: -1, on: false };
/** Whether it is dark enough for headlights (checked every ten seconds). */
function headlightsOn(now: number): boolean {
  const slot = Math.floor(now / 10_000);
  if (slot !== lampCache.at) lampCache = { at: slot, on: skyAt(now).lampsOn };
  return lampCache.on;
}

/**
 * The room's vehicles for this frame, behind the people. Reduced motion holds the yard still with
 * the truck parked at the dock. The left and right walls cut vehicles going through their doors.
 */
export function drawVehicles(ctx: Ctx, room: LobbyRoomDef, now: number, reducedMotion: boolean, seen?: ViewBox) {
  if (room.id !== "garage") return;
  const at = reducedMotion ? Math.floor(now / 1000 / CYCLE_S) * CYCLE_S * 1000 + 100_000 : now;
  const vehicles = vehiclesIn(room.id, at);
  const lights: Lights = { head: headlightsOn(now), t: reducedMotion ? 0 : now / 1000 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(14, 0, room.size.width - 28, room.size.height);
  ctx.clip();
  for (const v of vehicles) {
    // Its beam, puffs and beeper reach a little past the body.
    const reach = LENGTH[v.kind] / 2 + 190;
    if (seen && !boxInView(seen, { x: v.x - reach, y: v.y - 240, w: reach * 2, h: 300 })) continue;
    drawVehicle(ctx, v, lights);
  }
  ctx.restore();
}
