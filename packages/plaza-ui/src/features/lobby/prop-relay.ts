import { heardPanelStation } from "./panel-stations";
import { markShared, noteTouch, TOUCH_ONLY } from "./touch";
import {
  objectById,
  type LobbyFacing,
  type LobbyPropEvent,
  type LobbyRoomDef,
  type RoomObject,
} from "@plaza/contracts";

/**
 * Plays on the room's props, shared (contracts lobby-props.ts). The person who plays runs the
 * effect at once in their browser and sends a `prop` event; everyone else in the room gets it back
 * from the server and replays the same effect here: the same plane flight, the same squeak.
 *
 * world-props.ts registers one replay per prop (by `kind:bind`); lobby-state.ts hands every `prop`
 * event to `replayProp`. Your own plays come back too and are skipped: they already ran.
 */

type Point = { x: number; y: number };

export type PropPlay = {
  object: RoomObject;
  room: LobbyRoomDef;
  /** Who played. */
  sub: string;
  /** What made the outcome (see `LobbyPropRequest`); replays rebuild it as `${sub}:${seed}`. */
  seed: string;
  n: number | undefined;
  /** Where they stood and faced, as the server judged it. */
  from: Point;
  facing: LobbyFacing;
  /** This browser's clock. */
  now: number;
};

export type PropReplay = (play: PropPlay) => void;

const replays = new Map<string, PropReplay>();
const keyOf = (object: Pick<RoomObject, "kind" | "bind">) =>
  object.bind ? `${object.kind}:${object.bind}` : object.kind;

/** Plugs in what others see when someone plays with props of `key` (`prop:duck`). Returns the unplug. */
export function registerPropReplay(key: string, replay: PropReplay): () => void {
  replays.set(key, replay);
  markShared(key);
  return () => {
    if (replays.get(key) === replay) replays.delete(key);
  };
}

/**
 * Replays someone else's play from `event` in `room`. False (nothing drawn) for your own play, an
 * object this room does not have, or a prop with no replay.
 */
export function replayProp(room: LobbyRoomDef, event: LobbyPropEvent, you: string | null, now: number): boolean {
  if (event.sub === you) return false;
  const object = objectById(room, event.object);
  // Someone at the arcade or the keyboard, or only a hand on a thing (panel-stations.ts, touch.ts).
  if (object && heardPanelStation(object, event.sub, event.seed, now)) return true;
  if (object) noteTouch(event.sub, object, now, event.seed === TOUCH_ONLY ? String(event.at) : event.seed);
  if (event.seed === TOUCH_ONLY) return true;
  const replay = object ? replays.get(keyOf(object)) : undefined;
  if (!object || !replay) return false;
  replay({
    object,
    room,
    sub: event.sub,
    seed: event.seed,
    n: event.n,
    from: { x: event.x, y: event.y },
    facing: event.f,
    now,
  });
  return true;
}

/** For tests. */
export const propReplayKeys = (): string[] => [...replays.keys()];
