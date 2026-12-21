import { z } from "zod";

/**
 * The realtime hub (module M7): one WebSocket per browser tab at `<BASE_PATH>/ws`, shared by every
 * live feature (lobby now, radio and events later). Browsers cannot set headers on a WebSocket,
 * so the tab first trades its Space token for a ticket, then connects with `?ticket=`.
 */

/** A ticket is good for this long after it is issued, and for one connection only. */
export const TICKET_TTL_S = 30;

/** Largest frame either side may send, in bytes. The server closes the socket (1009) past it. */
export const MAX_FRAME_BYTES = 4096;

/** Sockets one person may hold at once, across tabs and devices. */
export const MAX_SOCKETS_PER_USER = 5;
/** Channels one socket may be subscribed to. */
export const MAX_CHANNELS_PER_SOCKET = 8;
/** Tickets one person may be issued per minute. */
export const MAX_TICKETS_PER_MINUTE = 10;

/** The server pings every this often and drops a socket that missed one pong. */
export const HEARTBEAT_MS = 30_000;

/** `POST /api/realtime/ticket` */
export const RealtimeTicket = z.object({
  ticket: z.string().min(1),
  expires_at: z.iso.datetime(),
  /** Path of the socket on the Plaza origin, such as `/plaza/ws`. */
  path: z.string().startsWith("/"),
});
export type RealtimeTicket = z.infer<typeof RealtimeTicket>;

/** A feature's channel, such as `lobby`, or `radio:main` for one of several rooms. */
export const Channel = z.string().regex(/^[a-z][a-z0-9-]{0,31}(:[a-z0-9-]{1,64})?$/);
export type Channel = z.infer<typeof Channel>;

/** Browser to server. `data` is checked again by the channel's own schema. */
export const ClientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("sub"), channel: Channel }),
  z.object({ type: z.literal("unsub"), channel: Channel }),
  z.object({ type: z.literal("pub"), channel: Channel, data: z.unknown() }),
  /** Keeps the client's watchdog fed; the server answers `pong`. */
  z.object({ type: z.literal("ping") }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export const RealtimeErrorCode = z.enum([
  "bad_message",
  "unknown_channel",
  "not_subscribed",
  "rate_limited",
  "muted",
  "kicked",
  "read_only",
  /** Too many channels on one socket, or too many sockets for one person or address. */
  "too_many",
  /** The server failed while handling the message; the client may try again. */
  "server_error",
  /** The person joined another room of the same channel family (the lobby): this subscription ends. */
  "moved",
]);
export type RealtimeErrorCode = z.infer<typeof RealtimeErrorCode>;

/** Server to browser. */
export const ServerMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), sub: z.string(), server_time: z.iso.datetime(), heartbeat_ms: z.int() }),
  z.object({ type: z.literal("subscribed"), channel: Channel }),
  /** The server took the subscription away (a kick) or refused it. `until` ends a timed refusal. */
  z.object({
    type: z.literal("unsubscribed"),
    channel: Channel,
    reason: RealtimeErrorCode.nullable(),
    until: z.iso.datetime().nullable(),
  }),
  z.object({ type: z.literal("event"), channel: Channel, data: z.unknown() }),
  z.object({
    type: z.literal("error"),
    code: RealtimeErrorCode,
    channel: Channel.nullable(),
    until: z.iso.datetime().nullable(),
  }),
  z.object({ type: z.literal("pong") }),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;

/**
 * WebSocket close codes the server uses. A client reconnects after any of them except
 * `inactive`, which is final until the person is active in Space again.
 */
export const CloseCode = {
  /** The server is shutting down or restarting. */
  restart: 1012,
  /** A frame over `MAX_FRAME_BYTES` (sent by the `ws` library itself). */
  tooLarge: 1009,
  /** The account is no longer active in Space. */
  inactive: 4003,
  /** Too many messages, for too long. */
  rateLimited: 4008,
  /** The socket did not drain its send buffer: a slow or stuck consumer. */
  slowConsumer: 4009,
  /** No pong to the server's ping. */
  heartbeat: 4010,
  /** Over the cap of sockets for one person or one address. */
  tooMany: 4029,
} as const;
