import { useEffect } from "react";
import { playerPhase, radioPlayer, useRadioPlayer, type PlayerState } from "./radio-player";
import { useRadioSnapshot } from "./use-radio";

/**
 * Keyboard, headphone and lock-screen control of the radio: the media Play/Pause key and Space on
 * the radio page, and the Media Session API (metadata plus play, pause and stop handlers) so
 * headphones and the OS media controls pause and resume it.
 */

export type RadioKeyAction = "toggle" | "pause" | "play";

export type KeyEventLike = {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
  target: EventTarget | { closest?: (selector: string) => unknown } | null;
};

/** Anything where Space types a space or presses the thing that has focus. */
const INTERACTIVE = [
  "input",
  "textarea",
  "select",
  "button",
  "a[href]",
  "summary",
  '[contenteditable]:not([contenteditable="false"])',
  ...[
    "button",
    "link",
    "checkbox",
    "switch",
    "slider",
    "menuitem",
    "tab",
    "option",
    "combobox",
    "textbox",
    "radio",
  ].map((role) => `[role="${role}"]`),
].join(",");

export const isInteractiveTarget = (target: KeyEventLike["target"]): boolean =>
  Boolean((target as { closest?: (selector: string) => unknown } | null)?.closest?.(INTERACTIVE));

/**
 * What a key press asks of the radio. The media keys always count. Space counts only on its own,
 * once, and not while the person types or has a button, link or control focused (where Space
 * already does something).
 */
export function radioKeyAction(event: KeyEventLike): RadioKeyAction | null {
  if (event.defaultPrevented) return null;
  if (event.key === "MediaPlayPause") return "toggle";
  if (event.key === "MediaPause") return "pause";
  if (event.key === "MediaPlay") return "play";
  if (event.key !== " " && event.code !== "Space") return null;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return null;
  return isInteractiveTarget(event.target) ? null : "toggle";
}

type Controls = Pick<typeof radioPlayer, "toggle" | "pause" | "resume" | "resumeNow" | "play" | "stop"> & {
  snapshot: () => PlayerState;
};

/**
 * Carries out `action` on the player. `station` is the room open on the page: it is played only
 * when nothing is playing or paused. Returns whether anything was done, so the caller knows to
 * swallow the key.
 */
export function runRadioAction(
  action: RadioKeyAction,
  station: string | null,
  player: Controls = radioPlayer,
): boolean {
  const state = player.snapshot();
  const phase = playerPhase(state);
  if (action === "pause") {
    if (phase !== "playing") return false;
    player.pause();
    return true;
  }
  if (action === "play") {
    if (phase === "paused") player.resume();
    else if (state.resume !== null) player.resumeNow();
    else if (phase === "off" && (station ?? state.station)) player.play((station ?? state.station)!);
    else return false;
    return true;
  }
  if (phase === "off" && state.resume === null && station === null) return false;
  player.toggle(station ?? undefined);
  return true;
}

/** Space and the media keys on the radio page. `station` is the open room, if any. */
export function useRadioKeys(station: string | null) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = radioKeyAction(event);
      if (action && runRadioAction(action, station)) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [station]);
}

// --- Media Session ------------------------------------------------------------------------------

export type MediaSessionLike = {
  metadata: unknown;
  playbackState: "none" | "paused" | "playing";
  setActionHandler(action: string, handler: (() => void) | null): void;
};

export type MediaMeta = { title: string; artist: string; album: string; artwork: string | null };

/** Metadata and playback state for the OS controls. `Metadata` is the browser's `MediaMetadata`. */
export function syncMediaSession(
  session: MediaSessionLike,
  state: Pick<PlayerState, "status" | "retrying" | "station">,
  meta: MediaMeta | null,
  Metadata: new (init: { title: string; artist: string; album: string; artwork?: { src: string }[] }) => unknown,
) {
  const phase = playerPhase(state);
  session.playbackState = phase === "playing" ? "playing" : phase === "paused" ? "paused" : "none";
  session.metadata =
    phase === "off" || !meta
      ? null
      : new Metadata({
          title: meta.title,
          artist: meta.artist,
          album: meta.album,
          ...(meta.artwork ? { artwork: [{ src: meta.artwork }] } : {}),
        });
}

/** Headphone and lock-screen buttons. Returns the function that removes them. */
export function installMediaHandlers(session: MediaSessionLike, player: Controls = radioPlayer): () => void {
  const handlers: Record<string, () => void> = {
    play: () => void runRadioAction("play", null, player),
    pause: () => void runRadioAction("pause", null, player),
    stop: () => player.stop(),
  };
  const set = (action: string, handler: (() => void) | null) => {
    try {
      session.setActionHandler(action, handler);
    } catch {
      // A browser without this action: nothing to bind.
    }
  };
  for (const [action, handler] of Object.entries(handlers)) set(action, handler);
  return () => {
    for (const action of Object.keys(handlers)) set(action, null);
  };
}

/** What the lock screen shows for a snapshot: the track (or autoplay station) and the room. */
export function mediaMetaOf(
  snapshot: {
    station: { name: string };
    now_playing: {
      title: string;
      channel: string | null;
      stream_title: string | null;
      thumbnail_url: string | null;
    } | null;
    autoplay: { on_air: boolean; title: string | null; preset: { name: string } } | null;
  } | null,
): MediaMeta | null {
  if (!snapshot) return null;
  const track = snapshot.now_playing;
  const onAir = !track && snapshot.autoplay?.on_air ? snapshot.autoplay : null;
  return {
    title: track?.title ?? onAir?.preset.name ?? snapshot.station.name,
    artist: track?.channel ?? track?.stream_title ?? onAir?.title ?? "",
    album: snapshot.station.name,
    artwork: track?.thumbnail_url ?? null,
  };
}

/**
 * Keeps the OS media controls in step with the radio while a room is selected. Renders nothing;
 * mount it where the player already is (the header menu). The snapshot it reads is the one the
 * chip and pages share, so it costs no extra request.
 */
export function RadioMediaSession({ station }: { station: string }) {
  const player = useRadioPlayer();
  const data = useRadioSnapshot(station).data;
  const meta = mediaMetaOf(data ?? null);
  const session = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;

  useEffect(() => {
    if (!session) return;
    return installMediaHandlers(session as unknown as MediaSessionLike);
  }, [session]);

  const { title, artist, album, artwork } = meta ?? { title: "", artist: "", album: "", artwork: null };
  useEffect(() => {
    if (!session || typeof MediaMetadata === "undefined") return;
    syncMediaSession(
      session as unknown as MediaSessionLike,
      player,
      meta ? { title, artist, album, artwork } : null,
      MediaMetadata as never,
    );
    // `meta` is rebuilt every render; its four fields are the real inputs.
  }, [session, player.status, player.retrying, player.station, title, artist, album, artwork]);
  return null;
}
