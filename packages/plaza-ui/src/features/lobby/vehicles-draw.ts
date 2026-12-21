import type { LobbyRoomDef } from "@plaza/contracts";
import { skyAt } from "./sky";
import { CYCLE_S, LENGTH, vehiclesIn, WHEEL_R, type VehiclePose } from "./vehicles";

/**
 * Draws the garage's vehicles every frame (vehicles.ts says where they are): smooth side-on bodies
 * with shading, glass with a sheen, turning wheels with rims, a soft shadow, lights that come on at
 * dusk, brake and reversing lights, a reversing beeper's pulses and exhaust puffs.
 *
 * Each vehicle is drawn in its own frame: origin on the ground under its middle, x towards the cab
 * (mirrored for `dir` -1), y up negative. One frame costs a few dozen path fills per vehicle.
 */

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const GLASS_TOP = "#cfe6f2";
const GLASS_LOW = "#6f97ad";
const TYRE = "#1d1e21";

function shadeHex(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.min(255, Math.max(0, Math.round(c + amount * 255)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** A vertical gradient fill: lit from above, darker towards the sills. */
function bodyFill(ctx: Ctx, colour: string, top: number, bottom: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, shadeHex(colour, 0.12));
  g.addColorStop(0.35, shadeHex(colour, 0.02));
  g.addColorStop(1, shadeHex(colour, -0.16));
  return g;
}

function rounded(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
  fill: string | CanvasGradient,
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function glass(ctx: Ctx, draw: () => void, top: number, bottom: number) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, GLASS_TOP);
  g.addColorStop(1, GLASS_LOW);
  ctx.fillStyle = g;
  ctx.beginPath();
  draw();
  ctx.fill();
  // The sheen: a pale slanted band across the pane.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.moveTo(-400, bottom);
  ctx.lineTo(400, top - 400);
  ctx.lineTo(408, top - 400);
  ctx.lineTo(-388, bottom);
  ctx.fill();
  ctx.restore();
}

/** A wheel: tyre, rim, five spokes turned by `angle`, a hub, and an arch shadow over it. */
function wheel(ctx: Ctx, x: number, r: number, angle: number) {
  const y = -r;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.arc(x, y, r + 3, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = TYRE;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  const rim = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, 1, x, y, r * 0.62);
  rim.addColorStop(0, "#f1f3f5");
  rim.addColorStop(1, "#8d959c");
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#5f6870";
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = angle + (i * TAU) / 5;
    ctx.moveTo(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15);
    ctx.lineTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
  }
  ctx.stroke();
  ctx.fillStyle = "#3a3f46";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.16, 0, TAU);
  ctx.fill();
  // Tread blocks round the edge, turning too.
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  for (let i = 0; i < 10; i++) {
    const a = angle + (i * TAU) / 10;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, r * 0.08, 0, TAU);
    ctx.fill();
  }
}

function lamp(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string, glow: number) {
  rounded(ctx, x, y, w, h, Math.min(w, h) / 2, colour);
  if (glow <= 0) return;
  const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, 26);
  g.addColorStop(0, colour.replace("rgb(", "rgba(").replace(")", `,${0.55 * glow})`));
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x + w / 2 - 26, y + h / 2 - 26, 52, 52);
}

/** A headlight's beam along the ground ahead, at dusk and after dark. */
function beam(ctx: Ctx, x: number, y: number) {
  const g = ctx.createRadialGradient(x, y, 4, x + 70, y + 10, 120);
  g.addColorStop(0, "rgba(255,244,200,0.45)");
  g.addColorStop(1, "rgba(255,244,200,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x + 180, y - 30);
  ctx.lineTo(x + 180, y + 40);
  ctx.closePath();
  ctx.fill();
}

const RED = "rgb(229,57,53)";
const RED_DIM = "rgb(140,30,28)";
const AMBER = "rgb(255,176,46)";
const WHITE = "rgb(255,250,235)";

type Lights = { head: boolean; t: number };

/** Tail lights at `x` (rear edge): brake red, and the white reversing lamp. */
function tail(ctx: Ctx, v: VehiclePose, x: number, y: number) {
  lamp(ctx, x, y, 5, 12, v.braking ? RED : RED_DIM, v.braking ? 1 : 0);
  lamp(ctx, x, y + 14, 5, 6, v.reversing ? WHITE : "rgb(200,200,200)", v.reversing ? 0.8 : 0);
}

/** Pulses from a reversing beeper behind the vehicle, and a small "beep". */
function beeper(ctx: Ctx, v: VehiclePose, x: number, y: number, t: number) {
  if (!v.reversing || v.speed === 0) return;
  const on = Math.floor(t * 2.2) % 2 === 0;
  if (!on) return;
  ctx.strokeStyle = "rgba(255,176,46,0.8)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x, y, 8 + i * 7, Math.PI * 0.75, Math.PI * 1.25);
    ctx.stroke();
  }
}

