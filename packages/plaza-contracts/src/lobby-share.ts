import { z } from "zod";

/**
 * Screen share: one person in the meeting room (or the training room, v2.35) shares a screen or
 * window, and the others in the room see it on the wall display and in the Share panel. Which
 * object takes shares, and how many may watch, is `SHARE_SCREENS`.
 *
 * The picture never touches Plaza. It goes browser to browser over WebRTC (a mesh: the presenter
 * sends one video track, and system audio when the browser offers it, to each viewer, at most the
 * screen's `maxViewers`). Plaza only relays the signalling (offer, answer, ICE candidates) between
 * two people who are both in the meeting room right now, one of them the presenter and the other
 * a viewer of that share. The server checks both ends and drops anything else; it never stores or
 * logs a signal's contents.
 *
 * Per meeting screen the server keeps who presents (`sid` names one share, so a late signal for an
 * ended share is dropped), whether it is paused, who watches and a pending "take over" request.
 * Like the TVs it lives in each process's memory and a restart ends every share.
 *
 * A realtime frame is at most 4096 bytes and an SDP offer is often more, so a signal travels in
 * parts of at most `SHARE_SIGNAL_CHUNK` characters (`chunkSignal`) and the browser joins them
 * again (`createSignalJoiner`).
 *
 * This file imports nothing from lobby.ts, so lobby.ts can import it.
 */

/** Viewers one presenter sends to on a screen without its own cap (each is a separate upload from the presenter's machine). */
export const SHARE_MAX_VIEWERS = 8;
/** The largest cap any share screen has (`SHARE_SCREENS`); bounds `ShareState.viewers`. */
export const SHARE_VIEWER_LIMIT = 12;
/** A "take over" request the presenter has not answered is dropped after this long. */
export const SHARE_REQUEST_MS = 30_000;
/** Starts, stops, pauses, watch on/off, take-over asks and answers: a burst, then this many a second. */
export const SHARE_BURST = 8;
export const SHARE_PER_S = 1;
/** Signal parts per person: a burst (an offer to a few viewers), then this many a second. */
export const SHARE_SIGNAL_BURST = 32;
export const SHARE_SIGNAL_PER_S = 10;
/** Characters of one signal part. With the envelope and JSON escaping it stays well under a frame. */
export const SHARE_SIGNAL_CHUNK = 2_000;
/** Parts one signal may have (16,000 characters of SDP is several times a normal offer). */
export const SHARE_SIGNAL_MAX_PARTS = 8;
/** The public STUN server used when the operator sets none (`LOBBY_STUN_URLS`). */
export const DEFAULT_STUN_URLS: readonly string[] = ["stun:stun.l.google.com:19302"];

/**
 * Picture quality per viewer. `auto`: up to 1280x720 at about 1.5 Mbps, less when many watch;
 * `hd`: the full capture, up to 1920x1080 at about 3 Mbps. Frame rate is kept low (slides and text
 * read better sharp than smooth, `contentHint = "detail"`).
 */
export const SHARE_QUALITIES = ["auto", "hd"] as const;
export const ShareQuality = z.enum(SHARE_QUALITIES);
export type ShareQuality = z.infer<typeof ShareQuality>;
export const SHARE_QUALITY_INFO: Record<ShareQuality, { label: string; maxHeight: number; maxBitrate: number }> = {
  auto: { label: "Auto (720p)", maxHeight: 720, maxBitrate: 1_500_000 },
  hd: { label: "HD (1080p)", maxHeight: 1080, maxBitrate: 3_000_000 },
};
/** Upload the presenter spends on all viewers together, at most; each viewer gets a share of it. */
export const SHARE_UPLOAD_BUDGET = 8_000_000;
/** No viewer is squeezed below this. */
export const SHARE_MIN_BITRATE = 500_000;
/** Capture frame rate. */
export const SHARE_FRAME_RATE = 15;

/**
 * Bits per second for one viewer at `quality` while `viewers` watch. `autoBitrate` lowers the
 * `auto` ceiling for a screen with many viewers (`ShareScreenDef.autoBitrate`).
 */
