import { addStroke, type DoodleStroke, type LobbyDoodleState } from "@plaza/contracts";
import { useSyncExternalStore } from "react";

/**
 * The strokes on the room's drawing boards, per object id, for the board panel and the board drawn
 * in the room. The lobby session feeds it from the snapshot and the `doodle` / `doodle_clear`
 * events; the panel adds your own strokes straight away. Each change swaps in a new array, so a
 * component can tell by identity that a board changed.
 */

const EMPTY: readonly DoodleStroke[] = [];
const boards = new Map<string, readonly DoodleStroke[]>();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

export const doodleStrokes = (object: string): readonly DoodleStroke[] => boards.get(object) ?? EMPTY;

/** Adds one stroke to a board (the oldest go first past the cap). */
export function addDoodleStroke(object: string, stroke: DoodleStroke): void {
  const next = [...doodleStrokes(object)];
  addStroke(next, stroke);
  boards.set(object, next);
  notify();
}

export function clearDoodle(object: string): void {
  if (!boards.delete(object)) return;
  notify();
}

/** A new room's snapshot: every board is replaced by what the server says (none: all blank). */
export function setDoodles(states: readonly LobbyDoodleState[] | undefined): void {
  const had = boards.size > 0;
  boards.clear();
  for (const state of states ?? []) {
    const next: DoodleStroke[] = [];
    for (const stroke of state.strokes) addStroke(next, stroke);
    boards.set(state.object, next);
  }
  if (had || (states?.length ?? 0) > 0) notify();
}

export function subscribeDoodles(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The strokes of board `object`, re-rendering when they change. */
export function useDoodleStrokes(object: string): readonly DoodleStroke[] {
  return useSyncExternalStore(subscribeDoodles, () => doodleStrokes(object));
}
