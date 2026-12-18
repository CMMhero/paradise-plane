import { z } from "zod";

/**
 * The office radio (module M8). One live MP3 stream per station that everyone hears at the same
 * moment, fed from a shared queue the way a Discord music bot works: search by title, or paste a
 * YouTube or Spotify link or playlist. The Plaza server owns the queue and every rule; the stream
 * worker (`apps/radio`) only asks it what to play next, plays it, and resolves what people paste.
 *
 * Input from people never reaches a command line as it was typed. `classifyRadioInput` turns it
 * into a `RadioInput` made only of checked ids (an 11-character video id, a Spotify base62 id) or
 * a plain search query, and the worker builds its own canonical URLs from those ids.
 */

/** A station id: lowercase letters, digits and `-`. `internal` is the worker API's own path. */
export const StationId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,31}$/)
  .refine((id) => id !== "internal", "reserved");
export type StationId = z.infer<typeof StationId>;

/** The station every install starts with (migration 0013). */
export const DEFAULT_STATION = "main";

/** Realtime channel of a station on the hub: `radio:<station>`. */
export const radioChannel = (station: string) => `radio:${station}`;

/** Most entries one playlist or album import may resolve. */
export const PLAYLIST_IMPORT_CAP = 25;
/** Longest input accepted, link or search. */
export const MAX_INPUT_CHARS = 300;
/** Longest search query passed to YouTube search. */
export const MAX_QUERY_CHARS = 200;

/** Defaults for a new station; admins change them per station. */
export const DEFAULT_MAX_PENDING_PER_PERSON = 5;
export const DEFAULT_MAX_TRACK_SECONDS = 600;
export const MIN_TRACK_SECONDS_LIMIT = 60;
export const MAX_TRACK_SECONDS_LIMIT = 3600;

/** Hosts a link may point at. Anything else is refused before any program sees it. */
export const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];
export const SPOTIFY_HOSTS = ["open.spotify.com"];
export const RADIO_HOSTS = [...YOUTUBE_HOSTS, ...SPOTIFY_HOSTS] as const;

export const VideoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
export const PlaylistId = z.string().regex(/^[A-Za-z0-9_-]{10,64}$/);
export const SpotifyId = z.string().regex(/^[A-Za-z0-9]{22}$/);
export const SpotifyKind = z.enum(["track", "album", "playlist"]);
export type SpotifyKind = z.infer<typeof SpotifyKind>;

/** What a person asked for, after checking. The only shape that reaches the worker. */
export const RadioInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("search"), query: z.string().min(1).max(MAX_QUERY_CHARS) }),
  z.object({ kind: z.literal("youtube_video"), video_id: VideoId }),
  z.object({ kind: z.literal("youtube_playlist"), playlist_id: PlaylistId }),
  z.object({ kind: z.literal("spotify"), type: SpotifyKind, id: SpotifyId }),
]);
export type RadioInput = z.infer<typeof RadioInput>;

export const RadioInputError = z.enum([
  "empty",
  "too_long",
  /** Control or invisible characters. */
  "bad_characters",
  /** Starts with `-`: would read as an option to a command-line tool. */
  "leading_dash",
  /** `file:`, `data:`, `ytsearch:` and every scheme other than http, https and spotify. */
  "bad_scheme",
  /** A link to a host outside `RADIO_HOSTS`. */
  "host_not_allowed",
  /** An allowed host, but not a video, playlist, Spotify track, album or playlist. */
  "unsupported_link",
]);
export type RadioInputError = z.infer<typeof RadioInputError>;

export type ClassifiedInput = { ok: true; input: RadioInput } | { ok: false; error: RadioInputError };

// C0 and C1 controls, and invisible format characters (zero-width, bidi controls, BOM).
const BAD_CHARS = /[\p{Cc}\p{Cf}]/u;
/** A URI scheme glued to what follows (`file:/x`, `ytsearch5:x`). "Artist: Song" has a space and stays a search. */
const SCHEME = /^([a-z][a-z0-9+.-]*):(?=\S)/i;
/**
 * A link typed without a scheme: a host name followed by a path or query (`youtu.be/x`,
 * `evil.test/x`), or `www.` anything. A lone `Mr.Brightside` stays a search.
 */
