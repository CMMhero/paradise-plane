import { CLEAR_WEATHER, type OfficeWeather } from "@plaza/contracts";
import { hashSeed, rand } from "./pets";

/**
 * The weather as the canvas sees it: pure numbers for the moving layer (world-ambient.ts), the
 * window sky (sky.ts takes `cloudCover`) and the critters. The time of day lives in sky.ts. `useOfficeWeather` (use-office-weather.ts) feeds the current
 * weather in with `setWeather`; the canvas reads it each frame with `currentWeather`, so the draw
 * calls need no new props.
 *
 * Everything here is a function of the clock and the weather, so every screen shows the same
 * lightning at the same moment without any traffic.
 */

let current: OfficeWeather = CLEAR_WEATHER;
/** The weather the viewer's Plaza theme shows instead (lobby-theme.ts); null shows the real feed. */
let themed: OfficeWeather | null = null;
export const setWeather = (next: OfficeWeather): void => {
  current = next;
};
export const setThemeWeather = (next: OfficeWeather | null): void => {
  themed = next;
};
/** The real weather over the office, whatever the viewer's theme shows: for what everybody has to agree on. */
export const officeWeather = (): OfficeWeather => current;
export const currentWeather = (): OfficeWeather => themed ?? current;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How much rain falls, 0 to 1 (drizzle stays light, a storm pours). */
export function rainAmount(w: OfficeWeather): number {
  switch (w.kind) {
    case "drizzle":
      return 0.15 + w.intensity * 0.25;
    case "rain":
      return 0.35 + w.intensity * 0.5;
    case "storm":
      return 0.6 + w.intensity * 0.4;
    default:
      return 0;
  }
}

/** How much of the sky clouds cover, 0 to 1: dims the sun through the windows and the light shafts. */
export function cloudCover(w: OfficeWeather): number {
  if (w.cloudCover !== undefined) return Math.max(w.cloudCover, w.kind === "storm" ? 0.9 : 0);
  switch (w.kind) {
    case "clear":
      return 0;
    case "clouds":
      return 0.25 + w.intensity * 0.5;
    case "fog":
      return 0.5 + w.intensity * 0.3;
    case "drizzle":
      return 0.55 + w.intensity * 0.2;
    case "rain":
      return 0.7 + w.intensity * 0.2;
    case "storm":
      return 0.9 + w.intensity * 0.1;
  }
}

/** Fog thickness outdoors, 0 to 1. */
export const fogAmount = (w: OfficeWeather): number => (w.kind === "fog" ? 0.3 + w.intensity * 0.5 : 0);

/** Sideways slant of rain and the lean of plants: 0 still air, 1 a gale (60 km/h and up). */
export const windLean = (w: OfficeWeather): number => clamp01(w.windKph / 60);

/** Birds, butterflies and bees take shelter (are not drawn) once the rain is more than a drizzle. */
export const critterShelter = (w: OfficeWeather): boolean => rainAmount(w) > 0.3;

// ---------------------------------------------------------------------------------------------
// Lightning

const FLASH_SEED = hashSeed("plaza-lightning");
/** At most one flash in each slot this long (photosensitivity: no rapid strobing). */
export const FLASH_SLOT_MS = 8_000;
const FLASH_RISE_MS = 140;
const FLASH_FADE_MS = 1_100;
/** The brightest a flash gets, as the alpha of the white wash. Kept soft. */
export const FLASH_PEAK = 0.32;

/**
 * How bright a lightning flash is at `now`, 0 to 1. Only in a storm, never with reduced motion.
 * Each 8 s slot holds at most one flash, at a time drawn from the clock (the same on every screen):
 * a soft rise and a slow fade, over in about 1.2 s, never repeating within the slot.
 */
export function lightningLevel(now: number, w: OfficeWeather, still: boolean): number {
  if (still || w.kind !== "storm") return 0;
  const slot = Math.floor(now / FLASH_SLOT_MS);
  if (rand(FLASH_SEED, slot, 1) > 0.35 + w.intensity * 0.45) return 0;
  const at = rand(FLASH_SEED, slot, 2) * (FLASH_SLOT_MS - FLASH_RISE_MS - FLASH_FADE_MS);
  const age = now - slot * FLASH_SLOT_MS - at;
  if (age < 0 || age > FLASH_RISE_MS + FLASH_FADE_MS) return 0;
  if (age < FLASH_RISE_MS) return age / FLASH_RISE_MS;
  const k = 1 - (age - FLASH_RISE_MS) / FLASH_FADE_MS;
  return k * k;
}
