import { useEffect, useRef, useSyncExternalStore } from "react";
import { holdRealtime } from "../../lib/realtime-context";
import { fetchLobbyMe, saveAvatar, saveLobbySettings } from "./lobby-api";
import {
  createLobbySession,
  type Holder,
  type LobbySession,
  type SessionEvent,
  type SessionView,
} from "./lobby-session";
import { createActivityTracker } from "./presence-activity";

let session: LobbySession | null = null;

/** The tab's one lobby session, created on first use. */
export function lobbySession(): LobbySession {
  session ??= createLobbySession({
    holdRealtime,
    fetchMe: fetchLobbyMe,
    putAvatar: saveAvatar,
    putSettings: saveLobbySettings,
    activity: createActivityTracker(),
  });
  return session;
}

/** The session's state for React. Re-renders at most every ~120 ms, and not while the tab is hidden. */
export function useLobbyView(): SessionView {
  const current = lobbySession();
  return useSyncExternalStore((onChange) => current.subscribe(onChange), current.getView, current.getView);
}

/** Holds the session open while the component is mounted. */
export function useHoldLobby(holder: Holder) {
  useEffect(() => lobbySession().hold(holder), [holder]);
}

/** Marks chat as read while `on` (the chat is on screen). */
export function useReadingChat(on: boolean) {
  useEffect(() => (on ? lobbySession().reading() : undefined), [on]);
}

export function useLobbyEvents(listener: (event: SessionEvent) => void) {
  const latest = useRef(listener);
  latest.current = listener;
  useEffect(() => lobbySession().onEvent((event) => latest.current(event)), []);
}