const BARE_HOST = /^(?:www\.(?:[a-z0-9-]+\.)*[a-z]{2,}(?::\d+)?(?:[/?#]|$)|(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?[/?#])/i;

const fail = (error: RadioInputError): ClassifiedInput => ({ ok: false, error });
const ok = (input: RadioInput): ClassifiedInput => ({ ok: true, input });

/**
 * Checks what a person typed or pasted. A search query is anything that does not look like a link;
 * a link must be http(s) to an allowed host, without credentials or a port, and point at something
 * the radio plays. Video wins over playlist for `watch?v=…&list=…`: to import a playlist, paste
 * its playlist link.
 */
export function classifyRadioInput(raw: string): ClassifiedInput {
  const text = raw.trim();
  if (!text) return fail("empty");
  if (text.length > MAX_INPUT_CHARS) return fail("too_long");
  if (BAD_CHARS.test(text)) return fail("bad_characters");
  if (text.startsWith("-")) return fail("leading_dash");

  const scheme = SCHEME.exec(text)?.[1]?.toLowerCase();
  if (scheme === "spotify") return spotifyUri(text);
  if (scheme && scheme !== "http" && scheme !== "https") return fail("bad_scheme");
  if (scheme || text.startsWith("//") || BARE_HOST.test(text) || RADIO_HOSTS.includes(text.toLowerCase()))
    return classifyUrl(text);

  const query = text.replace(/\s+/g, " ");
  if (query.length > MAX_QUERY_CHARS) return fail("too_long");
  return ok({ kind: "search", query });
}

function classifyUrl(text: string): ClassifiedInput {
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(text) ? text : `https:${text.startsWith("//") ? "" : "//"}${text}`);
  } catch {
    return fail("unsupported_link");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return fail("bad_scheme");
  if (url.username || url.password || url.port) return fail("host_not_allowed");
  const host = url.hostname.toLowerCase();
  if (YOUTUBE_HOSTS.includes(host)) return youtubeUrl(host, url);
  if (SPOTIFY_HOSTS.includes(host)) return spotifyUrl(url);
  return fail("host_not_allowed");
}

function youtubeUrl(host: string, url: URL): ClassifiedInput {
  const parts = url.pathname.split("/").filter(Boolean);
  const video = (id: string | null | undefined) =>
    VideoId.safeParse(id).success ? ok({ kind: "youtube_video", video_id: id! }) : fail("unsupported_link");
  if (host === "youtu.be") return parts.length === 1 ? video(parts[0]) : fail("unsupported_link");
  if (parts.length === 1 && parts[0] === "watch") return video(url.searchParams.get("v"));
  if (parts.length === 2 && ["shorts", "embed", "v", "live"].includes(parts[0]!)) return video(parts[1]);
  if (parts.length === 1 && parts[0] === "playlist") {
    const list = url.searchParams.get("list");
    return PlaylistId.safeParse(list).success
      ? ok({ kind: "youtube_playlist", playlist_id: list! })
      : fail("unsupported_link");
  }
  return fail("unsupported_link");
}

/** `open.spotify.com/track/<id>`, also with a locale segment (`/intl-id/track/<id>`) and `?si=`. */
function spotifyUrl(url: URL): ClassifiedInput {
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0]?.startsWith("intl-")) parts.shift();
  if (parts.length !== 2) return fail("unsupported_link");
  return spotifyParts(parts[0]!, parts[1]!);
}

/** `spotify:track:<id>`, as the desktop app copies it. */
function spotifyUri(text: string): ClassifiedInput {
  const parts = text.split(":");
  if (parts.length !== 3) return fail("unsupported_link");
  return spotifyParts(parts[1]!, parts[2]!);
}

function spotifyParts(type: string, id: string): ClassifiedInput {
  const kind = SpotifyKind.safeParse(type);
  if (!kind.success || !SpotifyId.safeParse(id).success) return fail("unsupported_link");
  return ok({ kind: "spotify", type: kind.data, id });
}

