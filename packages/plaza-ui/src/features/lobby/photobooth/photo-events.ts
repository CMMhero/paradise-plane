import type { LobbyPhotoEvent, LobbyPhotoRefusedEvent, PhotoSessionState } from "@plaza/contracts";

/**
 * The lobby session hands the photo studio's server events over here (one line in
 * `lobby-session.ts`), so the studio's state lives in `booth-store.ts` and the session stays out of
 * it. `snapshot` carries the sessions running when you joined the room.
 */
export type PhotoWire =
  | LobbyPhotoEvent
  | LobbyPhotoRefusedEvent
  | { kind: "snapshot"; photo?: readonly PhotoSessionState[] | undefined; t?: number | undefined };

type Listener = (event: PhotoWire) => void;
const listeners = new Set<Listener>();

/** Called by the lobby session for every photo event and every snapshot. */
export const emitPhotoEvent = (event: PhotoWire): void => {
  for (const listener of listeners) listener(event);
};

export function onPhotoEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
