import { objectKind, type LobbyPerson, type LobbyRoomDef, type LobbyRoomId, type RoomObject } from "@plaza/contracts";
import type { PetDraw } from "./pets-layer";
import { GLOSSY_FLOORS, windowsOf } from "./room-art";
import { skyAt } from "./sky";
import { drawSunPatch, drawWindowSky } from "./window-sky";
import { cloudCover, currentWeather } from "./weather";
import { gymMotion } from "./gym-props";
import { drawAmbientAbove } from "./world-ambient";
import { chance, foundFeat, foundSecret, playFrame, readPlay, say, switched, writePlay } from "./world-play";
import { lobbySession } from "./use-lobby-session";
import { monitorPanel, MONITOR_WALL } from "./room-art-props";
import { easeInOutCubic, easeInOutSine, easeOutCubic, glide, hash1, pendulum, sweep, type Glide } from "./procedural";
import { onCanvasReset } from "./canvas-reset";

/**
 * The world's per-frame play, local to this browser: the room's light level and the sun through
 * its windows, ceiling cameras sweeping, paper planes in flight, confetti, the body motion of
 * someone working out, and the secrets you find by standing somewhere or by a key sequence.
 * lobby-canvas.tsx calls `stepPlay` each frame; lobby-draw.ts calls the draws.
 */

type Point = { x: number; y: number };

// ---------------------------------------------------------------------------------------------
// Light: the switch darkens the room, blinds shut out the sun
// ---------------------------------------------------------------------------------------------

/** How dark a room gets with its lights off (alpha of the night tint). */
export const DARK_ALPHA = 0.55;
/** Per room: where the light fade started, toward what, and when. */
const lightLevel = new Map<LobbyRoomId, { level: number; from: number; target: number; at: number }>();
/** The frame `darkness` last eased, for `drawDarkness` (which keeps its old signature). */
const lastFrame = { now: 0, still: false };

/**
 * The room's darkness, 0 lit to 1 dark, following its switch without flicker: switched off, the
 * lights fade out over 0.4 s; switched on, they warm up over 0.9 s, quick at first and easing in
 * the last of the brightness, like a warming tube. A switch mid-fade starts from where it was.
 */
export function darkness(room: LobbyRoomDef, now: number, dtMs: number, still: boolean): number {
  void dtMs;
  lastFrame.now = now;
  lastFrame.still = still;
  const lights = room.objects.find((object) => object.bind === "lights");
  const target = lights && switched(lights.id, now) ? 1 : 0;
  let fade = lightLevel.get(room.id);
  if (!fade) {
    fade = { level: target, from: target, target, at: now };
    lightLevel.set(room.id, fade);
  }
  if (fade.target !== target) {
    fade.from = fade.level;
    fade.target = target;
    fade.at = now;
  }
  if (still) fade.level = target;
  else {
    const ms = target === 0 ? 900 : 400;
    const k = Math.min(1, Math.max(0, (now - fade.at) / ms));
    const eased = target === 0 ? easeOutCubic(k) : easeInOutSine(k);
    fade.level = fade.from + (target - fade.from) * eased;
  }
  return fade.level;
}

/** Per room: how far the blinds are down (0 up, 1 shut), easing toward the switch, and when they arrived. */
const blindLevel = new Map<LobbyRoomId, { level: number; from: number; target: number; at: number }>();
const BLIND_MS = 1_300;

function blindsDown(room: LobbyRoomDef, shut: boolean, now: number, still: boolean): { level: number; swing: number } {
  const target = shut ? 1 : 0;
  let b = blindLevel.get(room.id);
  if (!b) {
    b = { level: target, from: target, target, at: now - BLIND_MS * 4 };
    blindLevel.set(room.id, b);
  }
  if (b.target !== target) {
    b.from = b.level;
    b.target = target;
    b.at = now;
  }
  const k = Math.min(1, Math.max(0, (now - b.at) / BLIND_MS));
  b.level = still ? target : b.from + (target - b.from) * easeInOutCubic(k);
  // The bottom rail swings a little after the blind stops, and dies away.
  const swing = still || k < 1 ? 0 : pendulum((now - b.at - BLIND_MS) / 1000, 0.05, 1.1, 0.6);
  return { level: b.level, swing };
}