/** Canonical links, built from checked ids only. */
export const youtubeWatchUrl = (videoId: string) => `https://www.youtube.com/watch?v=${videoId}`;
export const youtubePlaylistUrl = (playlistId: string) => `https://www.youtube.com/playlist?list=${playlistId}`;
export const spotifyUrlOf = (type: SpotifyKind, id: string) => `https://open.spotify.com/${type}/${id}`;
/** YouTube's own thumbnail for a video. Never a URL taken from a third party. */
export const youtubeThumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

/** Why a resolved candidate cannot be queued. */
export const CandidateProblem = z.enum(["too_long", "live", "banned", "not_found", "unknown_duration"]);
export type CandidateProblem = z.infer<typeof CandidateProblem>;

/**
 * One thing a resolution found: a YouTube video, or for a Spotify entry with no match, only its
 * label. `source_label` is what the person pasted resolved to ("Artist - Title" for Spotify).
 */
export const RadioCandidate = z.object({
  video_id: VideoId.nullable(),
  title: z.string().max(300),
  channel: z.string().max(200).nullable(),
  duration_s: z.int().min(0).nullable(),
  thumbnail_url: z.url().nullable(),
  source_label: z.string().max(300).nullable(),
  problem: CandidateProblem.nullable(),
});
export type RadioCandidate = z.infer<typeof RadioCandidate>;

export const RadioSource = z.enum(["search", "youtube", "youtube_playlist", "spotify"]);
export type RadioSource = z.infer<typeof RadioSource>;

export const sourceOf = (input: RadioInput): RadioSource =>
  input.kind === "search"
    ? "search"
    : input.kind === "youtube_video"
      ? "youtube"
      : input.kind === "youtube_playlist"
        ? "youtube_playlist"
        : "spotify";

/** `POST /api/radio/stations/:id/resolve` */
export const ResolveRequest = z.object({ input: z.string().max(MAX_INPUT_CHARS * 2) });
export const ResolveAccepted = z.object({ id: z.uuid() });
export type ResolveAccepted = z.infer<typeof ResolveAccepted>;

/** `GET /api/radio/resolutions/:id`. Poll until `status` is not `pending`. */
export const RadioResolution = z.object({
  id: z.uuid(),
  station: StationId,
  status: z.enum(["pending", "done", "failed"]),
  source: RadioSource,
  items: z.array(RadioCandidate),
  /** The playlist had more than `PLAYLIST_IMPORT_CAP` entries; only the first ones were read. */
  truncated: z.boolean(),
  error: z.string().nullable(),
});
export type RadioResolution = z.infer<typeof RadioResolution>;

/** `POST /api/radio/stations/:id/queue`: add some of a finished resolution's videos. */
export const QueueRequest = z.object({
  resolution_id: z.uuid(),
  video_ids: z.array(VideoId).min(1).max(PLAYLIST_IMPORT_CAP),
});
export type QueueRequest = z.infer<typeof QueueRequest>;

export const QueueRefusal = z.enum(["limit", "too_long", "banned", "unknown", "duplicate", "live"]);
export type QueueRefusal = z.infer<typeof QueueRefusal>;

export const RadioPerson = z.object({ sub: z.string(), name: z.string(), avatar_url: z.string().nullable() });
export type RadioPerson = z.infer<typeof RadioPerson>;

export const RadioTrack = z.object({
  id: z.int(),
  video_id: VideoId,
  title: z.string(),
  channel: z.string().nullable(),
  duration_s: z.int(),
  thumbnail_url: z.url(),
  source: RadioSource,
  source_label: z.string().nullable(),
  requested_by: RadioPerson,
  requested_at: z.iso.datetime(),
});
export type RadioTrack = z.infer<typeof RadioTrack>;

export const QueueResult = z.object({
  added: z.array(RadioTrack),
  refused: z.array(z.object({ video_id: VideoId, reason: QueueRefusal })),
});
export type QueueResult = z.infer<typeof QueueResult>;

/** The track on air. `started_at` is null for the second or two before the worker has audio. */
export const NowPlaying = RadioTrack.extend({
  started_at: z.iso.datetime().nullable(),
  /** Skip votes from people listening right now, and how many it takes. */
  votes: z.int(),
  votes_needed: z.int(),
  voters: z.array(z.string()),
  /** Nobody is listening, so the worker holds the track where it is until someone tunes in. */
  paused: z.boolean(),
});
export type NowPlaying = z.infer<typeof NowPlaying>;

