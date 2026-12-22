import type { LobbyRoomId } from "@plaza/contracts";
import type { Point } from "./lobby-state";

/** Where you stood: the room and the spot in it. */
export type Place = { room: LobbyRoomId; pos: Point };

/**
 * The place /back returns to: the spot you stood before your last jump (the room picker, a map walk, /tp or
 * /room). Going back swaps it with where you are, so /back twice returns to where you started.
 */
export function createPreviousPlace() {
  let previous: Place | null = null;
  return {
    /** Call just before a jump, with where you stand now. Null (not in a room yet) is ignored. */
    remember(here: Place | null): void {
      if (here) previous = { room: here.room, pos: { ...here.pos } };
    },
    /** The place to go back to, swapped with `here`; null when nothing was remembered. */
    back(here: Place | null): Place | null {
      const target = previous;
      if (!target) return null;
      previous = here ? { room: here.room, pos: { ...here.pos } } : null;
      return target;
    },
    peek: (): Place | null => previous,
  };
}
