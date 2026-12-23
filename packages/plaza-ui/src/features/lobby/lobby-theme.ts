import {
  DEFAULT_LOBBY_THEME,
  normalizeLobbyTheme,
  type LobbyRoomDef,
  type LobbyThemeId,
  type OfficeWeather,
} from "@plaza/contracts";
import { useSyncExternalStore } from "react";
import { hashSeed, rand } from "./pets";
import { wallBottomOf } from "./room-art";
import { setSkyHour, SUNSET } from "./sky";
import { setThemeWeather } from "./weather";

/**
 * The viewer's Plaza theme (`@plaza/contracts` lobby-themes.ts): what it pins, how it grades the
 * room and what moves on top. Everything is a choice of this browser only.
 *
 * Cost: the grade and the baked bits (petals on the floor, scanlines, the neon grid) are painted
 * into the room's cached still layer (room-layer.ts), so they cost nothing per frame; the layer
 * repaints once when the theme changes. The one moving layer, falling petals, is a fixed handful
 * of ellipses placed from the clock (no state, no allocation) and stops under reduced motion.
 *
 * Readability: the grade only touches the room layer. People, name tags, chat, seat hints and the
 * interaction ring are drawn after it, untouched. `gradeFloor` bounds how dark a grade may make the
 * room, and a test holds every theme to it.
 */

/** One wash over the room layer: a colour (or a top-to-bottom pair) laid on with a blend mode. */
export type GradeStep = {
  mode: "multiply" | "screen" | "saturation";
  colour: string;
  /** Bottom colour for a vertical gradient; the same as `colour` when absent. */
  to?: string;
  alpha: number;
};

export type ThemeLook = {
  /** The office hour the sky is pinned to, or null for the real clock. */
  hour: number | null;
  /** The weather shown instead of the feed, or null for the real one. */
  weather: OfficeWeather | null;
  grade: readonly GradeStep[];
  /** Baked into the still layer after the grade. */
  bake: "lamps" | "petals" | "scanlines" | "grid" | null;
  /** Drawn every frame over the people, under the name tags. */
  live: "petals" | null;
};

const RAIN: OfficeWeather = {
  kind: "rain",
  intensity: 0.55,
  windKph: 14,
  temperatureC: 25,
  cloudCover: 0.85,
  updatedAt: "1970-01-01T00:00:00.000Z",
};

export const THEME_LOOKS: Readonly<Record<LobbyThemeId, ThemeLook>> = {
  classic: { hour: null, weather: null, grade: [], bake: null, live: null },
  night: {
    hour: 22,
    weather: null,
    grade: [{ mode: "multiply", colour: "#4a56a0", alpha: 0.56 }],
    bake: "lamps",
    live: null,
  },
  rainy: {
    hour: 14,
    weather: RAIN,
    grade: [
      { mode: "saturation", colour: "#808080", alpha: 0.45 },
      { mode: "multiply", colour: "#8a9bb0", alpha: 0.45 },
    ],
    bake: null,
    live: null,
  },
  sakura: {
    hour: 9.5,
    weather: null,
    grade: [
      { mode: "multiply", colour: "#ffd9e6", alpha: 0.35 },
      { mode: "screen", colour: "#ffc9dc", alpha: 0.1 },
    ],
    bake: "petals",
    live: "petals",
  },
  arcade: {
    hour: 20,
    weather: null,
    grade: [
      { mode: "multiply", colour: "#8a64d8", alpha: 0.42 },
      { mode: "screen", colour: "#2a1450", to: "#ff4fb4", alpha: 0.12 },
    ],
    bake: "scanlines",
    live: null,
  },
  sunset: {
    hour: SUNSET - 0.35,
    weather: null,
    grade: [
      { mode: "multiply", colour: "#ffc48a", to: "#f2a0b4", alpha: 0.38 },
      { mode: "screen", colour: "#ff9a50", alpha: 0.06 },
    ],
    bake: null,
    live: null,
  },
  cyber: {
    hour: 23,
    weather: null,
    grade: [
      { mode: "saturation", colour: "#808080", alpha: 0.35 },
      { mode: "multiply", colour: "#3c4a9a", alpha: 0.56 },
    ],
    bake: "grid",
    live: null,
  },
};

const channels = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * The share of its brightness the darkest channel of a lit room keeps under `look`'s grade, 0..1.
 * A multiply step at `alpha` keeps `1 - alpha * (1 - c)` of each channel; screen and saturation
 * never darken. The theme test holds every theme at or above `GRADE_FLOOR`.
 */
