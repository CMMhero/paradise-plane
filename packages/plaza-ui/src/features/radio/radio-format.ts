import type {
  AuditAction,
  CandidateProblem,
  NowPlaying,
  QueueRefusal,
  RadioInputError,
  RadioNotice,
  RadioNoticeKind,
  RadioOffReason,
  RadioTrack,
} from "@plaza/contracts";
import { NOTICE_SHOW_MS } from "@plaza/contracts";
import { ApiError } from "../common/http";
import type { PlayerError, PlayerNote } from "./radio-player";

/** `3:05`, or `1:02:03` past an hour. Whole seconds, never negative. */
export function clock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** A track's length for a list: `LIVE` for a live item, `3:05` otherwise, empty when unknown. */
export const lengthLabel = (track: Pick<RadioTrack, "live" | "duration_s">): string =>
  track.live ? "LIVE" : track.duration_s === null ? "" : clock(track.duration_s);

/** Server time minus ours, measured when a snapshot arrived. Add it to `Date.now()` to read the server's clock. */
export const clockOffset = (serverTime: string, receivedAtMs: number) => Date.parse(serverTime) - receivedAtMs;

/** Seconds into the track at `nowMs`, on the server's clock, clamped to the track. Null before audio starts. */
export function elapsedSeconds(track: Pick<NowPlaying, "started_at" | "duration_s">, nowMs: number, offsetMs: number) {
  if (track.started_at === null) return null;
  const elapsed = Math.max(0, (nowMs + offsetMs - Date.parse(track.started_at)) / 1000);
  return track.duration_s === null ? elapsed : Math.min(track.duration_s, elapsed);
}

/** Total length of the timed tracks in a list, as `42:10`. Live items have no length and add nothing. */
export const queueLength = (queue: readonly Pick<RadioTrack, "duration_s">[]) =>
  clock(queue.reduce((sum, track) => sum + (track.duration_s ?? 0), 0));

/** Seconds into the track as a percent of its length; 0 for a live item or an unknown length. */
export const progressPercent = (elapsed: number | null, durationS: number | null) =>
  elapsed === null || durationS === null || durationS <= 0 ? 0 : Math.min(100, (elapsed / durationS) * 100);

export const NOTICE_COPY: Record<RadioNoticeKind, string> = {
  stream_dropped: "Stream lost, skipped",
  live_cap: "Live time limit reached",
  station_paused: "Station paused for the queue",
};

/** Whether a notice is still on screen at `nowMs` (our clock), measured on the server's clock through `offsetMs`. */
export function noticeVisible(notice: RadioNotice | null, nowMs: number, offsetMs: number): notice is RadioNotice {
  if (!notice) return false;
  const age = nowMs + offsetMs - Date.parse(notice.at);
  return age < NOTICE_SHOW_MS;
}

/** Songs this person may still add: the station's limit minus what they already have waiting. Admins have no limit. */
export function remainingAllowance(
  queue: readonly RadioTrack[],
  sub: string,
  maxPending: number,
  isAdmin: boolean,
): number {
  if (isAdmin) return Infinity;
  return Math.max(0, maxPending - queue.filter((track) => track.requested_by.sub === sub).length);
}

export const INPUT_ERROR_COPY: Record<RadioInputError, string> = {
  empty: "Type a song name or paste a link.",
  too_long: "That is too long. Keep it under 300 characters.",
  bad_characters: "That has characters the radio cannot read. Retype it.",
  leading_dash: "Do not start with a dash.",
  bad_scheme: "Only web links work here.",
  host_not_allowed: "That link is not allowed.",
  private_address: "That link points to a private address.",
  unsupported_link:
    "That link is not a song or playlist. Paste a video, playlist, or Spotify track, album or playlist.",
};

