import { AVATAR_RADIUS, doorAt, INTERACT_RANGE, type LobbyRoomDef } from "@plaza/contracts";
import { lobbyTitle } from "../../components/cosmetics/name-style-canvas";
import { seatAt, type Point } from "./lobby-state";

/** A character as hit tests see it: feet at `pos`, in room units. */
export type Placed = {
  sub: string;
  pos: Point;
  /** Behind a closed door (stations.ts `veiled`): nobody can tap them. */
  veiled?: boolean;
};

/** The hit circle around a character's body, in room units: centred a radius above the feet, like `personAt`. */
export const HIT_RADIUS = AVATAR_RADIUS * 1.8;
/** A fingertip never gets a target smaller than this, in CSS pixels, however far you zoom out. */
export const MIN_HIT_PX = 22;

/**
 * The name tag drawn over each head (see `drawTag`), in CSS pixels: it keeps its screen size at
 * any zoom. The half width is a short name's; the body circle already covers the middle.
 */
export const TAG_HALF_PX = 44;
export const TAG_HEIGHT_PX = 18;
/** The extra line a title adds to the tag. */
const TITLE_HEIGHT_PX = 11;
/** The tag's band above the feet, in avatar radii: low enough for a seated tag, high enough for a standing one. */
const TAG_BOTTOM_R = 1.75;
const TAG_TOP_R = 2.17;

/** Whether `p` (room units) lands on the name tag of someone standing or sitting at `pos`. */
function onTag({ sub, pos }: Placed, p: Point, scale: number): boolean {
  const unit = 1 / Math.max(scale, 0.01);
  if (Math.abs(p.x - pos.x) > TAG_HALF_PX * unit) return false;
  const bottom = pos.y - AVATAR_RADIUS * TAG_BOTTOM_R;
  const top = pos.y - AVATAR_RADIUS * TAG_TOP_R - (TAG_HEIGHT_PX + (lobbyTitle(sub) ? TITLE_HEIGHT_PX : 0)) * unit;
  return p.y >= top && p.y <= bottom;
}

/** The one drawn in front (feet lowest on screen) of those `hits` accepts, or null. */
function frontmost(people: readonly Placed[], except: string | null, hits: (person: Placed) => boolean): string | null {
  let best: Placed | null = null;
  for (const person of people) {
    if (person.sub === except || !hits(person)) continue;
    if (!best || person.pos.y > best.pos.y) best = person;
  }
  return best?.sub ?? null;
}

/**
 * The person drawn under `p` (room units), or null: their name tag or their body. Tags are drawn
 * over every body, so a tag wins first; otherwise characters are drawn back to front by their
 * feet's y, and the one in front (largest y) wins when circles overlap. `except` (you) never
 * counts. `scale` is the camera's CSS pixels per room unit, so the target keeps a fingertip's size.
 */
export function personHit(people: readonly Placed[], p: Point, except: string | null, scale = 1): string | null {
  const radius = Math.max(HIT_RADIUS, MIN_HIT_PX / Math.max(scale, 0.01));
  return (
    frontmost(people, except, (person) => onTag(person, p, scale)) ??
    frontmost(people, except, (person) => Math.hypot(person.pos.x - p.x, person.pos.y - AVATAR_RADIUS - p.y) <= radius)
  );
}

/** Close enough for hands to meet: the rest is a slide together (together.ts). */
const TOUCH_SLACK = 26;

/**
 * Where to walk so a wave, high five or pat reaches `them`: null when you already stand close
 * enough, otherwise a point on the line between you, half the reach short of them. Used only once
 * you pick one of those actions; tapping someone never walks you anywhere. `touch` is how far apart
 * the two end up for something that needs hands to meet.
 */
export function approachPoint(me: Point, them: Point, touch: number | null = null): Point | null {
  const gap = Math.hypot(them.x - me.x, them.y - me.y);
  // Something hands on (a hug, a fist bump): right beside them, on the side you come from.
  if (touch !== null) {
    if (gap <= touch + TOUCH_SLACK) return null;
    return { x: them.x + (me.x < them.x ? -1 : 1) * (touch + 4), y: them.y };
  }
  if (gap <= INTERACT_RANGE * 0.8) return null;
  const stop = (gap - INTERACT_RANGE * 0.5) / gap;
  return { x: me.x + (them.x - me.x) * stop, y: me.y + (them.y - me.y) * stop };
}

/** What a tap on the room does: open someone's card, walk to a free seat and sit, or walk to a spot. */
export type TapTarget =
  | { kind: "person"; sub: string }
  | { kind: "seat"; seat: string; at: Point }
  | { kind: "walk"; at: Point };

/**
 * Reads a tap at `p` (room units). A person, by body or name tag, beats everything else: tapping
 * someone standing on a seat or a door opens their card and walks you nowhere. Then a free seat,
 * then a door (walk into it), then the spot itself.
 */
export function tapTarget(
  room: LobbyRoomDef,
  people: readonly Placed[],
  p: Point,
  you: string | null,
  scale: number,
  taken: ReadonlySet<string>,
): TapTarget {
  const sub = personHit(people, p, you, scale);
  if (sub) return { kind: "person", sub };
  const seat = seatAt(room, p);
  if (seat && !taken.has(seat.id)) return { kind: "seat", seat: seat.id, at: { x: seat.x, y: seat.y } };
  // A tap on a door (or on its frame in the wall) walks into it.
  const door = doorAt(room, p, 40);
  return { kind: "walk", at: door ? { x: door.x + door.w / 2, y: door.y + door.h / 2 } : p };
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