/** Exhaust puffs from (x, y), drifting back and up, while the engine runs. */
function exhaust(ctx: Ctx, v: VehiclePose, x: number, y: number, t: number, up: boolean) {
  if (!v.engine) return;
  const rate = 1.6 + Math.min(2, Math.abs(v.speed) / 80);
  for (let i = 0; i < 6; i++) {
    const age = (((t * rate + i / 6) % 1) + 1) % 1;
    const px = x - (up ? 6 : 14) * age - (v.speed * v.dir * age) / 30;
    const py = y - (up ? 30 : 10) * age - age * age * 6;
    ctx.fillStyle = `rgba(200,204,210,${0.35 * (1 - age)})`;
    ctx.beginPath();
    ctx.arc(px, py, 3 + age * 7, 0, TAU);
    ctx.fill();
  }
}

/** A wooden crate, side on. */
function crateSide(ctx: Ctx, x: number, y: number, w: number, h: number) {
  rounded(ctx, x, y, w, h, 2, bodyFill(ctx, "#c99a68", y, y + h));
  ctx.strokeStyle = "rgba(110,70,30,0.6)";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 3);
  ctx.lineTo(x + w - 3, y + h - 3);
  ctx.stroke();
}

function boxTruck(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const L = LENGTH.boxtruck;
  const r = WHEEL_R.boxtruck;
  const rear = -L / 2;
  const front = L / 2;
  // Chassis, then the box with its roof face, logo stripe and ribs.
  rounded(ctx, rear + 6, -44, L - 14, 12, 3, "#2b2e33");
  const boxTop = -150;
  rounded(ctx, rear, boxTop + 8, 272, 110, 6, bodyFill(ctx, "#f2f4f6", boxTop, -30));
  rounded(ctx, rear + 2, boxTop, 268, 12, [6, 6, 0, 0], "#ffffff");
  ctx.fillStyle = "rgba(0,0,0,0.06)";
  for (let x = rear + 30; x < rear + 268; x += 34) ctx.fillRect(x, boxTop + 12, 2, 100);
  rounded(ctx, rear + 10, -98, 252, 16, 3, bodyFill(ctx, v.colour, -98, -82));
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(rear + 136, -90, 13, 0, TAU);
  ctx.fill();
  ctx.fillStyle = v.colour;
  ctx.beginPath();
  ctx.arc(rear + 136, -90, 9, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(rear + 136, -90, 3.5, 0, TAU);
  ctx.fill();
  // The back: open doors show the crates still inside.
  if (v.doors > 0) {
    rounded(ctx, rear, boxTop + 10, 30, 106, 3, "#2a2b2f");
    for (let i = 0; i < v.load; i++) crateSide(ctx, rear + 4, -66 - i * 22, 24, 20);
    const swing = Math.cos(v.doors * Math.PI * 0.5);
    rounded(ctx, rear - 30 * (1 - swing) - 4, boxTop + 10, Math.max(4, 30 * (1 - swing) * 0.4 + 4), 106, 3, "#d8dde1");
  }
  // The cab: a rounded nose, the windscreen and side window, door line and handle, mirror.
  const cabX = rear + 276;
  ctx.fillStyle = bodyFill(ctx, v.colour, -118, -30);
  ctx.beginPath();
  ctx.moveTo(cabX, -32);
  ctx.lineTo(cabX, -112);
  ctx.quadraticCurveTo(cabX, -118, cabX + 8, -118);
  ctx.lineTo(front - 30, -118);
  ctx.quadraticCurveTo(front - 14, -116, front - 8, -86);
  ctx.lineTo(front - 2, -60);
  ctx.quadraticCurveTo(front, -34, front - 6, -32);
  ctx.closePath();
  ctx.fill();
  glass(
    ctx,
    () => {
      ctx.moveTo(cabX + 52, -110);
      ctx.lineTo(front - 30, -110);
      ctx.quadraticCurveTo(front - 18, -108, front - 13, -84);
      ctx.lineTo(cabX + 52, -84);
      ctx.closePath();
    },
    -110,
    -84,
  );
  glass(ctx, () => ctx.roundRect(cabX + 10, -108, 36, 26, 4), -108, -82);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cabX + 50, -112);
  ctx.lineTo(cabX + 50, -40);
  ctx.stroke();
  rounded(ctx, cabX + 38, -76, 10, 3, 1.5, "#d8dde1");
  rounded(ctx, cabX + 4, -104, 5, 18, 2, "#2b2e33");
  // Bumper, grille, lights.
  rounded(ctx, front - 14, -42, 16, 12, 3, "#3a3f46");
  lamp(ctx, front - 8, -60, 7, 10, lights.head ? WHITE : "rgb(230,230,220)", lights.head ? 1 : 0);
  lamp(ctx, front - 6, -48, 5, 4, AMBER, 0);
  tail(ctx, v, rear - 2, -64);
  rounded(ctx, rear - 4, -42, 20, 8, 2, "#3a3f46");
  // An exhaust stack behind the cab.
  rounded(ctx, cabX - 6, -138, 5, 100, 2, "#9aa3ab");
  exhaust(ctx, v, cabX - 4, -140, lights.t, true);
  for (const wx of [rear + 60, rear + 106, front - 52]) wheel(ctx, wx, r, v.wheel);
}

