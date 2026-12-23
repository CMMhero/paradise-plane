import { CloseCode, ServerMessage, type Channel, type ClientMessage, type RealtimeTicket } from "@plaza/contracts";

/**
 * One WebSocket to Plaza's realtime hub, shared by every live feature on the page. It connects
 * when the first channel is subscribed and closes a little after the last one goes, reconnects
 * with backoff after any drop, and subscribes to every channel again on each new socket.
 *
 * Each connection needs a fresh ticket (`POST /api/realtime/ticket`, single use, 30 s). That
 * request goes through the API client, so an expired Space token is refreshed with
 * `getToken({ forceRefresh: true })` and retried there.
 */

export type RealtimeStatus = "idle" | "connecting" | "open" | "reconnecting" | "refused";

/** What a channel listener receives: an event, or the server taking the channel away. */
export type ChannelMessage =
  | { type: "event"; data: unknown }
  | { type: "subscribed" }
  | { type: "unsubscribed"; reason: string | null; until: string | null }
  | { type: "error"; code: string; until: string | null };

type Listener = (message: ChannelMessage) => void;

/** The subset of the browser WebSocket this client uses, so tests can hand in a fake. */
export type SocketLike = {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number; reason: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type RealtimeOptions = {
  /** Fetches a ticket; throws `TicketRefused` when the person may not connect at all (inactive). */
  getTicket: () => Promise<RealtimeTicket>;
  /** Turns a ticket's path into a `ws:`/`wss:` URL. Default: the page's own origin. */
  socketUrl?: (ticket: RealtimeTicket) => string;
  createSocket?: (url: string) => SocketLike;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  random?: () => number;
  now?: () => number;
  onStatus?: (status: RealtimeStatus) => void;
};

/** The ticket request was refused for good (403): stop trying until the page reloads. */
export class TicketRefused extends Error {
  override name = "TicketRefused";
}

const OPEN = 1;
/** Client ping interval; the server answers `pong`. */
export const PING_MS = 25_000;
/** No frame at all for this long means the socket is dead even if the browser has not noticed. */
export const WATCHDOG_MS = 65_000;
/** Close the socket this long after the last channel is dropped, so a page change reuses it. */
export const LINGER_MS = 10_000;
/** After a sleep the page asks an open socket for a sign of life; none this long means it is dead. */
export const PROBE_MS = 2_500;
/** A ticket request or a connection still not through after this long is given up and tried again. */
export const DIAL_MS = 12_000;
/** A socket that stays up this long resets the backoff. */
export const STABLE_MS = 20_000;

/** Delay before reconnect attempt `attempt` (0-based): 0.5 s doubling to 30 s, with half jitter. */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(30_000, 500 * 2 ** Math.min(attempt, 10));
  return Math.round(ceiling / 2 + (ceiling / 2) * random());
}

/** Close codes after which reconnecting cannot help. */
const FINAL_CLOSES = new Set<number>([CloseCode.inactive]);

export type RealtimeClient = {
  /** Listen to a channel. Returns the function that stops listening. */
  subscribe(channel: Channel, listener: Listener): () => void;
  /** Publish on a subscribed channel. False when the socket is not open; the message is dropped. */
  publish(channel: Channel, data: unknown): boolean;
  status(): RealtimeStatus;
  /**
   * The network came back or the tab was shown again: a reconnect waiting out its backoff goes
   * now. The backoff is kept, so a server that is still down is not hammered. A socket that looks
   * open is asked for a sign of life: a phone's sleep kills sockets without telling the page, and
   * one that does not answer within `PROBE_MS` is replaced at once.
   */
  wake(): void;
  /** Close for good, for example when the host unmounts Plaza. */
  close(): void;
};

function defaultSocketUrl(ticket: RealtimeTicket): string {
  const { protocol, host } = window.location;
  return `${protocol === "https:" ? "wss:" : "ws:"}//${host}${ticket.path}?ticket=${encodeURIComponent(ticket.ticket)}`;
}

