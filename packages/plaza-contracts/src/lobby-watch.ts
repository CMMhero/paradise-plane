import { z } from "zod";
import { MAX_INPUT_CHARS, VideoId, YOUTUBE_HOSTS } from "./radio.ts";

/**
 * Watch together: a room's TV (`kind: "tv"`) plays YouTube videos in step for everyone in the room
 * who joined the video. The server keeps, per TV, what plays, whether it is paused, where it is
 * (an anchor on the server's clock) and a short queue. Browsers seek to the anchor when they join
 * and when they drift; the video itself streams from YouTube to each browser, never through Plaza.
 *
 * Only an 11-character video id ever reaches the state. A browser sends the link as pasted; the
 * server runs `parseWatchLink` on it and keeps the id and the start offset, nothing else. Embeds
 * are built from the id alone (`watchEmbedHost`), so no other URL can end up in a frame.
 *
 * State lives in the memory of each server process (a replica per room, applied in bus order like
 * the drawing board). A restart clears every TV. A TV nobody has watched for `WATCH_IDLE_CLEAR_MS`
 * (an empty room counts) is cleared too, and the TV ends when its queue runs out.
 *
 * This file imports no values from lobby.ts, so lobby.ts can import it.
 */

/** Videos waiting after the one on screen. */
export const WATCH_QUEUE_MAX = 10;
/** Videos one person may have waiting at once (the one on screen does not count). */
export const WATCH_PER_PERSON = 3;
/** A TV nobody watched for this long is switched off and its queue dropped. */
export const WATCH_IDLE_CLEAR_MS = 10 * 60_000;
/** Adds, controls and skip votes per person: a burst, then this many a second. */
export const WATCH_BURST = 4;
export const WATCH_PER_S = 1 / 2;
/** Joining or leaving a video: a burst, then this many a second (extra ones dropped). */
export const WATCH_SEEN_BURST = 6;
export const WATCH_SEEN_PER_S = 1 / 2;
/** Furthest start or seek, in seconds (a 12-hour stream). */
export const WATCH_MAX_POSITION_S = 12 * 3600;
/** An "it ended" report counts only this far into a video, so a stale player cannot skip a fresh one. */
export const WATCH_MIN_ENDED_S = 3;
/**
 * An "it ended" report carries the video's length as the player saw it, and counts only when the
 * room is within this many seconds of that length: someone who dragged their own player to the end
 * does not skip it for everyone.
 */
export const WATCH_END_SLACK_S = 10;
/** Longest title kept (YouTube's own limit is 100). */
export const WATCH_TITLE_MAX = 120;
/** A browser more than this far from the room's position seeks back to it. */
export const WATCH_DRIFT_S = 2;

/** Hosts a pasted link may name. The embed itself always uses `watchEmbedHost`. */
export const WATCH_HOSTS: readonly string[] = [...YOUTUBE_HOSTS, "youtube-nocookie.com", "www.youtube-nocookie.com"];
/** Embeds load from YouTube's no-cookie host. */
export const watchEmbedHost = "https://www.youtube-nocookie.com";

/**
 * Exactly what a Content-Security-Policy must allow for the TV, if a page that hosts the lobby
 * ever sends one (neither Plaza's web app nor Space's do today, see docs/lobby-design.md).
 * `script-src`: the IFrame Player API and the widget script it loads. `frame-src`: the player
 * (no-cookie host; `www.youtube.com` too, because the API falls back to it for some videos).
 * `img-src`: thumbnails on the TV and in the queue.
 */
export const WATCH_CSP = {
  "script-src": ["https://www.youtube.com"],
  "frame-src": ["https://www.youtube-nocookie.com", "https://www.youtube.com"],
  "img-src": ["https://i.ytimg.com"],
} as const;

export type WatchLink = { id: string; start: number };

// C0 and C1 controls, and invisible format characters (zero-width, bidi controls, BOM).
const BAD_CHARS = /[\p{Cc}\p{Cf}]/u;
const TIME_UNITS = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i;

/** A YouTube time: `90`, `90s`, `1m30s`, `1h2m3s`. Unreadable or empty is 0; capped at `WATCH_MAX_POSITION_S`. */
export function parseWatchTime(value: string | null | undefined): number {
  const text = value?.trim() ?? "";
  if (!text || text.length > 16) return 0;
  const match = TIME_UNITS.exec(text);
  if (!match) return 0;
  const [, h = "0", m = "0", s = "0"] = match;
  const total = Number(h) * 3600 + Number(m) * 60 + Number(s);
  return Number.isFinite(total) ? Math.min(total, WATCH_MAX_POSITION_S) : 0;
}

/**
 * A pasted YouTube link (or a bare video id) as `{ id, start }`, or null. Takes `watch?v=`,
 * `youtu.be/`, `/shorts/`, `/embed/`, `/live/`, `/v/`, `music.youtube.com` and the no-cookie host,
 * with `t=` or `start=` (in the query or after `#`) as the start offset. Anything else, a port,
 * credentials or another host, is null.
 */
