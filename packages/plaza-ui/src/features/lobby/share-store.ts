import type { LobbyShareSignalEvent, ShareRefusal, ShareState } from "@plaza/contracts";
import { useSyncExternalStore } from "react";

/**
 * The meeting room's screen share as the server last described it (lobby-share.ts), per meeting
 * screen, plus who "you" are in this room. The lobby session feeds it from the snapshot and
 * `share` events; `share_signal` parts go to whoever listens (the share controller, share.ts).
 * Also holds the docked mini player, like the Watch dock: it belongs to one room.
 *
 * A new room's snapshot replaces everything, so walking out of the meeting room leaves no share
 * here and the controller tears its connections down.
 */

export type HeardShare = { state: ShareState; offset: number };

const shares = new Map<string, HeardShare>();
let room: string | null = null;
let you: string | null = null;
let refusal: { object: string; reason: ShareRefusal; at: number } | null = null;
let dock: { room: string; object: string } | null = null;
const listeners = new Set<() => void>();
const signalListeners = new Set<(event: LobbyShareSignalEvent) => void>();
const notify = () => listeners.forEach((listener) => listener());

/** A room's snapshot: every share is replaced by what the server says. */
export function setShares(
  states: readonly ShareState[] | undefined,
  context: { room: string; you: string | null; t: number | undefined; now: number },
): void {
  shares.clear();
  room = context.room;
  you = context.you;
  const offset = context.t === undefined ? 0 : context.t - context.now;
  for (const state of states ?? []) if (state.sid) shares.set(state.object, { state, offset });
  notify();
}

/** One meeting screen changed. An idle state removes it. */
export function applyShareEvent(state: ShareState, t: number, now: number): void {
  if (state.sid) shares.set(state.object, { state, offset: t - now });
  else shares.delete(state.object);
  notify();
}

export function noteShareRefusal(object: string, reason: ShareRefusal, now: number): void {
  refusal = { object, reason, at: now };
  notify();
}

export function deliverShareSignal(event: LobbyShareSignalEvent): void {
  for (const listener of signalListeners) listener(event);
}
export function onShareSignal(listener: (event: LobbyShareSignalEvent) => void): () => void {
  signalListeners.add(listener);
  return () => signalListeners.delete(listener);
}

export const shareOf = (object: string): HeardShare | null => shares.get(object) ?? null;
export const shareRoom = () => room;
export const shareYou = () => you;
export const lastShareRefusal = () => refusal;
export const allShares = (): HeardShare[] => [...shares.values()];

/** Whether `sub` presents in this room, for the 🖥️ above them. */
export function isPresenting(sub: string): boolean {
  for (const { state } of shares.values()) if (state.presenter === sub) return true;
  return false;
}

export const shareDock = () => dock;
export function setShareDock(next: { room: string; object: string } | null): void {
  if (dock?.room === next?.room && dock?.object === next?.object) return;
  dock = next;
  notify();
}

export function subscribeShare(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useShare = (object: string) => useSyncExternalStore(subscribeShare, () => shareOf(object));
export const useShareRefusal = () => useSyncExternalStore(subscribeShare, lastShareRefusal);
export const useShareDock = () => useSyncExternalStore(subscribeShare, shareDock);

/** For tests. */
export function resetShareStore(): void {
  shares.clear();
  room = null;
  you = null;
  refusal = null;
  dock = null;
  notify();
}
