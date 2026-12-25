import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { calm } from "./dock-panel";
import type { WayIn } from "./lobby-session";
import { areNeighbours } from "./room-slide";

/**
 * The fade between two rooms. The canvas keeps the last room's picture until the next room is painted, and
 * painting it takes a moment in which nothing else runs. So the cover goes up first, whatever took you there (a
 * door, the lift, the map, someone you ride on), the new room is painted under it, and it lifts once that room is
 * drawn with you in it. Nothing freezes in view, and nobody pops in.
 */

/** The cover's own fade (the `duration-200` of its class), and a frame. */
export const COVER_MS = 200;
/** Up long enough for the browser to have the fade running by itself: from here on painting does not hold it up. */
export const COVER_HEAD_MS = 60;
/** The room is shown this long after its first frame though you are not in it yet (a slow answer). */
export const COVER_WAIT_MS = 700;
/** A room that never says it was drawn (the tab was hidden, painting failed) is uncovered after this. */
const COVER_MOST_MS = 4_000;

/** What the canvas does with its next frame: nothing yet, paint the room without showing it, or draw. */
export function coverStep(coveredFor: number | null, moving: boolean): "wait" | "prepare" | "draw" {
  // Nothing covers it (the first room of all, a new season's decor): no reason to wait.
  if (coveredFor === null || !moving || coveredFor >= COVER_MS) return "draw";
  return coveredFor >= COVER_HEAD_MS ? "prepare" : "wait";
}

/** How one room gives way to the next on screen. */
export type RoomTransition = "fade" | "slide" | "cut";

/**
 * The one place that chooses the transition for a room change, by what took you there. Whatever it is, the next
 * room is painted before it is shown (`coverStep`, or by the canvas for a "slide"); only a "fade" puts the cover up.
 */
export function roomTransition(change: {
  way: WayIn;
  from: string;
  to: string;
  reducedMotion: boolean;
}): RoomTransition {
  const { way, from, to, reducedMotion } = change;
  // On foot, or taken along through the same door: the next room is right there (room-slide.ts).
  if ((way !== "door" && way !== "moved") || !areNeighbours(from, to)) return "fade";
  return reducedMotion ? "cut" : "slide";
}

export type RoomCover = {
  up: boolean;
  /** What took you to the room on show, or takes you to the next. */
  way: WayIn;
  /** For how long it has been up, ms; null while it is down. */
  coveredFor: () => number | null;
  /** The canvas has drawn this room. */
  onShown: (room: string) => void;
};

export function useRoomCover(room: string, travelling: boolean, way: WayIn): RoomCover {
  // The first room has nothing to be hidden behind: it shows as soon as it is there.
  const [shown, setShown] = useState(room);
  const changing = travelling || shown !== room;
  // Asking at the door it is not known yet where it leads: the cover waits for the next room, or a lift ride.
  const up =
    changing &&
    (shown === room
      ? way !== "door"
      : roomTransition({ way, from: shown, to: room, reducedMotion: calm() }) === "fade");
  const since = useRef<number | null>(null);
  useLayoutEffect(() => {
    since.current = up ? performance.now() : null;
  }, [up]);
  useEffect(() => {
    if (shown === room) return;
    const timer = setTimeout(() => setShown(room), COVER_MOST_MS);
    return () => clearTimeout(timer);
  }, [shown, room]);
  return {
    up,
    way,
    coveredFor: useCallback(() => (since.current === null ? null : performance.now() - since.current), []),
    onShown: useCallback((drawn: string) => setShown(drawn), []),
  };
}
