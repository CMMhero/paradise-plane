import { doorSide, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";

/**
 * Wall slots: where a thing can hang on a room's top wall without covering another. Pure, and
 * independent of the painters (so any of them can import it without a cycle).
 *
 * The wall audit (wall-items.test.ts) checks every room's wall for overlaps from what the painters
 * really paint; this file is what keeps the generated pieces (windows, AC cassettes, the rest area's
 * stars) clear of the hand-placed ones in the first place.
 */

export type Span = readonly [from: number, to: number];
export type WallBox = { x: number; y: number; w: number; h: number };

/** How far the lift's painted frame reaches past its object box (room-art-world.ts `lift`): the frame left, the call button right. */
export const LIFT_REACH = { left: 10, right: 22, top: 4 } as const;

/** What an object really covers on the wall: its box, and for a lift its frame and call button. */
export function objectReach(object: Pick<RoomObject, "kind" | "x" | "y" | "w" | "h">): WallBox {
  if (object.kind !== "lift") return { x: object.x, y: object.y, w: object.w, h: object.h };
  return {
    x: object.x - LIFT_REACH.left,
    y: object.y - LIFT_REACH.top,
    w: object.w + LIFT_REACH.left + LIFT_REACH.right,
    h: object.h + LIFT_REACH.top,
  };
}

/** A top door's frame (room-art.ts `topDoor`): 10 past the opening each side, up to 96 above the floor line. */
export function topDoorFrames(room: LobbyRoomDef): WallBox[] {
  const wallBottom = room.walk.minY - 26;
  return room.doors
    .filter((door) => doorSide(room, door) === "top")
    .map((door) =>
      // A fire door is a narrow leaf with its sign over it (stairs-art.ts).
      door.kind === "fire"
        ? { x: door.x - 3, y: wallBottom - 96, w: door.w + 6, h: 96 }
        : { x: door.x - 10, y: wallBottom - 96, w: door.w + 20, h: 96 },
    );
}

/** Everything hung on or standing against the top wall from the room's data: objects above the floor line and top doors. */
export function wallBoxes(room: LobbyRoomDef): WallBox[] {
  const wallBottom = room.walk.minY - 26;
  return [...room.objects.filter((object) => object.y < wallBottom).map(objectReach), ...topDoorFrames(room)];
}

/** The x spans of `boxes` that reach into the band `y0..y1`. */
export const spansIn = (boxes: readonly WallBox[], y0: number, y1: number): Span[] =>
  boxes.filter((b) => b.y < y1 && b.y + b.h > y0).map((b): Span => [b.x, b.x + b.w]);

/** Whether `from..to` keeps `gap` clear of every taken span. */
export const spanFree = (from: number, to: number, taken: readonly Span[], gap = 0): boolean =>
  !taken.some(([a, b]) => to + gap > a && from - gap < b);

/**
 * The left edge of a `width` slot on `wall` nearest to centring on `prefer`, `gap` clear of every
 * taken span; null when no slot fits. Ties go left.
 */
export function slotNear(prefer: number, width: number, wall: Span, taken: readonly Span[], gap = 8): number | null {
  const [lo, hi] = [wall[0], wall[1] - width];
  if (hi < lo) return null;
  // Candidates: the preferred spot, and every edge where a free stretch starts or ends.
  const want = Math.min(hi, Math.max(lo, prefer - width / 2));
  const candidates = [want];
  for (const [a, b] of taken) candidates.push(a - gap - width, b + gap);
  let best: number | null = null;
  for (const x of candidates) {
    if (x < lo || x > hi || !spanFree(x, x + width, taken, gap)) continue;
    if (best === null || Math.abs(x - want) < Math.abs(best - want)) best = x;
  }
  return best;
}

/**
 * Places `widths` on `wall` near their preferred centres, one at a time left to right, each clear
 * of the taken spans and of the ones already placed. Returns the left edges (null where none fits).
 */
export function placeOnWall(
  wall: Span,
  taken: readonly Span[],
  items: readonly { prefer: number; width: number }[],
  gap = 8,
): (number | null)[] {
  const used: Span[] = [...taken];
  const order = items.map((item, i) => ({ ...item, i })).sort((a, b) => a.prefer - b.prefer);
  const out: (number | null)[] = items.map(() => null);
  for (const item of order) {
    const x = slotNear(item.prefer, item.width, wall, used, gap);
    out[item.i] = x;
    if (x !== null) used.push([x, x + item.width]);
  }
  return out;
}
