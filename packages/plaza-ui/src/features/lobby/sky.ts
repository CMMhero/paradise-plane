/**
 * The office sky: where the sun is and what colour the light is, from the office clock (Asia/Jakarta,
 * UTC+7 all year, no daylight saving) rather than the device's time zone, so every screen shows the
 * same sky at the same instant. Pure maths, no canvas: the room painter bakes shadows and lamp light
 * from it (room-art.ts), and world-fx.ts draws the windows' sky and the sun on the floor every frame.
 *
 * Jakarta sits six degrees south of the equator, so the day hardly changes length over the year:
 * sunrise about 05:45, sunset about 17:55.
 */

/** Office time zone offset from UTC in hours (Asia/Jakarta has no daylight saving). */
export const OFFICE_UTC_OFFSET = 7;
export const SUNRISE = 5.75;
export const SUNSET = 17.92;
/** Re-bake the room's light at most this often (office minutes), never per frame. */
export const SKY_BUCKET_MIN = 10;

/** Later input from the weather feed: 0 clear to 1 overcast. Dims the sun, the shafts and the shadows. */
export type Weather = { cloud: number; rain?: number };

export type SkyPhase = "night" | "dawn" | "morning" | "noon" | "afternoon" | "golden" | "dusk";

export type Sky = {
  /** Office hour of day, 0 to 24. */
  hour: number;
  phase: SkyPhase;
  /** Sun height above the horizon in radians; negative below it. */
  sunAngle: number;
  /** How far the sun is through the day, 0 at sunrise to 1 at sunset (clamped). */
  dayT: number;
  /** Which way shadows fall on the floor (room units, y down): x swings from +1 at sunrise to -1 at sunset. */
  sunDir: { x: number; y: number };
  /** Floor shadow length per unit of height, longer when the sun is low. */
  shadowLength: number;
  /** Colour of direct sun (moonlight at night). */
  sunColor: string;
  /** 0 to 1, after weather: how strong the sun shafts and directional shadows are. */
  sunStrength: number;
  /** The colour grade over a room with windows, and how strongly to apply it. */
  ambient: string;
  ambientAlpha: number;
  /** Sky gradient seen through windows, top to horizon. */
  skyTop: string;
  skyBottom: string;
  /** 0 to 1: how visible stars, the moon and street lights are. */
  night: number;
  isNight: boolean;
  /** Indoor lamps are on (dusk to after dawn). Windowless rooms keep theirs on all day. */
  lampsOn: boolean;
  cloud: number;
  /** 0 dry to 1: enough rain that no sun gets through. */
  rain: number;
};

type Key = {
  h: number;
  top: string;
  bottom: string;
  sun: string;
  ambient: string;
  alpha: number;
  strength: number;
};