export function gradeFloor(look: ThemeLook): number {
  let keep = 1;
  for (const step of look.grade) {
    if (step.mode !== "multiply") continue;
    const worst = Math.min(...channels(step.colour), ...channels(step.to ?? step.colour));
    keep *= 1 - step.alpha * (1 - worst);
  }
  return keep;
}
export const GRADE_FLOOR = 0.55;

// ---------------------------------------------------------------------------------------------
// The store: one choice per browser, in localStorage, read by the canvas every frame.

const STORAGE_KEY = "plaza:lobby-theme";
let chosen: LobbyThemeId | null = null;
const listeners = new Set<() => void>();

const storage = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** The theme this browser picked (classic until one is). */
export function currentLobbyTheme(): LobbyThemeId {
  if (chosen === null) {
    try {
      chosen = normalizeLobbyTheme(storage()?.getItem(STORAGE_KEY));
    } catch {
      chosen = DEFAULT_LOBBY_THEME;
    }
  }
  return chosen;
}

/** Whether the canvas is up: only then does a theme pin the sky and the weather. */
let showing = false;

function pin(theme: LobbyThemeId) {
  const look = THEME_LOOKS[showing ? theme : "classic"];
  setSkyHour(look.hour);
  setThemeWeather(look.weather);
}

export function setLobbyTheme(next: LobbyThemeId): void {
  chosen = next;
  try {
    storage()?.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode or a full store: the pick lasts until the page reloads.
  }
  pin(next);
  for (const listener of listeners) listener();
}

