import type { WatchRefusal, WatchState } from "@plaza/contracts";
import { useSyncExternalStore } from "react";

/**
 * The room's TVs as the server last described them (watch together, lobby-watch.ts), per object id,
 * for the Watch panel, the mini player and the TV drawn in the room. The lobby session feeds it
 * from the snapshot and `watch` events. Each TV keeps the clock offset it was heard with
 * (server time minus this browser's time), so the position can be worked out on this clock.
 *
 * Also holds the docked mini player: which TV it plays and in which room. It closes when the
 * room changes, so walking out never leaves a video playing.
 */

export type HeardWatch = { state: WatchState; offset: number };

const tvs = new Map<string, HeardWatch>();
let refusal: { object: string; reason: WatchRefusal; at: number } | null = null;
let dock: { room: string; object: string } | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** A new room's snapshot: every TV is replaced by what the server says (none: all idle). */
export function setWatches(states: readonly WatchState[] | undefined, t: number | undefined, now: number): void {
  tvs.clear();
  const offset = t === undefined ? 0 : t - now;
  for (const state of states ?? []) if (state.current) tvs.set(state.object, { state, offset });
  notify();
}

/** One TV changed. An idle state (nothing on) removes it. */
export function applyWatchEvent(state: WatchState, t: number, now: number): void {
  if (state.current) tvs.set(state.object, { state, offset: t - now });
  else tvs.delete(state.object);
  notify();
}

export function noteWatchRefusal(object: string, reason: WatchRefusal, now: number): void {
  refusal = { object, reason, at: now };
  notify();
}

export const watchOf = (object: string): HeardWatch | null => tvs.get(object) ?? null;
export const lastWatchRefusal = () => refusal;

/** Everyone who joined a video on any TV of this room, for the 📺 beside them. */
export function isWatching(sub: string): boolean {
  for (const { state } of tvs.values()) if (state.watchers.includes(sub)) return true;
  return false;
}

export const watchDock = () => dock;
export function setWatchDock(next: { room: string; object: string } | null): void {
  if (dock?.room === next?.room && dock?.object === next?.object) return;
  dock = next;
  notify();
}

export function subscribeWatch(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useWatch = (object: string) => useSyncExternalStore(subscribeWatch, () => watchOf(object));
export const useWatchRefusal = () => useSyncExternalStore(subscribeWatch, lastWatchRefusal);
export const useWatchDock = () => useSyncExternalStore(subscribeWatch, watchDock);

/** For tests. */
export function resetWatch(): void {
  tvs.clear();
  refusal = null;
  dock = null;
  notify();
}