export function createRealtimeClient(options: RealtimeOptions): RealtimeClient {
  const {
    getTicket,
    socketUrl = defaultSocketUrl,
    createSocket = (url) => new WebSocket(url) as unknown as SocketLike,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    random = Math.random,
    now = Date.now,
    onStatus,
  } = options;

  const listeners = new Map<Channel, Set<Listener>>();
  let socket: SocketLike | null = null;
  let state: RealtimeStatus = "idle";
  let attempt = 0;
  let closed = false;
  let openedAt = 0;
  let lastFrameAt = 0;
  let reconnectTimer: unknown = null;
  let pingTimer: unknown = null;
  let lingerTimer: unknown = null;
  let probeTimer: unknown = null;
  let dialTimer: unknown = null;
  /** Bumped on every connect, so a late ticket or event from an old attempt is ignored. */
  let generation = 0;
  /** The attempt whose ticket request is in flight: a second subscribe must not start another connect. */
  let dialing: number | null = null;

  const setStatus = (next: RealtimeStatus) => {
    if (state === next) return;
    state = next;
    onStatus?.(next);
  };
  const stopTimer = (handle: unknown) => {
    if (handle !== null) clearTimer(handle);
    return null;
  };
  const send = (message: ClientMessage) => {
    if (socket?.readyState !== OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  };
  const deliver = (channel: string, message: ChannelMessage) => {
    for (const listener of listeners.get(channel) ?? []) listener(message);
  };

  function teardown() {
    pingTimer = stopTimer(pingTimer);
    probeTimer = stopTimer(probeTimer);
    dialTimer = stopTimer(dialTimer);
    if (!socket) return;
    const old = socket;
    socket = null;
    old.onopen = old.onmessage = old.onclose = old.onerror = null;
    if (old.readyState <= OPEN) old.close(1000, "client closing");
  }

  function scheduleReconnect() {
    if (closed || listeners.size === 0) {
      setStatus("idle");
      return;
    }
    setStatus("reconnecting");
    const delay = backoffMs(attempt, random);
    attempt += 1;
    reconnectTimer = stopTimer(reconnectTimer);
    reconnectTimer = setTimer(() => {
      reconnectTimer = null;
      void connect();
    }, delay);
  }

  function heartbeat() {
    pingTimer = setTimer(() => {
      if (now() - lastFrameAt > WATCHDOG_MS) {
        // A silent socket: drop it and start over.
        teardown();
        scheduleReconnect();
        return;
      }
      send({ type: "ping" });
      heartbeat();
    }, PING_MS);
  }

  async function connect() {
    if (closed || socket || dialing !== null || listeners.size === 0) return;
    const mine = ++generation;
    dialTimer = stopTimer(dialTimer);
    dialTimer = setTimer(() => {
      dialTimer = null;
      if (mine !== generation || closed) return;
      // Neither a ticket nor an open socket: this attempt hangs (a network that came back half way).
      generation += 1;
      dialing = null;
      teardown();
      scheduleReconnect();
    }, DIAL_MS);
    setStatus(attempt === 0 && state !== "reconnecting" ? "connecting" : "reconnecting");
    let ticket: RealtimeTicket;
    dialing = mine;
    try {
      ticket = await getTicket();
    } catch (err) {
      if (dialing === mine) dialing = null;
      dialTimer = mine === generation ? stopTimer(dialTimer) : dialTimer;
      if (mine !== generation) return void connect();
      if (err instanceof TicketRefused) {
        setStatus("refused");
        return;
      }
      scheduleReconnect();
      return;
    }
    if (dialing === mine) dialing = null;
    // Dropped while the ticket was on its way; someone may have subscribed again since.
    if (mine !== generation || closed || listeners.size === 0) {
      if (listeners.size === 0) setStatus("idle");
      else void connect();
      return;
    }

    const ws = createSocket(socketUrl(ticket));
    socket = ws;
    ws.onopen = () => {
      dialTimer = stopTimer(dialTimer);
      openedAt = now();
      lastFrameAt = openedAt;
      setStatus("open");
      for (const channel of listeners.keys()) send({ type: "sub", channel });
      heartbeat();
    };
    ws.onmessage = (event) => {
      lastFrameAt = now();
      if (attempt > 0 && lastFrameAt - openedAt > STABLE_MS) attempt = 0;
      let parsed;
      try {
        parsed = ServerMessage.safeParse(JSON.parse(String(event.data)));
      } catch {
        return;
      }
      if (!parsed.success) return;
      const message = parsed.data;
      switch (message.type) {
        case "event":
          deliver(message.channel, { type: "event", data: message.data });
          break;
        case "subscribed":
          deliver(message.channel, { type: "subscribed" });
          break;
        case "unsubscribed":
          deliver(message.channel, { type: "unsubscribed", reason: message.reason, until: message.until });
          break;
        case "error":
          if (message.channel) deliver(message.channel, { type: "error", code: message.code, until: message.until });
          break;
        default:
          break;
      }
    };
    ws.onerror = () => {
      // `onclose` follows and decides what to do.
    };
    ws.onclose = (event) => {
      const wasStable = openedAt > 0 && now() - openedAt > STABLE_MS;
      openedAt = 0;
      teardown();
      if (FINAL_CLOSES.has(event.code)) {
        setStatus("refused");
        return;
      }
      if (wasStable) attempt = 0;
      scheduleReconnect();
    };
  }

  return {
    subscribe(channel, listener) {
      lingerTimer = stopTimer(lingerTimer);
      let set = listeners.get(channel);
      const first = !set;
      if (!set) {
        set = new Set();
        listeners.set(channel, set);
      }
      set.add(listener);
      if (first) send({ type: "sub", channel });
      if (!socket && reconnectTimer === null && state !== "refused") void connect();
      return () => {
        const current = listeners.get(channel);
        if (!current?.delete(listener) || current.size > 0) return;
        listeners.delete(channel);
        send({ type: "unsub", channel });
        if (listeners.size > 0) return;
        lingerTimer = stopTimer(lingerTimer);
        lingerTimer = setTimer(() => {
          lingerTimer = null;
          if (listeners.size > 0) return;
          generation += 1;
          reconnectTimer = stopTimer(reconnectTimer);
          teardown();
          attempt = 0;
          setStatus("idle");
        }, LINGER_MS);
      };
    },
    publish(channel, data) {
      if (!listeners.has(channel)) return false;
      return send({ type: "pub", channel, data });
    },
    status: () => state,
    wake() {
      if (closed) return;
      if (reconnectTimer === null) {
        if (probeTimer !== null || !send({ type: "ping" })) return;
        const asked = now();
        probeTimer = setTimer(() => {
          probeTimer = null;
          if (lastFrameAt >= asked) return;
          teardown();
          setStatus("reconnecting");
          void connect();
        }, PROBE_MS);
        return;
      }
      reconnectTimer = stopTimer(reconnectTimer);
      void connect();
    },
    close() {
      closed = true;
      generation += 1;
      reconnectTimer = stopTimer(reconnectTimer);
      lingerTimer = stopTimer(lingerTimer);
      teardown();
      listeners.clear();
      setStatus("idle");
    },
  };
}