function pickup(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const L = LENGTH.pickup;
  const r = WHEEL_R.pickup;
  const rear = -L / 2;
  const front = L / 2;
  ctx.fillStyle = bodyFill(ctx, v.colour, -96, -18);
  ctx.beginPath();
  ctx.moveTo(rear + 2, -22);
  ctx.lineTo(rear, -62);
  ctx.lineTo(rear + 108, -62);
  ctx.lineTo(rear + 112, -92);
  ctx.quadraticCurveTo(rear + 114, -98, rear + 124, -98);
  ctx.lineTo(rear + 160, -98);
  ctx.quadraticCurveTo(rear + 170, -97, rear + 182, -66);
  ctx.lineTo(front - 10, -62);
  ctx.quadraticCurveTo(front, -60, front, -44);
  ctx.lineTo(front - 2, -22);
  ctx.closePath();
  ctx.fill();
  // The bed's inside rim and a toolbox, the cab glass, door line, handle.
  rounded(ctx, rear + 4, -66, 102, 6, 2, shadeHex(v.colour, -0.25));
  rounded(ctx, rear + 10, -80, 40, 16, 3, "#5f6870");
  glass(
    ctx,
    () => {
      ctx.moveTo(rear + 120, -92);
      ctx.lineTo(rear + 158, -92);
      ctx.quadraticCurveTo(rear + 166, -90, rear + 174, -68);
      ctx.lineTo(rear + 118, -68);
      ctx.closePath();
    },
    -92,
    -68,
  );
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rear + 144, -92);
  ctx.lineTo(rear + 144, -30);
  ctx.stroke();
  rounded(ctx, rear + 128, -60, 9, 3, 1.5, "#9aa3ab");
  rounded(ctx, rear - 2, -32, 14, 8, 2, "#3a3f46");
  rounded(ctx, front - 12, -34, 14, 9, 3, "#3a3f46");
  lamp(ctx, front - 8, -56, 7, 8, lights.head ? WHITE : "rgb(230,230,220)", lights.head ? 1 : 0);
  tail(ctx, v, rear - 2, -58);
  exhaust(ctx, v, rear + 4, -20, lights.t, false);
  for (const wx of [rear + 44, front - 42]) wheel(ctx, wx, r, v.wheel);
}

