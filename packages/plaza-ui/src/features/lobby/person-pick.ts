import { AVATAR_RADIUS } from "@plaza/contracts";
import type { Point } from "./lobby-state";

/** A character as hit tests see it: feet at `pos`, in room units. */
export type Placed = { sub: string; pos: Point };

/** The hit circle around a character's body, in room units: centred a radius above the feet, like `personAt`. */
export const HIT_RADIUS = AVATAR_RADIUS * 1.8;
/** A fingertip never gets a target smaller than this, in CSS pixels, however far you zoom out. */
export const MIN_HIT_PX = 22;

/**
 * The person drawn under `p` (room units), or null. Characters are drawn back to front by their
 * feet's y, so the one in front (largest y) wins when circles overlap. `except` (you) never counts.
 * `scale` is the camera's CSS pixels per room unit, so the target keeps a fingertip's size.
 */
export function personHit(people: readonly Placed[], p: Point, except: string | null, scale = 1): string | null {
  const radius = Math.max(HIT_RADIUS, MIN_HIT_PX / Math.max(scale, 0.01));
  let best: Placed | null = null;
  for (const person of people) {
    if (person.sub === except) continue;
    const d = Math.hypot(person.pos.x - p.x, person.pos.y - AVATAR_RADIUS - p.y);
    if (d > radius) continue;
    if (!best || person.pos.y > best.pos.y) best = person;
  }
  return best?.sub ?? null;
}

/** A tap that moved less than this many CSS pixels is a tap; more is a drag and picks nothing. */
export const TAP_SLOP = 10;

export const isTap = (start: Point, end: Point) => Math.hypot(end.x - start.x, end.y - start.y) <= TAP_SLOP;

/**
 * Where a card of `size` goes for a person whose head is at `anchor`, all in stage CSS pixels:
 * centred above the head when it fits, below the feet when it does not, and always clamped inside
 * the stage with `margin` to spare. `bottomInset` keeps it off the action bar.
 */
export function placeCard(
  anchor: Point,
  size: { width: number; height: number },
  stage: { width: number; height: number },
  {
    margin = 8,
    gap = 12,
    bottomInset = 0,
    below = 48,
  }: { margin?: number; gap?: number; bottomInset?: number; below?: number } = {},
): { left: number; top: number; above: boolean } {
  const maxLeft = Math.max(margin, stage.width - size.width - margin);
  const maxTop = Math.max(margin, stage.height - bottomInset - size.height - margin);
  const left = Math.min(maxLeft, Math.max(margin, anchor.x - size.width / 2));
  const aboveTop = anchor.y - gap - size.height;
  if (aboveTop >= margin) return { left, top: Math.min(maxTop, aboveTop), above: true };
  const belowTop = anchor.y + below;
  return { left, top: Math.min(maxTop, Math.max(margin, belowTop)), above: false };
}