/** What went wrong with a request to the radio API, in plain words. */
export function apiErrorCopy(error: unknown): string {
  if (!(error instanceof ApiError)) return "Could not reach the radio. Try again.";
  const code = error.code ?? "";
  if (code in INPUT_ERROR_COPY) return INPUT_ERROR_COPY[code as RadioInputError];
  switch (code) {
    case "radio_off":
      return "The radio is switched off.";
    case "banned":
      return "That song or search is not allowed on the radio.";
    case "rate_limited":
      return "Slow down. Try again in a few seconds.";
    case "not_ready":
      return "That search is not ready yet. Try again.";
    case "forbidden":
      return "You cannot do that.";
    case "not_found":
      return "That is already gone.";
    case "not_listening":
      return "Press play and listen first, then vote.";
    case "full":
      return "The station is full. Try again soon.";
    case "exists":
      return "That already exists.";
    case "duplicate":
      return "Already in the queue.";
    case "rooms_full":
      return "All radio rooms are in use. Join one, or try again when one closes.";
    case "room_limit":
      return "You already have a room open. Close it to open another.";
    case "own_track":
      return "You cannot upvote your own song.";
    default:
      return error.status === 429 ? "Slow down. Try again in a few seconds." : "That did not go through. Try again.";
  }
}

export const maxMinutes = (maxTrackSeconds: number) => Math.round(maxTrackSeconds / 60);

export function problemCopy(problem: CandidateProblem, maxTrackSeconds: number): string {
  switch (problem) {
    case "too_long":
      return `Longer than ${maxMinutes(maxTrackSeconds)} min`;
    case "live":
      return "Live stream";
    case "banned":
      return "Not allowed on the radio";
    case "not_found":
      return "Not found";
    case "unknown_duration":
      return "Unknown length";
    case "upcoming":
      return "Not live yet";
    case "not_audio":
      return "Not an audio stream";
  }
}

export const REFUSAL_COPY: Record<QueueRefusal, string> = {
  limit: "You have reached your limit of queued songs",
  too_long: "Too long",
  banned: "Not allowed on the radio",
  unknown: "Could not be read",
  duplicate: "Already in the queue",
  live: "Live streams cannot be queued",
  upcoming: "Not live yet",
};

export const OFF_COPY: Record<RadioOffReason, string> = {
  off_globally: "The radio is switched off",
  not_configured: "The radio is not set up yet",
  station_off: "An admin switched this room off",
  no_capacity: "Too many rooms are open, so this one is paused",
};

/** The line under the play button for what the player is doing, or null when there is nothing to say. */
export function playerStatusCopy(
  status: "idle" | "connecting" | "playing" | "paused" | "error",
  error: PlayerError | null,
  note: PlayerNote | null = null,
) {
  if (status === "paused")
    return note === "other_tab" ? "Playing in another tab. Press play to hear it here." : "Paused";
  if (status === "playing" && note === "back_to_live") return "Back to live";
  if (status === "connecting") return "Connecting…";
  if (error === "radio_off") return "Radio is off";
  if (error === "closed") return "This room closed";
  if (error === "blocked") return "Your browser blocked the sound. Press play again.";
  if (error === "full") return "The station is full. Retrying…";
  if (status === "error") return "Lost the stream. Reconnecting…";
  return null;
}

export const AUDIT_COPY: Record<AuditAction, string> = {
  add: "added a song",
  remove: "removed a song",
  clear: "cleared the queue",
  vote: "voted to skip",
  skip: "skipped a song",
  play: "started a song",
  fail: "a song failed to play",
  station: "changed station settings",
  ban: "added a ban",
  unban: "removed a ban",
  banned_removed: "a banned song was removed",
  room_open: "opened a room",
  room_close: "closed a room",
  pause: "paused the room",
  resume: "resumed the room",
  upvote: "upvoted a song",
  settings: "changed radio settings",
  preset: "changed a station",
  autoplay: "changed the autoplay station",
};

/** The track title an audit entry carries in `detail`, when it has one. */
export function auditTitle(detail: Record<string, unknown>): string | null {
  return typeof detail.title === "string" && detail.title ? detail.title : null;
}

/** "You and Budi are listening", "You, Budi and 3 others are listening", "Budi is listening". */
export function listeningText(listeners: readonly { sub: string; name: string }[], you: string | null): string {
  const others = listeners.filter((person) => person.sub !== you).map((person) => person.name);
  others.sort((a, b) => a.localeCompare(b));
  const names = listeners.length > others.length ? ["You", ...others] : others;
  if (names.length === 0) return "";
  const verb = names.length === 1 && names[0] !== "You" ? "is" : "are";
  if (names.length <= 3) {
    const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
    return `${joined} ${verb} listening`;
  }
  const rest = names.length - 2;
  return `${names[0]}, ${names[1]} and ${rest} others are listening`;
}