/**
 * The office sky in the windows and the sun through them on the floor, unless the room's blinds
 * are shut (window-sky.ts, from the office clock in sky.ts). Cloud cover dims the sun; under a
 * storm it is gone. Before people.
 */
export function drawSunlight(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number, still: boolean) {
  const windows = windowsOf(room);
  if (windows.length === 0) return;
  const blinds = room.objects.find((object) => object.bind === "blinds");
  const shut = blinds ? switched(blinds.id, now) : false;
  const down = blinds ? blindsDown(room, shut, now, still) : { level: 0, swing: 0 };
  const floor = room.walk.minY - 26;
  const sky = skyAt(now, { cloud: cloudCover(currentWeather()) });
  const glossy = GLOSSY_FLOORS.has(room.id);
  for (const win of windows) {
    drawWindowSky(ctx, room, win, sky, now, still);
    // Slats over every window, lowering with an ease and swinging a touch when they stop.
    if (blinds) drawBlind(ctx, win, down.level, down.swing);
    if (down.level >= 0.99) continue;
    const shimmer = still ? 0 : Math.sin(now / 2400 + win.x) * 0.015;
    ctx.globalAlpha = 1 - down.level;
    drawSunPatch(ctx, win, floor, sky, glossy, shimmer);
    ctx.globalAlpha = 1;
  }
}

/** A venetian blind over `win`, `level` of the way down: slats that close as they drop, a rail, a cord. */
function drawBlind(
  ctx: CanvasRenderingContext2D,
  win: { x: number; y: number; w: number; h: number },
  level: number,
  swing: number,
) {
  const top = win.y + 4;
  const drop = 3 + level * (win.h - 9);
  // Slats tilt open while raised and close flat once down.
  const slat = 1 + level * 1.4;
  ctx.save();
  ctx.translate(win.x + win.w / 2, top);
  ctx.rotate(swing);
  const half = win.w / 2 - 3;
  for (let y = 0; y < drop - 1; y += 3) {
    ctx.fillStyle = "#ece7db";
    ctx.fillRect(-half, y, half * 2, slat);
    ctx.fillStyle = "rgba(120,105,80,0.25)";
    ctx.fillRect(-half, y + slat - 0.5, half * 2, 0.5);
  }
  ctx.fillStyle = "#cfc6b2";
  ctx.beginPath();
  ctx.roundRect(-half - 1, drop - 1, half * 2 + 2, 2.4, 1);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,150,130,0.8)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(half - 2, 0);
  ctx.lineTo(half - 2 + swing * 20, drop + 8);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#b9ad94";
  ctx.beginPath();
  ctx.roundRect(win.x + 2, win.y + 2, win.w - 4, 2.4, 1.2);
  ctx.fill();
}

/**
 * After people (tags stay bright on top): the weather and time-of-day wash (world-ambient.ts),
 * then the night tint of a room with its lights off.
 */
export function drawDarkness(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, level: number) {
  drawAmbientAbove(ctx, room, lastFrame.now || Date.now(), lastFrame.still);
  if (level <= 0) return;
  ctx.fillStyle = `rgba(8,12,32,${DARK_ALPHA * level})`;
  ctx.fillRect(0, 0, room.size.width, room.size.height);
}

// ---------------------------------------------------------------------------------------------
// Ceiling cameras
// ---------------------------------------------------------------------------------------------

/** Small security cameras high on the wall, by room (the hallway's own is an object). They sweep. */
export const CEILING_CAMERAS: Partial<Record<LobbyRoomId, readonly Point[]>> = {
  lounge: [{ x: 1236, y: 8 }],
  library: [{ x: 1090, y: 8 }],
  cafe: [{ x: 1000, y: 8 }],
  pantry: [{ x: 940, y: 8 }],
  rest: [{ x: 1130, y: 8 }],
  office: [
    { x: 30, y: 8 },
    { x: 1440, y: 8 },
  ],
  training: [{ x: 1250, y: 8 }],
  warehouse: [
    { x: 30, y: 8 },
    { x: 1570, y: 8 },
  ],
  garage: [
    { x: 30, y: 8 },
    { x: 1570, y: 8 },
  ],
  gym: [{ x: 1250, y: 8 }],
  meeting: [{ x: 1090, y: 8 }],
  // v2.35's back rooms: one over the cage, two in the archive's corners.
  server: [{ x: 1060, y: 8 }],
  archive: [
    { x: 30, y: 8 },
    { x: 1124, y: 8 },
  ],
};

