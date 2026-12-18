import { RealtimeTicket, type Channel } from "@plaza/contracts";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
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

/** One realtime client per PlazaRoot. It connects only while something subscribes. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<RealtimeStatus>("idle");
  const [client] = useState(() => createRealtimeClient({ getTicket: fetchTicket, onStatus: setStatus }));
  useEffect(() => () => client.close(), [client]);
  return <RealtimeContext.Provider value={{ client, status }}>{children}</RealtimeContext.Provider>;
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
  latest.current = onMessage;
  useEffect(() => client.subscribe(channel, (message) => latest.current(message)), [client, channel]);
  return { status, publish: (data: unknown) => client.publish(channel, data) };
}
