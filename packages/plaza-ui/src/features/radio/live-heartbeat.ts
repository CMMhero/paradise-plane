import { isLiveStationKey, LIVE_HEARTBEAT_MS } from "@plaza/contracts";
import { sendLiveHeartbeat } from "./radio-api";
import { isJoinedState, radioPlayer, type PlayerState } from "./radio-player";

/**
 * Tells the server who listens to a 24/7 station. Those stations play straight from their source,
 * so the server never sees the stream; instead, while the player is in one (connecting, playing
 * reconnecting, or paused with the stream still held), this sends "still listening" every `LIVE_HEARTBEAT_MS`, and "stopped" when the
 * player leaves it. A missed "stopped" (a closed tab) runs out on the server after `LIVE_LEASE_MS`.
 *
 * It watches the shared player from outside, so the player itself stays as it is.
 */

type Player = { subscribe(listener: () => void): () => void; snapshot(): PlayerState };

export type HeartbeatDeps = {
  player: Player;
  send: (key: string, on: boolean) => Promise<unknown>;
  setInterval: (run: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
};

/** The 24/7 station the player is in, or null. Same rule as "joined" on the room pages. */
export function liveStationIn(state: PlayerState): string | null {
  // A paused listener whose stream is still held keeps counting (no flapping of the listener list);
  // once the held stream is dropped (see `PAUSE_DROP_MS`) they leave, and play joins again.
  return isJoinedState(state) && state.station !== null && isLiveStationKey(state.station) ? state.station : null;
}

/** Starts watching. Returns the function that stops (and says "stopped" for a station still on). */
export function watchLiveListening(deps: HeartbeatDeps): () => void {
  let current: string | null = null;
  let timer: unknown = null;
  const quiet = (promise: Promise<unknown>) => void promise.catch(() => {});

  const switchTo = (next: string | null) => {
    if (next === current) return;
    if (timer !== null) deps.clearInterval(timer);
    timer = null;
    if (current !== null) quiet(deps.send(current, false));
    current = next;
    if (next === null) return;
    quiet(deps.send(next, true));
    timer = deps.setInterval(() => quiet(deps.send(next, true)), LIVE_HEARTBEAT_MS);
  };

  const unsubscribe = deps.player.subscribe(() => switchTo(liveStationIn(deps.player.snapshot())));
  switchTo(liveStationIn(deps.player.snapshot()));
  return () => {
    unsubscribe();
    switchTo(null);
  };
}

let started = false;

/**
 * Watches the page's one player, once per page, however many Plaza roots mount (the header
 * button and the app each have one). Safe to call from render paths.
 */
export function ensureLiveHeartbeat() {
  if (started || typeof window === "undefined") return;
  started = true;
  watchLiveListening({
    player: radioPlayer,
    send: sendLiveHeartbeat,
    setInterval: (run, ms) => setInterval(run, ms),
    clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
  });
}
