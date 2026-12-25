import type { OfficeWeather } from "@plaza/contracts";
import { clamp01, noise1, smoothstep } from "./procedural";
import { rainAmount, windLean } from "./weather";

/**
 * One wind for the whole lobby. Gusts travel: a front rolls over the garden from left to right, and what stands
 * further along bows later. Leaves, grass, cloth and drifting things all ask here, so they agree. It is a
 * function of the clock, the place and the weather, the same on every screen.
 */

/** How far a gust's front gets in a second, room units, and how long the swell behind it is. */
export const GUST_SPEED = 150;
const GUST_LENGTH = 520;

/** How hard the air moves here, 0 (still) to about 1 (a storm): the weather outdoors, a draft indoors. */
export function windForce(w: OfficeWeather, outdoor: boolean): number {
  const weather = clamp01(windLean(w) + rainAmount(w) * 0.25 + (w.kind === "storm" ? 0.2 : 0));
  return outdoor ? 0.38 + weather * 0.62 : 0.05 + weather * 0.05;
}

const swell = (along: number): number =>
  smoothstep(clamp01((noise1(along / GUST_LENGTH, 17) * 0.5 + 0.5 - 0.38) / 0.45));
/** An hour of travel fits well inside the noise's precision. */
const front = (now: number) => ((now / 1_000) % 3_600) * GUST_SPEED;

/** The gusts over what is in sight, worked out once a frame every `STEP` units: a whole lawn asks for them. */
const STEP = 32;
const row = new Float32Array(200);
let rowAt = -1;
let rowFrom = 0;
let rowTo = 0;
export function gustsInView(v: { x0: number; y0: number; x1: number; y1: number }, now: number): void {
  rowAt = now;
  rowFrom = v.x0 + v.y0 * 0.35 - 180;
  const n = Math.min(row.length, Math.ceil((v.x1 + v.y1 * 0.35 + 180 - rowFrom) / STEP) + 2);
  rowTo = rowFrom + (n - 1) * STEP;
  const f = front(now);
  for (let i = 0; i < n; i++) row[i] = swell(f - rowFrom - i * STEP);
}

/** The gust over (`x`, `y`) at `now`, 0 to 1: quiet most of the time, then a swell that rises, passes and goes. */
export function gustAt(x: number, y: number, now: number): number {
  const at = x + y * 0.35;
  if (now !== rowAt || at < rowFrom || at >= rowTo) return swell(front(now) - at);
  const k = (at - rowFrom) / STEP;
  const i = k | 0;
  return row[i]! + (row[i + 1]! - row[i]!) * (k - i);
}

/**
 * The lean of something rooted at (`x`, `y`), in radians, positive to the right: bowing with the gust and
 * trembling in it. `force` is `windForce`.
 */
export function windAt(x: number, y: number, now: number, force: number): number {
  const gust = gustAt(x, y, now);
  const tremble = Math.sin(now / 230 + x * 0.05 + y * 0.03) * 0.35 + Math.sin(now / 131 + x * 0.09) * 0.2;
  return force * (0.05 + gust * (0.26 + 0.07 * tremble));
}