function van(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const L = LENGTH.van;
  const r = WHEEL_R.van;
  const rear = -L / 2;
  const front = L / 2;
  ctx.fillStyle = bodyFill(ctx, v.colour, -112, -18);
  ctx.beginPath();
  ctx.moveTo(rear + 2, -22);
  ctx.lineTo(rear, -104);
  ctx.quadraticCurveTo(rear, -112, rear + 10, -112);
  ctx.lineTo(front - 58, -112);
  ctx.quadraticCurveTo(front - 40, -110, front - 16, -66);
  ctx.quadraticCurveTo(front, -60, front, -44);
  ctx.lineTo(front - 2, -22);
  ctx.closePath();
  ctx.fill();
  glass(
    ctx,
    () => {
      ctx.moveTo(front - 74, -104);
      ctx.lineTo(front - 58, -104);
      ctx.quadraticCurveTo(front - 44, -100, front - 26, -70);
      ctx.lineTo(front - 74, -70);
      ctx.closePath();
    },
    -104,
    -70,
  );
  glass(ctx, () => ctx.roundRect(rear + 12, -102, 50, 26, 4), -102, -76);
  // A teal stripe, the sliding door's rail and line, a handle.
  rounded(ctx, rear + 4, -64, L - 30, 8, 2, "#2f9e8e");
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rear + 76, -108);
  ctx.lineTo(rear + 76, -28);
  ctx.moveTo(front - 78, -108);
  ctx.lineTo(front - 78, -28);
  ctx.moveTo(rear + 66, -98);
  ctx.lineTo(front - 82, -98);
  ctx.stroke();
  rounded(ctx, front - 96, -58, 9, 3, 1.5, "#9aa3ab");
  rounded(ctx, front - 12, -34, 14, 9, 3, "#3a3f46");
  rounded(ctx, rear - 2, -32, 14, 9, 2, "#3a3f46");
  lamp(ctx, front - 9, -56, 8, 8, lights.head ? WHITE : "rgb(230,230,220)", lights.head ? 1 : 0);
  tail(ctx, v, rear - 2, -76);
  exhaust(ctx, v, rear + 4, -20, lights.t, false);
  for (const wx of [rear + 40, front - 40]) wheel(ctx, wx, r, v.wheel);
}

function flatbed(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const L = LENGTH.flatbed;
  const r = WHEEL_R.flatbed;
  const rear = -L / 2;
  const front = L / 2;
  rounded(ctx, rear + 4, -40, L - 10, 10, 3, "#2b2e33");
  // A green tipper body, like the office's dump trucks: a tall open steel box, ribbed, scuffed,
  // with a tarp rolled on top and a hinge at the tail.
  const bed = shadeHex(v.colour, 0.14);
  rounded(ctx, rear, -50, 196, 10, 2, "#2b2e33");
  rounded(ctx, rear + 2, -98, 192, 50, [4, 4, 2, 2], bodyFill(ctx, v.colour, -98, -48));
  ctx.fillStyle = bed;
  ctx.fillRect(rear + 4, -96, 188, 4);
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  for (let x = rear + 22; x < rear + 190; x += 30) ctx.fillRect(x, -94, 4, 44);
  ctx.fillStyle = "rgba(60,40,20,0.22)";
  for (const [x, y, w] of [
    [rear + 40, -70, 18],
    [rear + 120, -82, 12],
    [rear + 150, -62, 22],
  ] as const)
    ctx.fillRect(x, y, w, 3);
  rounded(ctx, rear + 10, -106, 150, 9, 4.5, "#2f8a8a");
  rounded(ctx, rear - 4, -60, 8, 10, 2, "#3a3f46");
  // The cab.
  const cabX = rear + 200;
  ctx.fillStyle = bodyFill(ctx, v.colour, -112, -30);
  ctx.beginPath();
  ctx.moveTo(cabX, -32);
  ctx.lineTo(cabX, -104);
  ctx.quadraticCurveTo(cabX, -112, cabX + 8, -112);
  ctx.lineTo(front - 30, -112);
  ctx.quadraticCurveTo(front - 14, -110, front - 8, -82);
  ctx.lineTo(front - 2, -58);
  ctx.quadraticCurveTo(front, -34, front - 6, -32);
  ctx.closePath();
  ctx.fill();
  glass(
    ctx,
    () => {
      ctx.moveTo(cabX + 46, -104);
      ctx.lineTo(front - 30, -104);
      ctx.quadraticCurveTo(front - 18, -102, front - 13, -80);
      ctx.lineTo(cabX + 46, -80);
      ctx.closePath();
    },
    -104,
    -80,
  );
  glass(ctx, () => ctx.roundRect(cabX + 8, -102, 32, 24, 4), -102, -78);
  rounded(ctx, front - 14, -42, 16, 12, 3, "#3a3f46");
  lamp(ctx, front - 8, -58, 7, 10, lights.head ? WHITE : "rgb(230,230,220)", lights.head ? 1 : 0);
  tail(ctx, v, rear - 2, -62);
  exhaust(ctx, v, cabX - 2, -120, lights.t, true);
  for (const wx of [rear + 40, rear + 84, front - 46]) wheel(ctx, wx, r, v.wheel);
}

