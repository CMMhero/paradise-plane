import { LOBBY_ROOM_IDS, type LobbyRoomId } from "@plaza/contracts";
import { useSyncExternalStore } from "react";

/**
 * Rooms this browser has been in, for the "new" dot on the map. Kept per account in localStorage
 * (try/catch: private windows and blocked storage just mean every room looks new again). The
 * server counts the real visits for the "visit every room" achievements; this is only the hint.
 */
const key = (sub: string | null) => `plaza-lobby-visited.${sub ?? "anon"}`;

const valid = (value: unknown): LobbyRoomId[] =>
  Array.isArray(value)
    ? value.filter((id): id is LobbyRoomId => (LOBBY_ROOM_IDS as readonly unknown[]).includes(id))
    : [];

export function readVisited(sub: string | null, storage: Pick<Storage, "getItem"> | null = safe()): Set<LobbyRoomId> {
  try {
    return new Set(valid(JSON.parse(storage?.getItem(key(sub)) ?? "[]")));
  } catch {
    return new Set();
  }
}

function safe(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

let cache: { sub: string | null; rooms: ReadonlySet<LobbyRoomId> } = { sub: null, rooms: new Set() };
const listeners = new Set<() => void>();

/** Notes a room as visited. Returns true when it was new. */
export function markVisited(
  sub: string | null,
  room: LobbyRoomId,
  storage: Pick<Storage, "getItem" | "setItem"> | null = safe(),
): boolean {
  const rooms = cache.sub === sub && cache.rooms.size > 0 ? new Set(cache.rooms) : readVisited(sub, storage);
  if (rooms.has(room)) {
    if (cache.sub !== sub) cache = { sub, rooms };
    return false;
  }
  rooms.add(room);
  cache = { sub, rooms };
  try {
    storage?.setItem(key(sub), JSON.stringify([...rooms]));
  } catch {
    // Only a hint.
  }
  for (const listener of listeners) listener();
  return true;
}

/** Loads an account's set into the cache (call when the account is known). */
export function loadVisited(sub: string | null): void {
  if (cache.sub === sub && cache.rooms.size > 0) return;
  cache = { sub, rooms: readVisited(sub) };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const empty: ReadonlySet<LobbyRoomId> = new Set();
export const useVisitedRooms = (): ReadonlySet<LobbyRoomId> =>
  useSyncExternalStore(
    subscribe,
    () => cache.rooms,
    () => empty,
  );

/** For tests. */
export const resetVisited = () => {
  cache = { sub: null, rooms: new Set() };
};
