import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { calm } from "./dock-panel";
import type { WayIn } from "./lobby-session";
import { areNeighbours } from "./room-slide";

/**
 * The fade between two rooms. The canvas keeps the last room's picture until the next room is painted, and
 * painting it takes a moment in which nothing else runs. So the cover goes up first, whatever took you there (a
 * door, the lift, the map, someone you ride on), the new room is painted under it, and it lifts once that room is
 * drawn with you in it. Nothing freezes in view, and nobody pops in.
 */

/** A cover that is still not up after this (its fade is 200 ms, the `duration-200` of its class) is not waited for. */
export const COVER_LATE_MS = 1_000;
/** Up long enough for the browser to have the fade running by itself: from here on painting does not hold it up. */
export const COVER_HEAD_MS = 60;
/** The room is shown this long after its first frame though you are not in it yet (a slow answer). */
export const COVER_WAIT_MS = 700;
/** A room that never says it was drawn (the tab was hidden, painting failed) is uncovered after this. */
const COVER_MOST_MS = 4_000;

/** The cover as the canvas sees it: for how long it has been asked for, ms, and how much of the room it hides, 0 to 1. */
export type Covered = { ms: number; opacity: number };

/** What the canvas does with its next frame: nothing yet, paint the room without showing it, or draw. */
export function coverStep(covered: Covered | null, moving: boolean): "wait" | "prepare" | "draw" {
  // Nothing covers it (the first room of all, a new season's decor): no reason to wait.
  if (covered === null || !moving) return "draw";
  // By what is on screen, not by the clock: on a busy machine the fade starts late, and a room drawn after 200 ms
  // flashed up through a cover that was still half clear. The clock is only for a fade that never runs.
  if (covered.opacity >= 0.99 || covered.ms >= COVER_LATE_MS) return "draw";
  return covered.opacity > 0 && covered.ms >= COVER_HEAD_MS ? "prepare" : "wait";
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
  /** The cover's element. */
  ref: RefObject<HTMLDivElement>;
  /** How far the cover is up; null while it is down. */
  covered: () => Covered | null;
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
  const ref = useRef<HTMLDivElement>(null);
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
    ref,
    covered: useCallback(() => {
      if (since.current === null) return null;
      const opacity = ref.current ? Number(getComputedStyle(ref.current).opacity) : 1;
      return { ms: performance.now() - since.current, opacity };
    }, []),
    onShown: useCallback((drawn: string) => setShown(drawn), []),
  };
}