function forkliftBody(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const r = WHEEL_R.forklift;
  const forkY = -8 - v.lift * 38;
  // Mast and carriage at the front, then the forks (with a crate when carrying one).
  rounded(ctx, 28, -118, 7, 118, 2, "#3a3f46");
  rounded(ctx, 36, forkY - 30, 6, 32, 2, "#5f6870");
  rounded(ctx, 42, forkY - 2, 30, 4, 1, "#2b2e33");
  if (v.load > 0) {
    rounded(ctx, 40, forkY - 6, 34, 4, 1, "#9a7a52");
    crateSide(ctx, 42, forkY - 34, 30, 28);
  }
  // The body: a rounded counterweight at the back, the seat, the overhead guard.
  ctx.fillStyle = bodyFill(ctx, v.colour, -60, -10);
  ctx.beginPath();
  ctx.moveTo(-50, -12);
  ctx.quadraticCurveTo(-58, -14, -56, -36);
  ctx.quadraticCurveTo(-54, -58, -36, -58);
  ctx.lineTo(10, -58);
  ctx.lineTo(28, -40);
  ctx.lineTo(28, -12);
  ctx.closePath();
  ctx.fill();
  rounded(ctx, -52, -40, 14, 22, 5, shadeHex(v.colour, -0.2));
  rounded(ctx, -24, -74, 18, 18, [6, 6, 2, 2], "#2b2e33");
  ctx.strokeStyle = "#2b2e33";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-32, -58);
  ctx.lineTo(-30, -104);
  ctx.moveTo(18, -50);
  ctx.lineTo(16, -104);
  ctx.stroke();
  rounded(ctx, -36, -108, 56, 6, 2, "#2b2e33");
  // The beacon flashes amber while it works.
  const flash = v.engine && Math.floor(lights.t * 3) % 2 === 0;
  lamp(ctx, -8, -116, 8, 8, flash ? AMBER : "rgb(150,100,30)", flash ? 1 : 0);
  lamp(ctx, 22, -50, 5, 6, lights.head ? WHITE : "rgb(230,230,220)", lights.head ? 0.8 : 0);
  tail(ctx, v, -58, -44);
  exhaust(ctx, v, -50, -14, lights.t, false);
  wheel(ctx, -32, r - 2, v.wheel * 1.2);
  wheel(ctx, 14, r, v.wheel);
}

const DRAW = { boxtruck: boxTruck, pickup, van, flatbed, forklift: forkliftBody } as const;

/** One vehicle at its pose. */
export function drawVehicle(ctx: Ctx, v: VehiclePose, lights: Lights) {
  const L = LENGTH[v.kind];
  ctx.save();
  ctx.translate(v.x, v.y);
  // The soft shadow under it, a touch wider than the body.
  const sh = ctx.createRadialGradient(0, 0, 4, 0, 0, L / 2 + 20);
  sh.addColorStop(0, "rgba(20,14,10,0.35)");
  sh.addColorStop(0.7, "rgba(20,14,10,0.18)");
  sh.addColorStop(1, "rgba(20,14,10,0)");
  ctx.save();
  ctx.scale(1, 0.16);
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, L / 2 + 20, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.scale(v.dir, 1);
  if (lights.head && v.engine) beam(ctx, L / 2 - 4, -12);
  beeper(ctx, v, -L / 2 - 6, -60, lights.t);
  ctx.translate(0, v.bob);
  // Parked vehicles keep their lights off.
  DRAW[v.kind](ctx, v, { ...lights, head: lights.head && v.engine });
  ctx.restore();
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
export function drawVehicles(ctx: Ctx, room: LobbyRoomDef, now: number, reducedMotion: boolean) {
  if (room.id !== "garage") return;
  const at = reducedMotion ? Math.floor(now / 1000 / CYCLE_S) * CYCLE_S * 1000 + 100_000 : now;
  const vehicles = vehiclesIn(room.id, at);
  const lights: Lights = { head: headlightsOn(now), t: reducedMotion ? 0 : now / 1000 };
  ctx.save();
  ctx.beginPath();
  ctx.rect(14, 0, room.size.width - 28, room.size.height);
  ctx.clip();
  for (const v of vehicles) drawVehicle(ctx, v, lights);
  ctx.restore();
}
