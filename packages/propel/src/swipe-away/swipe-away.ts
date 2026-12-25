/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: buang pemberitahuan dengan usapan
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * The sums behind "swipe a notification away" (use-swipe-away.ts): which way a drag goes, how the card
 * follows it, and whether letting go throws it out or lets it spring back. Plaza has the same file in
 * plaza-ui src/lib; change both.
 */
export type SwipeWay = "up" | "down" | "left" | "right";
export type SwipeAxis = "x" | "y";

/** A press that moves less than this is a click. */
export const SLOP_PX = 6;
/** Let go beyond this part of the card, or this far, and it leaves without a throw. */
const FAR_PART = 0.4;
const FAR_PX = 96;
/** px per ms: a flick. It counts only after a few pixels, so a shaky click is never a throw. */
const FLICK = 0.45;
const FLICK_PX = 10;
/** Speed taken back at the last moment means "no". */
const BACK = -0.15;

export const axisOfWay = (way: SwipeWay): SwipeAxis => (way === "left" || way === "right" ? "x" : "y");
export const signOfWay = (way: SwipeWay): 1 | -1 => (way === "right" || way === "down" ? 1 : -1);

const wayOf = (axis: SwipeAxis, along: number): SwipeWay =>
  axis === "x" ? (along < 0 ? "left" : "right") : along < 0 ? "up" : "down";

/** The way a drag goes once it is more than a click: `null` before that, `"none"` when the card does not move so. */
export function swipeAxis(dx: number, dy: number, ways: readonly SwipeWay[]): SwipeAxis | "none" | null {
  if (Math.hypot(dx, dy) < SLOP_PX) return null;
  const axis: SwipeAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
  return ways.some((way) => axisOfWay(way) === axis) ? axis : "none";
}

/** Where the card is for a pointer this far along: under the finger, or on a rubber band the wrong way. */
export function followed(axis: SwipeAxis, along: number, ways: readonly SwipeWay[]): number {
  if (ways.includes(wayOf(axis, along))) return along;
  return Math.sign(along) * 28 * (1 - 1 / (1 + Math.abs(along) / 60));
}

/** What letting go does: the way it flies out, or `null` for back to its place. `speed` in px per ms, signed. */
export function thrown(
  axis: SwipeAxis,
  along: number,
  speed: number,
  size: number,
  ways: readonly SwipeWay[]
): SwipeWay | null {
  const way = wayOf(axis, along);
  if (!ways.includes(way)) return null;
  const outward = speed * signOfWay(way);
  if (outward < BACK) return null;
  const far = Math.abs(along);
  if (far >= Math.min(FAR_PX, size * FAR_PART)) return way;
  return outward >= FLICK && far >= FLICK_PX ? way : null;
}

/** How long the flight takes at the speed it was thrown with, inside sensible limits. */
export const flightMs = (distance: number, speed: number): number =>
  Math.round(Math.min(280, Math.max(110, distance / Math.max(Math.abs(speed), 0.9))));

/** One frame of the way back, in ms. */
export const SPRING_STEP_MS = 16;

/** The way back to 0 on a soft spring that keeps the speed of the hand, one value per `SPRING_STEP_MS`. */
export function springBack(from: number, speed: number): number[] {
  const decay = 0.016;
  const swing = 0.012;
  const pull = (speed + decay * from) / swing;
  const path = [from];
  for (let t = SPRING_STEP_MS; t < 600; t += SPRING_STEP_MS) {
    const x = Math.exp(-decay * t) * (from * Math.cos(swing * t) + pull * Math.sin(swing * t));
    path.push(x);
    if (Math.abs(x) < 0.3 && Math.abs(path[path.length - 2]!) < 0.3) break;
  }
  path.push(0);
  return path;
}

/** Notifications that share a place, for "Clear all": each adds how it goes away while it is up. */
export function createAwayStack() {
  const cards = new Set<() => void>();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  return {
    add(away: () => void): () => void {
      cards.add(away);
      tell();
      return () => {
        cards.delete(away);
        tell();
      };
    },
    /** One after the other, the newest first. */
    clear(stepMs = 45) {
      const last = cards.size - 1;
      [...cards].forEach((away, i) => (i === last || stepMs === 0 ? away() : setTimeout(away, (last - i) * stepMs)));
    },
    count: () => cards.size,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
export type AwayStack = ReturnType<typeof createAwayStack>;

/** From this many on, "Clear all" shows. */
export const CLEAR_ALL_FROM = 3;