export function parseWatchLink(raw: string): WatchLink | null {
  const text = raw.trim();
  if (!text || text.length > MAX_INPUT_CHARS || BAD_CHARS.test(text)) return null;
  if (VideoId.safeParse(text).success) return { id: text, start: 0 };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text.replace(/^\/\//, "")}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!WATCH_HOSTS.includes(host)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = parts.length === 1 ? parts[0] : null;
  else if (parts.length === 1 && parts[0] === "watch") id = url.searchParams.get("v");
  else if (parts.length === 2 && ["shorts", "embed", "live", "v"].includes(parts[0]!)) id = parts[1];
  if (!id || !VideoId.safeParse(id).success) return null;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const start = parseWatchTime(
    url.searchParams.get("t") ?? url.searchParams.get("start") ?? hash.get("t") ?? hash.get("start"),
  );
  return { id, start };
}

export const WatchItem = z.object({
  /** Unique per add, so two adds of one video are told apart. */
  uid: z.string(),
  id: VideoId,
  /** Seconds into the video it starts at (from the link's timestamp). */
  start: z.number().nonnegative(),
  /** From YouTube once known; null until then (or when it could not be read). */
  title: z.string().nullable(),
  /** Who added it, and their name at that moment. */
  by: z.string(),
  by_name: z.string(),
});
export type WatchItem = z.infer<typeof WatchItem>;

export const WatchState = z.object({
  object: z.string(),
  /** On screen; null when the TV is idle. */
  current: WatchItem.nullable(),
  queue: z.array(WatchItem).max(WATCH_QUEUE_MAX),
  playing: z.boolean(),
  /** Server ms since the epoch at which second 0 of `current` played (or would have). Meaningful while playing. */
  started_at: z.number(),
  /** Seconds into `current` while paused. */
  position: z.number().nonnegative(),
  /** Who voted to skip what is on screen. */
  votes: z.array(z.string()),
  /** Who joined the video (has it playing in their panel or mini player). */
  watchers: z.array(z.string()),
});
export type WatchState = z.infer<typeof WatchState>;

/** Seconds into the video at server time `serverNow`. */
export const watchPosition = (state: Pick<WatchState, "playing" | "started_at" | "position">, serverNow: number) =>
  state.playing ? Math.max(0, (serverNow - state.started_at) / 1000) : state.position;

/** Skip votes that move to the next video: half of the people watching, rounded up, at least one. */
export const skipVotesNeeded = (watchers: number) => Math.max(1, Math.ceil(watchers / 2));

/** Who may pause, seek or skip: whoever added what is on screen, or a moderator. */
export const canControlWatch = (state: Pick<WatchState, "current">, sub: string, moderator: boolean) =>
  moderator || state.current?.by === sub;

const tvId = z.string().min(1).max(40);
const uid = z.string().min(1).max(64);

/** Browser → server: queue a video on TV `object`. `link` is parsed on the server (`parseWatchLink`). */
export const LobbyWatchAddRequest = z.object({ kind: z.literal("watch_add"), object: tvId, link: z.string().max(400) });
/**
 * Browser → server: play, pause, seek (to `position` seconds) or skip what is on screen (`uid`),
 * for whoever added it or a moderator; `vote` (anyone) votes to skip it; `ended` (a watcher's
 * player reached the end, `position` its length) moves on once the room is there too.
 */
export const WatchAction = z.enum(["play", "pause", "seek", "skip", "vote", "ended"]);
export type WatchAction = z.infer<typeof WatchAction>;
export const LobbyWatchControlRequest = z.object({
  kind: z.literal("watch_control"),
  object: tvId,
  uid,
  action: WatchAction,
  position: z.number().min(0).max(WATCH_MAX_POSITION_S).optional(),
});
/** Browser → server: I joined (`on`) or left the video on TV `object`. */
export const LobbyWatchJoinRequest = z.object({ kind: z.literal("watch_join"), object: tvId, on: z.boolean() });

/** Why a watch request was refused (sent to that person only). */
export const WatchRefusal = z.enum([
  /** Not a YouTube link this TV can play. */
  "bad_link",
  /** The queue holds `WATCH_QUEUE_MAX` already. */
  "queue_full",
  /** You have `WATCH_PER_PERSON` waiting already. */
  "too_many",
  /** That video is on screen or waiting already. */
  "duplicate",
  /** Only whoever added it, or a moderator, may do that. */
  "not_allowed",
  /** That video is no longer on screen. */
  "stale",
]);
export type WatchRefusal = z.infer<typeof WatchRefusal>;

/** Server → room: TV `state.object` changed. `t` is the server's clock as it was sent. */
export const LobbyWatchEvent = z.object({ kind: z.literal("watch"), t: z.number(), state: WatchState });
export const LobbyWatchRefusedEvent = z.object({
  kind: z.literal("watch_refused"),
  object: z.string(),
  reason: WatchRefusal,
});
