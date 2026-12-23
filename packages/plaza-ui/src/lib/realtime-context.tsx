import { RealtimeTicket, type Channel } from "@plaza/contracts";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "./api-client";
import {
  createRealtimeClient,
  TicketRefused,
  type ChannelMessage,
  type RealtimeClient,
  type RealtimeStatus,
} from "./realtime";

/** A ticket for the next socket. 403 (inactive, or a "Sign in as" session) is final. */
export async function fetchTicket(): Promise<RealtimeTicket> {
  const response = await apiFetch("/realtime/ticket", { method: "POST", headers: { Accept: "application/json" } });
  if (response.status === 403) throw new TicketRefused("ticket refused");
  if (!response.ok) throw new Error(`ticket request failed with ${response.status}`);
  return RealtimeTicket.parse(await response.json());
}

type Realtime = { client: RealtimeClient; status: RealtimeStatus };

const RealtimeContext = createContext<Realtime | null>(null);

type Shared = {
  client: RealtimeClient;
  statusListeners: Set<(status: RealtimeStatus) => void>;
  holders: number;
  /** Removes the page listeners that wake the client. */
  unwake: () => void;
};
let shared: Shared | null = null;
/**
 * A root that unmounts while another mounts in the same commit (a route change) must not close
 * the socket in between: the close waits for the commit to finish. Any longer and a client with
 * nobody holding it would keep reconnecting in the background.
 */
const RELEASE_GRACE_MS = 0;

/**
 * The tab's realtime client. Every PlazaRoot on the page (the app, the radio button, the lobby
 * presence button in Space's header) uses the same one, so a tab never opens more than one
 * socket. It is closed once the last root lets go.
 */
export function sharedRealtime(): Shared {
  if (!shared) {
    const statusListeners = new Set<(status: RealtimeStatus) => void>();
    const client = createRealtimeClient({
      getTicket: fetchTicket,
      onStatus: (status) => {
        for (const listener of statusListeners) listener(status);
      },
    });
    shared = { client, statusListeners, holders: 0, unwake: wakeOnReturn(client) };
  }
  return shared;
}

/** A laptop waking up or a tab shown again reconnects at once instead of waiting out the backoff. */
function wakeOnReturn(client: RealtimeClient): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const wake = () => client.wake();
  const onVisibility = () => {
    if (!document.hidden) client.wake();
  };
  window.addEventListener("online", wake);
  window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("online", wake);
    window.removeEventListener("pageshow", wake);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

/** Keeps the shared client open for something outside React (the lobby session). Returns the release. */
export function holdRealtime(): {
  client: RealtimeClient;
  status: () => RealtimeStatus;
  onStatus: (fn: (status: RealtimeStatus) => void) => () => void;
  release: () => void;
} {
  const held = sharedRealtime();
  held.holders += 1;
  let released = false;
  return {
    client: held.client,
    status: () => held.client.status(),
    onStatus: (fn) => {
      held.statusListeners.add(fn);
      return () => held.statusListeners.delete(fn);
    },
    release: () => {
      if (released) return;
      released = true;
      release(held);
    },
  };
}

function release(held: Shared) {
  held.holders -= 1;
  setTimeout(() => {
    if (held.holders > 0 || shared !== held) return;
    held.unwake();
    held.client.close();
    shared = null;
  }, RELEASE_GRACE_MS);
}

/** Gives its children the tab's shared realtime client. It connects only while something subscribes. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [held, setHeld] = useState<Shared>(sharedRealtime);
  const [status, setStatus] = useState<RealtimeStatus>(() => held.client.status());
  useEffect(() => {
    const current = sharedRealtime();
    if (current !== held) {
      // The client picked while rendering was closed (released past its grace) before this commit:
      // switch to the tab's live one. Syncing with that external client is what the effect is for.
      // oxlint-disable-next-line react/set-state-in-effect -- re-acquiring a shared client closed outside React
      setHeld(current);
      return;
    }
    current.holders += 1;
    current.statusListeners.add(setStatus);
    setStatus(current.client.status());
    return () => {
      current.statusListeners.delete(setStatus);
      release(current);
    };
  }, [held]);
  return <RealtimeContext.Provider value={{ client: held.client, status }}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): Realtime {
  const realtime = useContext(RealtimeContext);
  if (!realtime) throw new Error("useRealtime outside PlazaApp");
  return realtime;
}

/**
 * Subscribe to `channel` while the component is mounted. `onMessage` may change between renders;
 * the latest one is called. Returns the connection status and a publish function.
 */
export function useChannel(channel: Channel, onMessage: (message: ChannelMessage) => void) {
  const { client, status } = useRealtime();
  const latest = useRef(onMessage);
  useLayoutEffect(() => {
    latest.current = onMessage;
  });
  useEffect(() => client.subscribe(channel, (message) => latest.current(message)), [client, channel]);
  return { status, publish: (data: unknown) => client.publish(channel, data) };
}