/** The canvas calls this when it mounts (true) and unmounts (false). */
export function showLobbyTheme(on: boolean): void {
  showing = on;
  pin(currentLobbyTheme());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useLobbyTheme = (): LobbyThemeId =>
  useSyncExternalStore(subscribe, currentLobbyTheme, () => DEFAULT_LOBBY_THEME);

// ---------------------------------------------------------------------------------------------
// Baked into the room layer

type Ctx = CanvasRenderingContext2D;

const PETAL_COLOURS = ["#f9a8c8", "#fbcfe0", "#f472a6"] as const;

const LAMP_R = 56;

/**
 * Night's grade with the lamps cut out: the wash is painted on its own canvas, a soft hole is
 * punched round every seat, and the result multiplied over the room. The seats sit in pools of
 * their own light, so the places to sit are easier to find at night, not harder. One extra canvas,
 * only while the layer paints.
 */
function gradeAroundLamps(ctx: Ctx, room: LobbyRoomDef, step: GradeStep, scale: number) {
  const target = ctx.canvas;
  const wash = document.createElement("canvas");
  wash.width = target.width;
  wash.height = target.height;
  const w = wash.getContext("2d");
  if (!w) return;
  w.setTransform(scale, 0, 0, scale, 0, 0);
  w.fillStyle = step.colour;
  w.fillRect(0, 0, room.size.width, room.size.height);
  w.globalCompositeOperation = "destination-out";
  for (const seat of room.seats) {
    const hole = w.createRadialGradient(seat.x, seat.y, 6, seat.x, seat.y, LAMP_R);
    hole.addColorStop(0, "rgba(0,0,0,0.85)");
    hole.addColorStop(1, "rgba(0,0,0,0)");
    w.fillStyle = hole;
    w.fillRect(seat.x - LAMP_R, seat.y - LAMP_R, LAMP_R * 2, LAMP_R * 2);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = step.alpha;
  ctx.drawImage(wash, 0, 0);
  ctx.restore();
  wash.width = 0;
  wash.height = 0;
}

function bakeLamps(ctx: Ctx, room: LobbyRoomDef) {
  // A faint warm tint in each pool, so it reads as lamplight rather than a gap in the night.
  ctx.globalCompositeOperation = "soft-light";
  for (const seat of room.seats) {
    const glow = ctx.createRadialGradient(seat.x, seat.y, 4, seat.x, seat.y, LAMP_R);
    glow.addColorStop(0, "rgba(255,190,110,0.5)");
    glow.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(seat.x - LAMP_R, seat.y - LAMP_R, LAMP_R * 2, LAMP_R * 2);
  }
}

function bakePetals(ctx: Ctx, room: LobbyRoomDef) {
  const { width, height } = room.size;
  const top = wallBottomOf(room);
  const seed = hashSeed(`petals:${room.id}`);
  const count = Math.min(220, Math.round((width * (height - top)) / 7_000));
  ctx.globalCompositeOperation = "source-over";
  for (let c = 0; c < PETAL_COLOURS.length; c++) {
    ctx.fillStyle = PETAL_COLOURS[c]!;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    for (let i = c; i < count; i += PETAL_COLOURS.length) {
      const x = rand(seed, i, 1) * width;
      const y = top + rand(seed, i, 2) * (height - top);
      const turn = rand(seed, i, 3) * Math.PI;
      ctx.moveTo(x + 3 * Math.cos(turn), y + 3 * Math.sin(turn));
      ctx.ellipse(x, y, 3, 1.8, turn, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

function bakeScanlines(ctx: Ctx, room: LobbyRoomDef) {
  const { width, height } = room.size;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(10,0,30,0.09)";
  for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1.2);
}

function bakeGrid(ctx: Ctx, room: LobbyRoomDef) {
  const { width, height } = room.size;
  const top = wallBottomOf(room);
  const step = 48;
  ctx.globalCompositeOperation = "screen";
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(0,229,255,0.34)";
  ctx.beginPath();
  for (let x = step / 2; x < width; x += step) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, height);
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,43,214,0.26)";
  ctx.beginPath();
  for (let y = top + step / 2; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  // A neon edge along the wall's foot.
  ctx.fillStyle = "rgba(0,229,255,0.35)";
  ctx.fillRect(0, top - 2, width, 2);
}

/**
 * Lays `theme`'s grade and baked bits over a painted room layer, in place. `scale` is the layer's
 * device pixels per lobby unit. Classic leaves the canvas untouched.
 */
export function paintThemeLayer(
  canvas: HTMLCanvasElement,
  room: LobbyRoomDef,
  theme: LobbyThemeId,
  scale: number,
): void {
  const look = THEME_LOOKS[theme];
  if (look.grade.length === 0 && look.bake === null) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = room.size;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  for (const step of look.grade) {
    if (look.bake === "lamps" && step.mode === "multiply" && !step.to) {
      gradeAroundLamps(ctx, room, step, scale);
      continue;
    }
    ctx.globalCompositeOperation = step.mode;
    ctx.globalAlpha = step.alpha;
    if (step.to) {
      const fill = ctx.createLinearGradient(0, 0, 0, height);
      fill.addColorStop(0, step.colour);
      fill.addColorStop(1, step.to);
      ctx.fillStyle = fill;
    } else ctx.fillStyle = step.colour;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalAlpha = 1;
  if (look.bake === "lamps") bakeLamps(ctx, room);
  else if (look.bake === "petals") bakePetals(ctx, room);
  else if (look.bake === "scanlines") bakeScanlines(ctx, room);
  else if (look.bake === "grid") bakeGrid(ctx, room);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Drawn every frame

/** Petals in the air at once, whatever the zoom: a fixed, small cost. */
export const LIVE_PETALS = 28;
const PETAL_SEED = hashSeed("plaza-sakura");

export type LiveView = { x: number; y: number; w: number; h: number };

/**
 * Where petal `i` is at `now` inside `view` (lobby units), from the clock alone: each falls over
 * 9 to 15 s, swaying, and comes back in at the top. Writes into `out` to stay allocation free.
 */
export function petalAt(i: number, now: number, view: LiveView, out: { x: number; y: number; turn: number }): void {
  const period = 9_000 + rand(PETAL_SEED, i, 1) * 6_000;
  const t = (now / period + rand(PETAL_SEED, i, 2)) % 1;
  const sway = Math.sin(t * Math.PI * 3 + i) * 16;
  const span = view.w + 40;
  out.x = view.x - 20 + ((((rand(PETAL_SEED, i, 3) * span + t * 60 + sway) % span) + span) % span);
  out.y = view.y - 10 + t * (view.h + 20);
  out.turn = t * Math.PI * 4 + i;
}

const spot = { x: 0, y: 0, turn: 0 };

/** The theme's moving layer, in room units (the camera transform set). Nothing under reduced motion. */
export function drawThemeLive(ctx: Ctx, theme: LobbyThemeId, view: LiveView, now: number, still: boolean): void {
  if (still || THEME_LOOKS[theme].live !== "petals" || view.w <= 0 || view.h <= 0) return;
  ctx.globalAlpha = 0.85;
  for (let c = 0; c < 2; c++) {
    ctx.fillStyle = PETAL_COLOURS[c]!;
    ctx.beginPath();
    for (let i = c; i < LIVE_PETALS; i += 2) {
      petalAt(i, now, view, spot);
      ctx.moveTo(spot.x + 3.2 * Math.cos(spot.turn), spot.y + 3.2 * Math.sin(spot.turn));
      ctx.ellipse(spot.x, spot.y, 3.2, 1.9, spot.turn, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
