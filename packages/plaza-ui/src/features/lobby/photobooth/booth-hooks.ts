import { objectById, PHOTO_BOOTH_OBJECT, roomById } from "@plaza/contracts";
import { useEffect, useSyncExternalStore } from "react";
import { lobbySession } from "../use-lobby-session";
import { createBoothStore, type BoothStore } from "./booth-store";
import { onPhotoEvent } from "./photo-events";
import { loadMuted, playBoothSound, saveMuted } from "./sound";

let store: BoothStore | null = null;
let off: (() => void) | null = null;

/** The tab's one studio store, wired to the lobby session. */
export function boothStore(): BoothStore {
  if (store) return store;
  const session = lobbySession();
  store = createBoothStore({
    send: (request) => session.publish(request),
    now: () => Date.now(),
    self: () => {
      const self = session.state.current.self;
      const you = session.state.current.you;
      return self && you ? { sub: you, x: self.pos.x, y: self.pos.y } : null;
    },
    booth: () => {
      const room = roomById(session.getView().room);
      return objectById(room, PHOTO_BOOTH_OBJECT);
    },
    person: (sub) => {
      const person = session.getView().people.find((p) => p.sub === sub);
      return person ? { avatar: person.avatar, initials: person.initials, name: person.name } : null;
    },
    roomName: () => roomById(session.getView().room).name,
    walk: (point, dt) => session.walk({ tx: point.x, ty: point.y }, dt),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    sound: playBoothSound,
    loadMuted,
    saveMuted,
  });
  off = onPhotoEvent((event) => store?.handle(event));
  return store;
}

/** For tests and hot reload. */
export function resetBoothStore(): void {
  off?.();
  store?.dispose();
  store = off = null;
}

export function useBooth() {
  const current = boothStore();
  const view = useSyncExternalStore(current.subscribe, current.getView, current.getView);
  return { view, store: current };
}

/** Keeps the studio listening while the lobby is open, so invitations reach you without the panel. */
export function useBoothListener(): void {
  useEffect(() => {
    boothStore();
  }, []);
}