export const RadioStation = z.object({
  id: StationId,
  name: z.string(),
  enabled: z.boolean(),
  max_pending_per_person: z.int(),
  max_track_seconds: z.int(),
  max_listeners: z.int(),
});
export type RadioStation = z.infer<typeof RadioStation>;

/**
 * Why the radio cannot be played, or null when it can. `off_globally`: `RADIO_ENABLED=false`.
 * `not_configured`: no stream worker is set up. `station_off`: an admin switched it off.
 */
export const RadioOffReason = z.enum(["off_globally", "not_configured", "station_off"]);
export type RadioOffReason = z.infer<typeof RadioOffReason>;

/** Everything a radio page shows. Sent on `GET /api/radio/stations/:id` and on the channel. */
export const RadioSnapshot = z.object({
  station: RadioStation,
  off: RadioOffReason.nullable(),
  now_playing: NowPlaying.nullable(),
  /** In play order: round robin between requesters, oldest first within each. */
  queue: z.array(RadioTrack),
  listeners: z.array(RadioPerson),
  server_time: z.iso.datetime(),
});
export type RadioSnapshot = z.infer<typeof RadioSnapshot>;

/** What the `radio:<station>` channel sends. Clients send nothing on it. */
export const RadioEvent = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("snapshot"), snapshot: RadioSnapshot }),
]);
export type RadioEvent = z.infer<typeof RadioEvent>;

/** `POST /api/radio/stations/:id/skip` */
export const SkipRequest = z.object({ track_id: z.int() });
export const SkipResult = z.object({
  skipped: z.boolean(),
  votes: z.int(),
  votes_needed: z.int(),
});
export type SkipResult = z.infer<typeof SkipResult>;

/** `POST /api/radio/stations/:id/listen`: a stream URL with a short-lived token in it. */
export const ListenGrant = z.object({ url: z.string().startsWith("/"), expires_at: z.iso.datetime() });
export type ListenGrant = z.infer<typeof ListenGrant>;
/** A listen token opens the stream for this long after it is issued. The stream itself may run for hours. */
export const LISTEN_TOKEN_TTL_S = 60;