/** Keyframes of the office day, interpolated linearly. */
const KEYS: readonly Key[] = [
  { h: 0, top: "#0b1330", bottom: "#1d2b55", sun: "#a9bcff", ambient: "#0a1030", alpha: 0.3, strength: 0 },
  { h: 4.9, top: "#111a3f", bottom: "#2b2f5e", sun: "#a9bcff", ambient: "#141a44", alpha: 0.28, strength: 0 },
  { h: 5.6, top: "#2c3a72", bottom: "#c7779a", sun: "#ff9a62", ambient: "#5a3a6e", alpha: 0.18, strength: 0.15 },
  { h: 6.2, top: "#5a7ec0", bottom: "#f6b27a", sun: "#ffb874", ambient: "#ff9c5c", alpha: 0.1, strength: 0.45 },
  { h: 7.6, top: "#6db2ea", bottom: "#d2e9f6", sun: "#ffe6b8", ambient: "#ffd9a2", alpha: 0.04, strength: 0.85 },
  { h: 12, top: "#58a6ee", bottom: "#c2e4f7", sun: "#fff7e4", ambient: "#ffffff", alpha: 0, strength: 1 },
  { h: 15.4, top: "#5ea5e4", bottom: "#d0e5f2", sun: "#ffedcc", ambient: "#ffe4b4", alpha: 0.03, strength: 0.95 },
  { h: 16.9, top: "#7a9ed6", bottom: "#ffcb8c", sun: "#ffb86a", ambient: "#ff9c4c", alpha: 0.1, strength: 0.75 },
  { h: 17.9, top: "#454d8a", bottom: "#f2896a", sun: "#ff7a48", ambient: "#b8507a", alpha: 0.15, strength: 0.3 },
  { h: 18.6, top: "#1c2354", bottom: "#4a3d72", sun: "#a9bcff", ambient: "#141a44", alpha: 0.25, strength: 0 },
  { h: 24, top: "#0b1330", bottom: "#1d2b55", sun: "#a9bcff", ambient: "#0a1030", alpha: 0.3, strength: 0 },
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Blends two `#rrggbb` colours. */
export function mixHex(a: string, b: string, t: number): string {
  const x = Number.parseInt(a.slice(1, 7), 16);
  const y = Number.parseInt(b.slice(1, 7), 16);
  const k = clamp01(t);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/** Office hour of day (0 to 24) of an instant, whatever the device's time zone. */
/**
 * The hour the viewer's Plaza theme pins the sky to (lobby-theme.ts), or null for the real office
 * clock. Only this browser's drawing reads it: nothing here reaches the server or other people.
 */
let pinnedHour: number | null = null;
export const setSkyHour = (hour: number | null): void => {
  pinnedHour = hour === null ? null : ((hour % 24) + 24) % 24;
};
export const skyHour = (): number | null => pinnedHour;

export function officeHour(at: Date | number): number {
  const ms = typeof at === "number" ? at : at.getTime();
  const hours = ms / 3_600_000 + OFFICE_UTC_OFFSET;
  return ((hours % 24) + 24) % 24;
}

/** A key that changes every `SKY_BUCKET_MIN` office minutes (and with the weather), for caches. */
export function skyBucket(at: Date | number, weather?: Weather): string {
  const ms = typeof at === "number" ? at : at.getTime();
  const cloud = weather ? Math.round(clamp01(weather.cloud) * 4) : 0;
  const time = pinnedHour === null ? Math.floor(ms / (SKY_BUCKET_MIN * 60_000)) : `h${pinnedHour}`;
  return `${time}:${cloud}${weather?.rain ? "r" : ""}`;
}

function phaseOf(hour: number): SkyPhase {
  if (hour < SUNRISE - 0.4 || hour >= SUNSET + 0.6) return "night";
  if (hour < SUNRISE + 1) return "dawn";
  if (hour < 10.5) return "morning";
  if (hour < 13.5) return "noon";
  if (hour < 16.4) return "afternoon";
  if (hour < SUNSET - 0.3) return "golden";
  return "dusk";
}

/** Night over the office: 0 by day, 1 once the sun is well down. */
export function nightAt(at: Date | number): number {
  const hour = pinnedHour ?? officeHour(at);
  return clamp01(hour < 12 ? (SUNRISE - hour) / 0.5 : (hour - SUNSET) / 0.5);
}

/** The sky at an instant in the office. `weather` (optional) dims the sun and greys the light. */
export function skyAt(at: Date | number, weather?: Weather): Sky {
  const hour = pinnedHour ?? officeHour(at);
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1]!.h <= hour) i++;
  const a = KEYS[i]!;
  const b = KEYS[i + 1]!;
  const t = (hour - a.h) / (b.h - a.h);
  const lerp = (x: number, y: number) => x + (y - x) * t;

  const span = SUNSET - SUNRISE;
  const raw = (hour - SUNRISE) / span;
  const dayT = clamp01(raw);
  // Up to about 77 degrees at noon; below the horizon the same curve keeps going negative.
  const sunAngle = Math.sin(Math.PI * raw) * 1.35 * (raw >= 0 && raw <= 1 ? 1 : 0.3);
  const cloud = clamp01(weather?.cloud ?? 0);
  const rain = clamp01((weather?.rain ?? 0) / 0.15);
  const up = sunAngle > 0;
  // Fades in over the first few degrees above the horizon, so sunrise and sunset never jump.
  const strength = lerp(a.strength, b.strength) * (1 - 0.8 * cloud) * (1 - rain) * clamp01(sunAngle / 0.12);
  const night = clamp01((-sunAngle + 0.02) / 0.25) * (up ? 0 : 1);
  const grey = cloud * 0.5;

  return {
    hour,
    phase: phaseOf(hour),
    sunAngle,
    dayT,
    sunDir: { x: Math.cos(Math.PI * dayT), y: 1 },
    shadowLength: up ? Math.min(3, Math.max(0.3, 1 / Math.tan(Math.max(0.05, sunAngle)))) : 0.3,
    sunColor: mixHex(a.sun, b.sun, t),
    sunStrength: up ? strength : 0,
    ambient: mixHex(mixHex(a.ambient, b.ambient, t), "#7d8696", grey),
    ambientAlpha: lerp(a.alpha, b.alpha) + cloud * 0.06,
    skyTop: mixHex(mixHex(a.top, b.top, t), "#8d97a6", grey * (up ? 1 : 0.3)),
    skyBottom: mixHex(mixHex(a.bottom, b.bottom, t), "#aab2bd", grey * (up ? 1 : 0.3)),
    night,
    isNight: !up && night > 0.5,
    lampsOn: hour < SUNRISE + 0.5 || hour >= SUNSET - 0.6,
    cloud,
    rain,
  };
}