/** One camera on its bracket at `x`, `y`, turning slowly, with a blinking red light. */
export function drawCamera(ctx: CanvasRenderingContext2D, x: number, y: number, now: number, still: boolean) {
  // Sweeps side to side and dwells a moment at each end, like a real pan-tilt camera.
  const angle = still ? 0.6 : 0.6 + sweep(now / 1000, 14, 0.55, hash1(x));
  ctx.fillStyle = "#5f6870";
  ctx.beginPath();
  ctx.roundRect(x - 2, y, 4, 7, 1.5);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + 7);
  ctx.rotate(angle * (x > 600 ? -1 : 1));
  ctx.fillStyle = "#d5dadd";
  ctx.beginPath();
  ctx.roundRect(-4, -3, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(-2, -2.4, 10, 1.2);
  ctx.fillStyle = "#2b2f34";
  ctx.beginPath();
  ctx.roundRect(9, -2.2, 3.4, 5.4, 1.5);
  ctx.fill();
  // The recording light breathes rather than snapping on and off.
  const on = still ? 1 : 0.5 + 0.5 * Math.sin(now / 350);
  ctx.fillStyle = "#ff3b30";
  ctx.globalAlpha = 0.35 + on * 0.65;
  ctx.beginPath();
  ctx.arc(-1, -0.5, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = on * 0.25;
  ctx.beginPath();
  ctx.arc(-1, -0.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

let tileSheet: HTMLCanvasElement | null | undefined;
const TILE_PX = 24;

/**
 * Six near-monochrome camera scenes, painted once into a small strip: warehouse racks, an aisle,
 * a yard with trees, a loading bay, stacked pipe and the gate. The wall reuses them across its 24
 * tiles; only the noise, the moving blobs and the REC dots are drawn per frame.
 */
function cameraTiles(): HTMLCanvasElement | null {
  if (tileSheet !== undefined) return tileSheet;
  tileSheet = null;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = TILE_PX * 6 * 4;
  canvas.height = TILE_PX * 0.6 * 4;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.scale(4, 4);
  const w = TILE_PX;
  const h = TILE_PX * 0.6;
  for (let i = 0; i < 6; i++) {
    const x = i * w;
    const sky = i === 2 || i === 5;
    c.fillStyle = sky ? "#9aa29a" : "#8c9196";
    c.fillRect(x, 0, w, h);
    c.fillStyle = sky ? "#6f7a6c" : "#a7acb0";
    c.fillRect(x, h * 0.55, w, h * 0.45);
    c.fillStyle = "rgba(40,44,48,0.55)";
    if (i === 0 || i === 4) for (let r = 0; r < 4; r++) c.fillRect(x + 2 + r * 6, h * 0.15, 3.5, h * 0.55);
    if (i === 1) {
      c.beginPath();
      c.moveTo(x + w * 0.4, h * 0.3);
      c.lineTo(x + w * 0.6, h * 0.3);
      c.lineTo(x + w, h);
      c.lineTo(x, h);
      c.closePath();
      c.fill();
    }
    if (i === 2 || i === 5)
      for (let t = 0; t < 4; t++) {
        c.fillStyle = "rgba(50,62,48,0.7)";
        c.beginPath();
        c.arc(x + 3 + t * 6, h * 0.35, 3, 0, Math.PI * 2);
        c.fill();
      }
    if (i === 3) {
      c.fillRect(x + 3, h * 0.2, w - 6, h * 0.4);
      c.fillStyle = "rgba(200,90,60,0.6)";
      c.fillRect(x + 6, h * 0.55, 5, 3);
    }
    if (i === 4) {
      c.fillStyle = "rgba(210,215,220,0.6)";
      for (let p = 0; p < 5; p++) c.fillRect(x + 1, h * 0.72 + p * 0.8, w - 2, 0.4);
    }
    c.fillStyle = "rgba(255,255,255,0.45)";
    c.fillRect(x + 1, 1, 7, 0.9);
  }
  tileSheet = canvas;
  return canvas;
}

/**
 * The office's security wall: four big panels of six camera tiles each (warehouse and yard, near
 * monochrome), with rolling noise, a few people and forklifts moving, a timestamp bar and a REC dot
 * per tile, and the side monitors' slow sweep. Cheap: one image per tile and a few small fills.
 */
/** The wall's 24 still tiles composed once per wall size, so a frame copies one image. */
let wallImage: { canvas: HTMLCanvasElement; key: string } | null = null;
// A GPU reset wipes both blank (canvas-reset.ts): paint them again on the next frame.
onCanvasReset(() => {
  tileSheet = undefined;
  wallImage = null;
});
const WALL_PX = 4;

function composedWall(o: RoomObject): HTMLCanvasElement | null {
  const key = `${o.w}x${o.h}`;
  if (wallImage?.key === key) return wallImage.canvas;
  const sheet = cameraTiles();
  if (!sheet) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(o.w * WALL_PX);
  canvas.height = Math.ceil(o.h * WALL_PX);
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.scale(WALL_PX, WALL_PX);
  const { x: tx, y: ty } = MONITOR_WALL.tiles;
  const origin = { x: 0, y: 0, w: o.w, h: o.h };
  for (let i = 0; i < 4; i++) {
    const panel = monitorPanel(origin, i);
    const tw = panel.w / tx;
    const th = panel.h / ty;
    for (let j = 0; j < tx * ty; j++) {
      const scene = ((i * 6 + j) * 5 + 1) % 6;
      c.drawImage(
        sheet,
        scene * TILE_PX * 4,
        0,
        TILE_PX * 4,
        TILE_PX * 0.6 * 4,
        panel.x + (j % tx) * tw + 0.2,
        panel.y + Math.floor(j / tx) * th + 0.2,
        tw - 0.4,
        th - 0.4,
      );
    }
  }
  wallImage = { canvas, key };
  return canvas;
}

export function drawMonitorBank(ctx: CanvasRenderingContext2D, o: RoomObject, now: number, still: boolean) {
  const t = still ? 0 : now / 1000;
  const wall = composedWall(o);
  if (wall) ctx.drawImage(wall, o.x, o.y, o.w, o.h);
  const { x: tx, y: ty } = MONITOR_WALL.tiles;
  for (let i = 0; i < 4; i++) {
    const panel = monitorPanel(o, i);
    const tw = panel.w / tx;
    const th = panel.h / ty;
    for (let j = 0; j < tx * ty; j++) {
      const n = i * 6 + j;
      const x = panel.x + (j % tx) * tw;
      const y = panel.y + Math.floor(j / tx) * th;
      const scene = (n * 5 + 1) % 6;
      if (!wall) {
        ctx.fillStyle = "#8c9196";
        ctx.fillRect(x + 0.2, y + 0.2, tw - 0.4, th - 0.4);
      }
      // Someone walking or a forklift crossing, on a seeded loop per tile.
      const k = (((t / (9 + hash1(n) * 8) + hash1(n, 2)) % 1) + 1) % 1;
      ctx.fillStyle = scene === 3 ? "rgba(230,150,40,0.8)" : "rgba(30,34,40,0.75)";
      ctx.fillRect(
        x + k * (tw - 1.4),
        y + th * (0.5 + hash1(n, 3) * 0.3),
        scene === 3 ? 1.6 : 0.7,
        scene === 3 ? 1 : 1.4,
      );
      // The timestamp strip and the REC dot.
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(x + 0.8, y + 0.8, tw * 0.35, 0.5);
      if (still || (now + n * 137) % 1400 < 900) {
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(x + tw - 1.6, y + 0.7, 0.8, 0.8);
      }
    }
    // Rolling noise: a faint band drifting down each panel.
    const band = ((t * 0.2 + i * 0.37) % 1) * panel.h;
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fillRect(panel.x, panel.y + band, panel.w, 1.2);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(panel.x, panel.y, panel.w, panel.h * 0.12);
  }
  // Side monitors and the desk screen: a slow light sweep.
  const mw = o.w * MONITOR_WALL.wall.x - 5;
  for (const sx of [o.x + 2, o.x + o.w - o.w * MONITOR_WALL.wall.x + 3]) {
    ctx.fillStyle = "rgba(160,220,190,0.2)";
    ctx.fillRect(sx, o.y + 11 + ((t * 3 + sx) % 10), mw, 1);
  }
}

/** Ceiling cassette air conditioners, high on the back wall (after the training room's real one). */
export const CEILING_AC: Partial<Record<LobbyRoomId, readonly Point[]>> = {
  training: [{ x: 1180, y: 4 }],
  office: [{ x: 1180, y: 4 }],
  // The server room's comfort cooling over the console (the racks have their own unit).
  server: [{ x: 560, y: 4 }],
};

/** A cassette AC seen from below: a square grille, four louvres slowly flapping, a faint cool draught. */
function drawAirCon(ctx: CanvasRenderingContext2D, x: number, y: number, now: number, still: boolean) {
  const s = 26;
  ctx.fillStyle = "rgba(24,14,30,0.12)";
  ctx.beginPath();
  ctx.roundRect(x - s / 2 + 1.5, y + 2, s, s * 0.42, 3);
  ctx.fill();
  ctx.fillStyle = "#f2f3f1";
  ctx.beginPath();
  ctx.roundRect(x - s / 2, y, s, s * 0.42, 3);
  ctx.fill();
  ctx.fillStyle = "#d9d4c4";
  ctx.beginPath();
  ctx.roundRect(x - s / 2 + 6, y + 2.2, s - 12, s * 0.42 - 4.4, 1.5);
  ctx.fill();
  ctx.fillStyle = "rgba(120,110,90,0.35)";
  for (let gx = x - s / 2 + 7; gx < x + s / 2 - 6; gx += 1.6) ctx.fillRect(gx, y + 2.6, 0.5, s * 0.42 - 5.2);
  // The louvre slowly sweeping, and the air it pushes.
  const flap = still ? 0.5 : easeInOutSine((Math.sin(now / 4000) + 1) / 2);
  ctx.fillStyle = "#c9c5b8";
  ctx.fillRect(x - s / 2 + 2, y + s * 0.42 - 2 - flap * 1.2, s - 4, 1 + flap);
  if (!still) {
    ctx.fillStyle = "rgba(200,230,255,0.08)";
    ctx.beginPath();
    ctx.moveTo(x - s / 2 + 2, y + s * 0.42);
    ctx.lineTo(x + s / 2 - 2, y + s * 0.42);
    ctx.lineTo(x + s / 2 + 6 + flap * 6, y + s * 0.42 + 18);
    ctx.lineTo(x - s / 2 - 6 - flap * 6, y + s * 0.42 + 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#3fe08e";
  ctx.fillRect(x + s / 2 - 4, y + 1.5, 1, 1);
}

export function drawCeilingCameras(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number, still: boolean) {
  for (const spot of CEILING_CAMERAS[room.id] ?? []) drawCamera(ctx, spot.x, spot.y, now, still);
  for (const spot of CEILING_AC[room.id] ?? []) drawAirCon(ctx, spot.x, spot.y, now, still);
}

// ---------------------------------------------------------------------------------------------
// Paper planes and confetti
// ---------------------------------------------------------------------------------------------

type Plane = { from: Point; to: Point; at: number; ms: number; room: LobbyRoomId };
const planes: Plane[] = [];
const FLIGHT_MS = 2_600;
/** A landed plane stays this long unless picked up. */
const LANDED_MS = 60_000;

const STEP: Record<LobbyPerson["facing"], Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Throws a paper plane from `from` the way you face. How far it glides is a stable surprise
 * (seeded by who threw it and when), stopped by the walls. Returns the distance (for the record) and where it lands.
 */
export function throwPlane(room: LobbyRoomDef, from: Point, facing: LobbyPerson["facing"], seed: string, now: number) {
  const dir = STEP[facing];
  const reach = 140 + chance(seed) * 480;
  const drift = (chance(`${seed}:drift`) - 0.5) * 120;
  const { walk } = room;
  const to = {
    x: Math.min(walk.maxX, Math.max(walk.minX, from.x + dir.x * reach + (dir.x === 0 ? drift : 0))),
    y: Math.min(walk.maxY, Math.max(walk.minY, from.y + dir.y * reach + (dir.y === 0 ? drift : 0))),
  };
  planes.push({ from: { x: from.x, y: from.y - 20 }, to, at: now, ms: FLIGHT_MS, room: room.id });
  if (planes.length > 6) planes.shift();
  return { distance: Math.round(Math.hypot(to.x - from.x, to.y - from.y)), to };
}

/** Launch height of a thrown plane over the floor, in room units (about hand height). */
const LAUNCH = 20;
const flight: Glide = { along: 0, height: 0, pitch: 0, roll: 0 };
const at = { x: 0, y: 0, z: 0, flying: false, heading: 0, roll: 0, pitch: 0 };

/**
 * Where a plane is: its spot on the floor, its height above it and its attitude. It glides with
 * drag bleeding its speed and lift trading with sink in a gentle bob (procedural.ts `glide`),
 * touching down on its landing spot at the end. Writes into a shared scratch (no allocation).
 */
function planeAt(plane: Plane, now: number, seed: number) {
  const k = Math.min(1, Math.max(0, (now - plane.at) / plane.ms));
  glide(flight, k, seed);
  const groundY = plane.from.y + LAUNCH;
  at.x = plane.from.x + (plane.to.x - plane.from.x) * flight.along;
  at.y = groundY + (plane.to.y - groundY) * flight.along;
  at.z = flight.height * LAUNCH * 1.6;
  at.flying = k < 1;
  at.heading = Math.atan2(plane.to.y - groundY, plane.to.x - plane.from.x);
  at.roll = flight.roll;
  at.pitch = flight.pitch;
  return at;
}

type Spark = { x: number; y: number; vx: number; vy: number; colour: string; at: number };
const confetti: Spark[] = [];
const CONFETTI = ["#e5533d", "#f2d06b", "#3fb68b", "#38a3d8", "#8b7fe0", "#e879a8"];

/** A burst of confetti at `at` (deterministic spread), for the Konami code and big moments. */
export function burst(at: Point, now: number, count = 48) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const speed = 60 + chance(`c${i}`) * 140;
    confetti.push({
      x: at.x,
      y: at.y - 30,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 120,
      colour: CONFETTI[i % CONFETTI.length]!,
      at: now,
    });
  }
  if (confetti.length > 200) confetti.splice(0, confetti.length - 200);
}

/** Planes and confetti, drawn after people. */
export function drawAirborne(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, now: number) {
  for (let i = planes.length - 1; i >= 0; i--) {
    const plane = planes[i]!;
    if (plane.room !== room.id) continue;
    if (now - plane.at > plane.ms + LANDED_MS) {
      planes.splice(i, 1);
      continue;
    }
    const seed = plane.at % 997;
    let p = planeAt(plane, now, seed);
    if (p.flying) {
      // A fading trail of air behind it.
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.z);
      for (let k = 1; k <= 6; k++) {
        const back = planeAt(plane, now - k * 45, seed);
        ctx.lineTo(back.x, back.y - back.z);
      }
      ctx.stroke();
      p = planeAt(plane, now, seed);
    }
    // Its shadow on the floor, smaller and softer the higher it flies.
    const lift = Math.min(1, p.z / 40);
    ctx.fillStyle = `rgba(20,16,28,${0.22 - lift * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 7 - lift * 2, 2.4 - lift * 0.8, p.heading, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y - p.z);
    ctx.rotate(p.flying ? p.heading + p.pitch * Math.sign(Math.cos(p.heading) || 1) : p.heading + 0.3);
    // Banking: the wings foreshorten as it rolls.
    ctx.scale(1, p.flying ? Math.max(0.35, Math.cos(p.roll)) : 1);
    ctx.fillStyle = "#fbfbf8";
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-7, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(180,190,200,0.6)";
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#b5bcc1";
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.restore();
  }
  for (let i = confetti.length - 1; i >= 0; i--) {
    const spark = confetti[i]!;
    const t = (now - spark.at) / 1000;
    if (t > 2.6) {
      confetti.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = Math.min(1, (2.6 - t) / 0.6);
    ctx.fillStyle = spark.colour;
    ctx.fillRect(spark.x + spark.vx * t, spark.y + spark.vy * t + 160 * t * t, 3, 4);
  }
  ctx.globalAlpha = 1;
}

/** Picks up a landed plane within reach of `self`. True when one was picked up. */
export function pickUpPlane(room: LobbyRoomDef, self: Point, now: number): boolean {
  for (let i = 0; i < planes.length; i++) {
    const plane = planes[i]!;
    if (plane.room !== room.id || now - plane.at < plane.ms) continue;
    if (Math.hypot(plane.to.x - self.x, plane.to.y - self.y) < 26) {
      planes.splice(i, 1);
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Working out: the body motion, and staying on the machine keeps going
// ---------------------------------------------------------------------------------------------

/** The exercise or game object someone at `pos` is using, if they stand on its spot. */
export function activityAt(room: LobbyRoomDef, pos: Point): RoomObject | null {
  for (const object of room.objects)
    if (
      (object.kind === "exercise" || object.kind === "play") &&
      Math.hypot(object.stand.x - pos.x, object.stand.y - pos.y) < 24
    )
      return object;
  return null;
}

/** The body motion of someone working out or playing, like an emote's (lift up, turn), stepped like the pixel art. */
export function activityMotion(
  room: LobbyRoomDef,
  person: Pick<LobbyPerson, "status">,
  pos: Point,
  now: number,
): { lift: number; turn: number } | null {
  const status = person.status;
  if (!status || Date.parse(status.until) <= now) return null;
  if (status.kind !== "workout" && status.kind !== "playing") return null;
  const step = (value: number, size: number) => Math.round(value / size) * size;
  const bind = activityAt(room, pos)?.bind;
  const gym = gymMotion(bind, now);
  if (gym) return gym;
  switch (bind) {
    case "treadmill":
    case "jog":
      return { lift: step(Math.abs(Math.sin(now / 85)) * 4, 1), turn: 0 };
    case "punchbag":
      return { lift: 0, turn: step(Math.sin(now / 130) * 0.22, 0.11) };
    case "yoga":
      return { lift: step(Math.max(0, Math.sin(now / 900)) * 3, 1), turn: step(Math.sin(now / 1400) * 0.35, 0.07) };
    case "pullup":
      return { lift: step((Math.sin(now / 450) + 1) * 6, 2), turn: 0 };
    default:
      return { lift: step(Math.abs(Math.sin(now / 160)) * 2, 1), turn: step(Math.sin(now / 240) * 0.12, 0.06) };
  }
}

/** Reps a hold keeps going for before you have to press again (about a minute). */
const HOLD_REPS = 8;
const hold = { object: "", reps: 0, last: 0 };

/** Standing still on a machine after a use keeps working out: each rep is a new use, the server's cooldown applies. */
function keepWorkingOut(room: LobbyRoomDef, self: Point, moving: boolean, status: LobbyPerson["status"], now: number) {
  const object = activityAt(room, self);
  if (moving || !object || object.kind !== "exercise") {
    hold.object = "";
    hold.reps = 0;
    return;
  }
  if (status?.kind === "workout" && Date.parse(status.until) > now && hold.object !== object.id) {
    hold.object = object.id;
    hold.reps = 0;
    hold.last = now;
  }
  if (hold.object !== object.id || hold.reps >= HOLD_REPS) return;
  const use = playFrame()?.objects?.get(object.id);
  const gap = objectKind(object.kind).cooldownMs + 300;
  if ((!use || use.until <= now) && now - hold.last >= gap) {
    hold.last = now;
    hold.reps += 1;
    lobbySession().useObject(object.id);
  }
}

// ---------------------------------------------------------------------------------------------
// Secrets found by standing somewhere, by pets, or by keys
// ---------------------------------------------------------------------------------------------

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];
let konamiAt = 0;
let listening = false;

/** Feeds one key to the Konami matcher. True when the sequence just completed. */
export function konamiKey(key: string): boolean {
  const k = key.length === 1 ? key.toLowerCase() : key;
  if (k === KONAMI[konamiAt]) konamiAt += 1;
  else konamiAt = k === KONAMI[0] ? 1 : 0;
  if (konamiAt === KONAMI.length) {
    konamiAt = 0;
    return true;
  }
  return false;
}

function listenForKonami() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    // Typing in chat or in a panel never counts.
    if (target?.closest?.("input, textarea, [contenteditable='true'], [data-lobby-app]")) return;
    if (!konamiKey(event.key)) return;
    const self = playFrame()?.self;
    if (!self) return;
    burst(self, Date.now());
    foundSecret("konami");
  });
}

/** How long standing still near a sleeping cat, or before the hallway painting, takes. */
export const PURR_MS = 5_000;
export const LOOK_MS = 4_000;
/** Stopping this long at the reception desk gets you greeted (the Front desk feat). */
const GREET_MS = 1_500;

const still = { since: 0, at: { x: 0, y: 0 } };
const purred = new Set<string>();
const pats = new Map<string, number>();
const hearts = new Map<string, boolean>();
/** The hallway painting showed its message (drawn by world-props.ts). */
export const reveal = { painting: -Infinity };

export type PlayStep = {
  room: LobbyRoomDef;
  self: Point | null;
  moving: boolean;
  status: LobbyPerson["status"];
  pets: readonly PetDraw[] | undefined;
  now: number;
};

/** The `until` of the last status you got, so a new coffee is noticed once. */
let lastStatus = "";

/** One cup in twenty is golden: seeded by who made it and when, so it cannot be rerolled by asking again. */
export const goldenCup = (sub: string, until: string): boolean => chance(`${sub}:${until}`) < 0.05;

/** A minute of a thunderstorm spent in the lobby earns Stormproof. */
const STORM_MS = 60_000;
const storm = { ms: 0, last: 0 };
function stepStorm(now: number) {
  const dt = storm.last ? Math.min(now - storm.last, 250) : 0;
  storm.last = now;
  if (currentWeather().kind !== "storm") return;
  storm.ms += dt;
  if (storm.ms >= STORM_MS) foundFeat("storm-proof");
}

/** Per-frame play: secrets by standing still, pets, the Konami listener and holding a workout. */
export function stepPlay({ room, self, moving, status, pets, now }: PlayStep) {
  listenForKonami();
  if (!self) return;
  stepStorm(now);
  if (status && status.until !== lastStatus) {
    lastStatus = status.until;
    if (status.kind === "coffee" && Date.parse(status.until) > now && goldenCup(playFrame()?.you ?? "", status.until)) {
      say("🏆 A golden cup!", { x: self.x, y: self.y - 40 }, 3_000, now);
      foundSecret("golden-cup");
    }
  }
  keepWorkingOut(room, self, moving, status, now);
  if (moving || Math.hypot(self.x - still.at.x, self.y - still.at.y) > 2) {
    still.since = now;
    still.at = { x: self.x, y: self.y };
  }
  const quiet = now - still.since;
  // A sleeping cat purrs for someone who keeps it quiet company.
  for (const pet of pets ?? []) {
    const name = pet.pet.name;
    if (
      pet.pet.species === "cat" &&
      pet.pose === "sleep" &&
      quiet >= PURR_MS &&
      Math.hypot(pet.x - self.x, pet.y - self.y) < 70 &&
      !purred.has(name)
    ) {
      purred.add(name);
      say(`💤 ${name} purrs…`, { x: pet.x, y: pet.y - 20 }, 3_200, now);
      foundSecret("purring-cat");
    }
    // A new heart is a pat that landed (a refused pat has no heart).
    const heart = pet.heart >= 0 && !pet.refused;
    if (heart && !hearts.get(name)) pats.set(name, now);
    hearts.set(name, heart);
  }
  let recent = 0;
  for (const at of pats.values()) if (now - at < 60_000) recent += 1;
  if (recent >= 3) foundSecret("pet-pals");
  // Stop at the reception desk and the receptionist greets you.
  const desk = room.objects.find((object) => object.bind === "reception");
  if (desk && quiet >= GREET_MS && Math.hypot(desk.stand.x - self.x, desk.stand.y - self.y) < 60) {
    foundFeat("find-receptionist", undefined, now);
  }
  // Look at the hallway painting long enough and its hidden line shows.
  const painting = room.objects.find((object) => object.bind === "painting");
  if (painting && quiet >= LOOK_MS && Math.hypot(painting.stand.x - self.x, painting.stand.y - self.y) < 30) {
    if (now - reveal.painting > 8_000) {
      reveal.painting = now;
      foundSecret("hidden-message");
    }
  }
}

/** A personal best, kept per account in this browser. True when `value` beat it. */
export function personalBest(key: string, value: number): boolean {
  const best = readPlay<number>(key, 0);
  if (value <= best) return false;
  writePlay(key, value);
  return true;
}

/** For tests. */
export function resetFx() {
  planes.length = 0;
  confetti.length = 0;
  lightLevel.clear();
  blindLevel.clear();
  purred.clear();
  pats.clear();
  hearts.clear();
  still.since = 0;
  konamiAt = 0;
  storm.ms = 0;
  storm.last = 0;
  hold.object = "";
  hold.reps = 0;
  reveal.painting = -Infinity;
  lastStatus = "";
}