/** `PATCH /api/radio/stations/:id` (admins). */
export const StationPatch = z
  .object({
    name: z.string().trim().min(1).max(40),
    enabled: z.boolean(),
    max_pending_per_person: z.int().min(1).max(PLAYLIST_IMPORT_CAP),
    max_track_seconds: z.int().min(MIN_TRACK_SECONDS_LIMIT).max(MAX_TRACK_SECONDS_LIMIT),
    max_listeners: z.int().min(1).max(500),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, "empty patch");
export type StationPatch = z.infer<typeof StationPatch>;

/** `POST /api/radio/stations` (admins). */
export const StationCreate = z.object({ id: StationId, name: z.string().trim().min(1).max(40) });
export type StationCreate = z.infer<typeof StationCreate>;

/**
 * A ban (admins). `link`: a YouTube or Spotify link, stored as the id it names, so every form of
 * the link matches. `keyword`: case-insensitive text matched against search queries, titles and
 * channels; `*` matches any run of characters.
 */
export const BanKind = z.enum(["link", "keyword"]);
export type BanKind = z.infer<typeof BanKind>;
/** Most `*` wildcards one keyword ban may hold, so a pattern stays cheap to match. */
export const MAX_BAN_WILDCARDS = 5;
export const BanInput = z.object({
  kind: BanKind,
  pattern: z
    .string()
    .trim()
    .min(2)
    .max(MAX_INPUT_CHARS)
    .refine((pattern) => pattern.split("*").length - 1 <= MAX_BAN_WILDCARDS, "too many wildcards"),
  reason: z.string().trim().max(200).default(""),
});
export type BanInput = z.infer<typeof BanInput>;
export const RadioBan = z.object({
  id: z.int(),
  kind: BanKind,
  /** For `link`: the id it was stored as (`yt:<id>`, `ytlist:<id>`, `spotify:<type>:<id>`). */
  pattern: z.string(),
  reason: z.string(),
  created_by: RadioPerson,
  created_at: z.iso.datetime(),
});
export type RadioBan = z.infer<typeof RadioBan>;

export const AuditAction = z.enum([
  "add",
  "remove",
  "clear",
  "vote",
  "skip",
  "play",
  "fail",
  "station",
  "ban",
  "unban",
  "banned_removed",
]);
export type AuditAction = z.infer<typeof AuditAction>;
export const RadioAuditEntry = z.object({
  id: z.int(),
  station: z.string().nullable(),
  action: AuditAction,
  actor: RadioPerson.nullable(),
  track_id: z.int().nullable(),
  detail: z.record(z.string(), z.unknown()),
  at: z.iso.datetime(),
});
export type RadioAuditEntry = z.infer<typeof RadioAuditEntry>;

/** The request errors the radio API answers with, as `{ error }`. */
export const RadioError = z.enum([
  ...RadioInputError.options,
  "radio_off",
  "banned",
  "limit",
  "rate_limited",
  "not_found",
  "forbidden",
  "not_listening",
  "not_ready",
  "full",
  "bad_request",
  "exists",
]);
export type RadioError = z.infer<typeof RadioError>;

// ---------------------------------------------------------------------------------------------
// Worker protocol. The worker calls the server on `<BASE_PATH>/radio/internal/*` and the server
// calls the worker; both send `Authorization: Bearer <RADIO_WORKER_SECRET>`.
// ---------------------------------------------------------------------------------------------

/** A track as the worker needs it: the id to report back, the checked video id, the length. */
export const WorkerTrack = z.object({
  id: z.int(),
  video_id: VideoId,
  title: z.string(),
  duration_s: z.int(),
});
export type WorkerTrack = z.infer<typeof WorkerTrack>;

/** `GET /radio/internal/stations`: stations the worker should run. */
export const WorkerStations = z.object({
  enabled: z.boolean(),
  stations: z.array(z.object({ id: StationId, enabled: z.boolean(), max_listeners: z.int() })),
});
export type WorkerStations = z.infer<typeof WorkerStations>;

/** `POST /radio/internal/stations/:id/sync`, about once a second while the station runs. */
export const WorkerSyncRequest = z.object({
  playing: z.object({ track_id: z.int(), elapsed_ms: z.int().min(0) }).nullable(),
  listeners: z.int().min(0),
});
export type WorkerSyncRequest = z.infer<typeof WorkerSyncRequest>;
export const WorkerSyncResponse = z.object({
  /** False: stop playing and end every stream now (kill switch). */
  enabled: z.boolean(),
  /** What the server holds as on air. A worker playing anything else stops it (a skip). */
  current_track_id: z.int().nullable(),
  /** The head of the queue, to fetch ahead for a short gap. Not on air until `start` says so. */
  next: WorkerTrack.nullable(),
  max_track_seconds: z.int(),
  max_listeners: z.int(),
});
export type WorkerSyncResponse = z.infer<typeof WorkerSyncResponse>;

/** `POST /radio/internal/stations/:id/start`: 200 with the track, or 409 when it is no longer next. */
export const WorkerStartRequest = z.object({ track_id: z.int() });
/** `POST /radio/internal/stations/:id/end` */
export const WorkerEndRequest = z.object({
  track_id: z.int(),
  outcome: z.enum(["finished", "failed"]),
  error: z.string().max(500).nullable().default(null),
});
export type WorkerEndRequest = z.infer<typeof WorkerEndRequest>;

/** Server to worker: `POST /resolve`. */
export const WorkerResolveRequest = z.object({
  input: RadioInput,
  limit: z.int().min(1).max(PLAYLIST_IMPORT_CAP),
  max_track_seconds: z.int(),
});
export type WorkerResolveRequest = z.infer<typeof WorkerResolveRequest>;
export const WorkerResolveResponse = z.object({
  items: z.array(RadioCandidate).max(PLAYLIST_IMPORT_CAP),
  truncated: z.boolean(),
});
export type WorkerResolveResponse = z.infer<typeof WorkerResolveResponse>;