export function shareBitrate(
  quality: ShareQuality,
  viewers: number,
  autoBitrate = SHARE_QUALITY_INFO.auto.maxBitrate,
): number {
  const cap =
    quality === "auto" ? Math.min(autoBitrate, SHARE_QUALITY_INFO.auto.maxBitrate) : SHARE_QUALITY_INFO.hd.maxBitrate;
  const fair = Math.floor(SHARE_UPLOAD_BUDGET / Math.max(1, viewers));
  return Math.max(SHARE_MIN_BITRATE, Math.min(cap, fair));
}

/** How far to scale a capture of `height` pixels down for `quality` (1: as captured). */
export function shareScale(quality: ShareQuality, height: number): number {
  const max = SHARE_QUALITY_INFO[quality].maxHeight;
  return height > max ? height / max : 1;
}

/** The object kinds that open the Share panel; the share itself belongs to the room's share screen. */
export const SHARE_KINDS: readonly string[] = ["meetingscreen", "meetingpodium", "sharescreen"];

/** A screen people can present on: at most one per room. */
export type ShareScreenDef = {
  room: string;
  /** The object id the share lives on. */
  object: string;
  /** The idle card's title. */
  idle: string;
  /** Viewers one presenter sends to on this screen (at most `SHARE_VIEWER_LIMIT`). */
  maxViewers: number;
  /** The `auto` quality's ceiling per viewer, bits per second. */
  autoBitrate: number;
};

/**
 * Every share screen. The meeting rooms' wall displays; the training room's big TV (also its
 * watch-together TV), which takes more viewers at a lower default bitrate because the room seats
 * 24 and holds 40. The mesh means every viewer is one more upload and one more encoder on the
 * presenter's machine, so 12 is about what an office laptop keeps up with (docs/screen-share.md).
 */
export const SHARE_SCREENS: readonly ShareScreenDef[] = [
  {
    room: "meeting",
    object: "screen",
    idle: "Flange",
    maxViewers: SHARE_MAX_VIEWERS,
    autoBitrate: SHARE_QUALITY_INFO.auto.maxBitrate,
  },
  // v2.48: the two rooms beside it, each with a share of its own.
  {
    room: "meeting-valve",
    object: "screen",
    idle: "Valve",
    maxViewers: SHARE_MAX_VIEWERS,
    autoBitrate: SHARE_QUALITY_INFO.auto.maxBitrate,
  },
  {
    room: "meeting-pipe",
    object: "screen",
    idle: "Pipe",
    maxViewers: SHARE_MAX_VIEWERS,
    autoBitrate: SHARE_QUALITY_INFO.auto.maxBitrate,
  },
  {
    room: "training",
    object: "tv-training",
    idle: "Training room",
    maxViewers: SHARE_VIEWER_LIMIT,
    autoBitrate: 1_000_000,
  },
];

/** The share screen `object` of `room`, or null when it is not one. */
export const shareScreenDef = (room: string, object: string): ShareScreenDef | null =>
  SHARE_SCREENS.find((screen) => screen.room === room && screen.object === object) ?? null;

/** How many may watch a share on `object` of `room`. */
export const shareViewerCap = (room: string, object: string): number =>
  shareScreenDef(room, object)?.maxViewers ?? SHARE_MAX_VIEWERS;

/** The room's share screen, where its share lives, or null in a room without one. */
export function shareScreenOf<T extends { id: string; kind: string }>(room: {
  id: string;
  objects: readonly T[];
}): T | null {
  const def = SHARE_SCREENS.find((screen) => screen.room === room.id);
  return def ? (room.objects.find((object) => object.id === def.object) ?? null) : null;
}

export const ShareRequest = z.object({
  /** Who asks to take over, their name, and when (the presenter's answer must come within `SHARE_REQUEST_MS`). */
  by: z.string(),
  name: z.string(),
  at: z.number(),
});
export type ShareRequest = z.infer<typeof ShareRequest>;

export const ShareState = z.object({
  object: z.string(),
  /** One share, from start to stop; null when nobody presents. */
  sid: z.string().nullable(),
  presenter: z.string().nullable(),
  presenter_name: z.string().nullable(),
  /** Server ms when this share started. */
  since: z.number(),
  /** The presenter paused: viewers see a placeholder, no frames are sent. */
  paused: z.boolean(),
  /** Who receives the picture (at most the screen's `maxViewers`). */
  viewers: z.array(z.string()).max(SHARE_VIEWER_LIMIT),
  request: ShareRequest.nullable(),
});
export type ShareState = z.infer<typeof ShareState>;

/** Who may stop a share: its presenter, or a moderator (Space admin). */
export const canStopShare = (state: Pick<ShareState, "presenter">, sub: string, moderator: boolean) =>
  moderator || state.presenter === sub;

const screenId = z.string().min(1).max(40);
const sid = z.string().min(1).max(64);
const sub = z.string().min(1).max(200);

/** Browser → server: I start presenting on meeting screen `object` (after the browser's own picker). */
export const LobbyShareStartRequest = z.object({ kind: z.literal("share_start"), object: screenId });
/** Browser → server: stop share `sid` (the presenter, or a moderator stopping anyone). */
export const LobbyShareStopRequest = z.object({ kind: z.literal("share_stop"), object: screenId, sid });
/** Browser → server: the presenter pauses or resumes share `sid`. */
export const LobbySharePauseRequest = z.object({
  kind: z.literal("share_pause"),
  object: screenId,
  sid,
  paused: z.boolean(),
});
/** Browser → server: I start (`on`) or stop receiving share `sid`. */
export const LobbyShareWatchRequest = z.object({
  kind: z.literal("share_watch"),
  object: screenId,
  sid,
  on: z.boolean(),
});
/** Browser → server: I ask to take over share `sid` (`on`), or withdraw the ask. */
export const LobbyShareTakeoverRequest = z.object({
  kind: z.literal("share_takeover"),
  object: screenId,
  sid,
  on: z.boolean(),
});
/** Browser → server: the presenter accepts or declines the pending take-over of share `sid`. */
export const LobbyShareHandoverRequest = z.object({
  kind: z.literal("share_handover"),
  object: screenId,
  sid,
  accept: z.boolean(),
});

/**
 * What a signal carries. `offer` and `answer` are SDP; `candidates` a JSON array of
 * `RTCIceCandidateInit`; `restart` asks the presenter for a fresh offer; `quality` a `ShareQuality`
 * the viewer wants; `bye` ends one viewer's connection (with a reason the viewer may show).
 *
 * Only the presenter offers (no glare). A viewer that has no working connection a while after it
 * was listed sends `restart`; the presenter ignores it while its own unanswered offer is still on
 * the way, and otherwise rebuilds.
 */
export const SHARE_SIGNAL_TYPES = ["offer", "answer", "candidates", "restart", "quality", "bye"] as const;
export const ShareSignalType = z.enum(SHARE_SIGNAL_TYPES);
export type ShareSignalType = z.infer<typeof ShareSignalType>;

const signalBody = {
  object: screenId,
  sid,
  type: ShareSignalType,
  /** Which signal of this sender the part belongs to (counts up per sender). */
  msg: z
    .int()
    .min(0)
    .max(2 ** 31),
  part: z
    .int()
    .min(0)
    .max(SHARE_SIGNAL_MAX_PARTS - 1),
  parts: z.int().min(1).max(SHARE_SIGNAL_MAX_PARTS),
  data: z.string().max(SHARE_SIGNAL_CHUNK),
  /**
   * Which of the presenter's connections to this viewer the signal belongs to (counts up per
   * share). The presenter numbers each offer; the answer, the candidates and a `bye` carry the
   * number back, so a signal for a connection that was already rebuilt is dropped instead of being
   * applied to the new one. On a `restart` it is the last offer the viewer had (0: none).
   */
  conn: z
    .int()
    .min(0)
    .max(2 ** 31)
    .optional(),
};
const partsInRange = (signal: { part: number; parts: number; type: ShareSignalType }) =>
  signal.part < signal.parts && (signal.parts === 1 || signal.type === "offer" || signal.type === "answer");

/** Browser → server: one part of a signal for `to`. Relayed only between the presenter and a viewer of `sid`. */
export const LobbyShareSignalRequest = z
  .object({ kind: z.literal("share_signal"), to: sub, ...signalBody })
  .refine(partsInRange, "bad part");
export type LobbyShareSignalRequest = z.infer<typeof LobbyShareSignalRequest>;

/** Why a share request was refused (sent to that person only). */
export const ShareRefusal = z.enum([
  /** Someone else presents already (ask to take over instead). */
  "busy",
  /** The share has as many viewers as its screen allows (`shareViewerCap`). */
  "full",
  /** Only the presenter (or a moderator, to stop it) can do that. */
  "not_allowed",
  /** That share has ended. */
  "stale",
  /** Someone else has asked to take over already. */
  "pending",
]);
export type ShareRefusal = z.infer<typeof ShareRefusal>;

/** Server → room: meeting screen `state.object` changed. `t` is the server's clock as it was sent. */
export const LobbyShareEvent = z.object({ kind: z.literal("share"), t: z.number(), state: ShareState });
/** Server → one person: a part of a signal from `from`. */
export const LobbyShareSignalEvent = z
  .object({ kind: z.literal("share_signal"), from: z.string(), ...signalBody })
  .refine(partsInRange, "bad part");
export type LobbyShareSignalEvent = z.infer<typeof LobbyShareSignalEvent>;
export const LobbyShareRefusedEvent = z.object({
  kind: z.literal("share_refused"),
  object: z.string(),
  reason: ShareRefusal,
});

/** One ICE server as the browser's `RTCPeerConnection` takes it. */
export const LobbyIceServer = z.object({
  urls: z.array(z.string()).min(1),
  username: z.string().optional(),
  credential: z.string().optional(),
});
export type LobbyIceServer = z.infer<typeof LobbyIceServer>;
/** `GET /api/lobby/ice`: the STUN and TURN servers for screen sharing (signed-in people only). */
export const LobbyIce = z.object({ ice_servers: z.array(LobbyIceServer) });
export type LobbyIce = z.infer<typeof LobbyIce>;

/** Splits a signal's text into parts of at most `SHARE_SIGNAL_CHUNK` characters, or null when it is too long. */
export function chunkSignal(data: string): string[] | null {
  if (data.length > SHARE_SIGNAL_CHUNK * SHARE_SIGNAL_MAX_PARTS) return null;
  const parts: string[] = [];
  for (let at = 0; at < data.length; at += SHARE_SIGNAL_CHUNK) parts.push(data.slice(at, at + SHARE_SIGNAL_CHUNK));
  return parts.length > 0 ? parts : [""];
}

type SignalPart = Pick<LobbyShareSignalEvent, "from" | "sid" | "type" | "msg" | "part" | "parts" | "data">;

/**
 * Puts parts back together. `push` returns the whole text once the last part of a signal arrived,
 * else null. Parts of one sender arrive in order (one socket, one bus); a part that does not follow
 * the one before drops the unfinished signal.
 */
export function createSignalJoiner() {
  const open = new Map<string, { sid: string; msg: number; type: ShareSignalType; parts: string[] }>();
  return {
    push(part: SignalPart): string | null {
      if (part.parts === 1) {
        open.delete(part.from);
        return part.data;
      }
      let entry = open.get(part.from);
      if (part.part === 0) {
        entry = { sid: part.sid, msg: part.msg, type: part.type, parts: [] };
        open.set(part.from, entry);
      }
      if (
        !entry ||
        entry.sid !== part.sid ||
        entry.msg !== part.msg ||
        entry.type !== part.type ||
        entry.parts.length !== part.part
      ) {
        open.delete(part.from);
        return null;
      }
      entry.parts.push(part.data);
      if (entry.parts.length < part.parts) return null;
      open.delete(part.from);
      return entry.parts.join("");
    },
    clear() {
      open.clear();
    },
  };
}
