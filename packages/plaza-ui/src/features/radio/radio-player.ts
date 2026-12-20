import { ListenGrant } from "@plaza/contracts";
import { useSyncExternalStore } from "react";
import { ApiError, apiJson } from "../common/http";

/**
 * The listening side of the radio: one audio element for the whole visit, so the music keeps
 * playing while the person changes page. Pausing drops the live stream instead of pausing it, so
 * listening again joins the live edge with a fresh token rather than resuming old audio.
 *
 * The room the person joined is remembered per person in this browser (`lastListenKey`) until
 * they leave it. On the next load (`use`) the player joins it again by itself. A browser that
 * will not play sound before a click leaves it waiting in `resume`: the first click or key press
 * anywhere on the page (or the "Resume radio" button) starts it.
 */

export type PlayerStatus = "idle" | "connecting" | "playing" | "error";
/**
 * `radio_off`: stopped for good. `closed`: the room is gone. `full`: station at its listener
 * limit. `blocked`: the browser refused to play.
 */
export type PlayerError = "radio_off" | "closed" | "full" | "blocked" | "network";

export type PlayerState = {
  status: PlayerStatus;
  station: string | null;
  /** 0 to 100. */
  volume: number;
  muted: boolean;
  error: PlayerError | null;
  /** The stream dropped and a new attempt is scheduled. */
  retrying: boolean;
  /** A remembered room the browser would not start without a click: the next gesture plays it. */
  resume: string | null;
};

export const DEFAULT_VOLUME = 80;
/** Wait before the 1st, 2nd, ... retry; the last value repeats. */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;
/** A stream stuck buffering this long counts as dropped. */
export const STALL_MS = 10_000;
/** Playing this long without a drop resets the backoff. */
export const STABLE_MS = 10_000;

export const clampVolume = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

/** A saved volume, or the default when nothing usable is stored. */
export function parseVolume(raw: string | null): number {
  if (raw === null || raw.trim() === "") return DEFAULT_VOLUME;
  const value = Number(raw);
  return Number.isFinite(value) ? clampVolume(value) : DEFAULT_VOLUME;
}

/** Saved per person, so a shared computer keeps each person's own level. */
export const volumeKey = (sub: string) => `plaza-radio:${sub}:volume`;

/** The room the person is listening to, per person, so a reload joins it again. */
export const lastListenKey = (sub: string) => `plaza-radio:${sub}:last`;
/** A remembered room older than this is not rejoined: nobody wants yesterday's music at 8 a.m. */
export const RESUME_MAX_AGE_MS = 12 * 60 * 60_000;

export type LastListen = { station: string; at: number };

/** A stored last room, or null when nothing usable is there (junk, too old, or from the future). */
export function parseLastListen(raw: string | null, now: number): LastListen | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { station, at } = value as { station?: unknown; at?: unknown };
  if (typeof station !== "string" || station.length === 0 || station.length > 200) return null;
  if (typeof at !== "number" || !Number.isFinite(at) || at > now + 60_000 || now - at > RESUME_MAX_AGE_MS) return null;
  return { station, at };
}

/** The part of `HTMLAudioElement` the engine uses, so tests can hand in a fake. */
export type AudioLike = {
  src: string;
  volume: number;
  muted: boolean;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, listener: () => void): void;
};

export type PlayerDeps = {
  createAudio: () => AudioLike;
  fetchGrant: (station: string) => Promise<{ url: string; expires_at: string }>;
  storage: () => (Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>) | null;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  now?: () => number;
  /**
   * Calls `run` on the next click, tap or key press anywhere on the page, inside that gesture.
   * Returns the function that stops waiting. Without it, a blocked resume waits for the button.
   */
  onGesture?: (run: () => void) => () => void;
  /** Calls `run` as the page goes away (reload, close), to stamp the remembered room. */
  onPageHide?: (run: () => void) => void;
};

/** A primed grant is used only with at least this long left, so the stream opens well within it. */
export const GRANT_MARGIN_MS = 15_000;

const isRadioOff = (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === "radio_off";
const isGone = (error: unknown) => error instanceof ApiError && error.status === 404;
const isBlocked = (error: unknown) => (error as { name?: unknown } | null)?.name === "NotAllowedError";
const isAborted = (error: unknown) => (error as { name?: unknown } | null)?.name === "AbortError";

export function createRadioPlayer(deps: PlayerDeps) {
  let audio: AudioLike | null = null;
  let sub: string | null = null;
  let state: PlayerState = {
    status: "idle",
    station: null,
    volume: DEFAULT_VOLUME,
    muted: false,
    error: null,
    retrying: false,
    resume: null,
  };
  /** The person pressed play and has not paused: keep trying to stay connected. */
  let wanted = false;
  /** This attempt was started by the player (a reload), not a click: a refusal waits for a gesture. */
  let automatic = false;
  /** The remembered room was looked at already this visit. */
  let restored = false;
  let stopWaiting: (() => void) | null = null;
  /** A stream URL is set on the element. Events from a stream we already dropped are ignored. */
  let attached = false;
  let generation = 0;
  let attempt = 0;
  let retryTimer: unknown = null;
  let stallTimer: unknown = null;
  let stableTimer: unknown = null;
  const listeners = new Set<() => void>();
  const now = deps.now ?? Date.now;
  /** A listen grant fetched ahead, so a click can start the audio without waiting on the network. */
  let primed: { station: string; url: string; expiresAt: number } | null = null;
  let priming: Promise<void> | null = null;

  const takePrimed = (station: string): string | null => {
    const grant = primed;
    primed = null;
    return grant && grant.station === station && grant.expiresAt - now() > GRANT_MARGIN_MS ? grant.url : null;
  };

  const publish = (patch: Partial<PlayerState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };

  const clear = (handle: unknown) => {
    if (handle !== null) deps.clearTimer(handle);
    return null;
  };
  const clearTimers = () => {
    retryTimer = clear(retryTimer);
    stallTimer = clear(stallTimer);
    stableTimer = clear(stableTimer);
  };

  function detach() {
    attached = false;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }

  function dropped() {
    if (!wanted || !attached) return;
    stallTimer = clear(stallTimer);
    stableTimer = clear(stableTimer);
    detach();
    scheduleRetry("network");
  }

  function element(): AudioLike {
    if (audio) return audio;
    const created = deps.createAudio();
    audio = created;
    created.volume = state.volume / 100;
    created.muted = state.muted;
    created.addEventListener("playing", () => {
      if (!wanted || !attached) return;
      stallTimer = clear(stallTimer);
      stableTimer = clear(stableTimer);
      stableTimer = deps.setTimer(() => {
        stableTimer = null;
        attempt = 0;
      }, STABLE_MS);
      publish({ status: "playing", error: null, retrying: false });
    });
    for (const type of ["error", "ended"]) created.addEventListener(type, dropped);
    for (const type of ["stalled", "waiting"]) {
      created.addEventListener(type, () => {
        if (!wanted || !attached || stallTimer !== null) return;
        stallTimer = deps.setTimer(() => {
          stallTimer = null;
          dropped();
        }, STALL_MS);
      });
    }
    return created;
  }

  const storage = () => {
    try {
      return deps.storage();
    } catch {
      return null;
    }
  };

  /** Remembers the room being listened to, for the next load. */
  function remember(station: string) {
    if (!sub) return;
    try {
      storage()?.setItem(lastListenKey(sub), JSON.stringify({ station, at: now() } satisfies LastListen));
    } catch {
      // Blocked storage: the room is simply not rejoined next time.
    }
  }

  function forget() {
    if (!sub) return;
    try {
      const store = storage();
      if (store?.removeItem) store.removeItem(lastListenKey(sub));
      else store?.setItem(lastListenKey(sub), "");
    } catch {
      // Nothing to forget.
    }
  }

  function cancelResume() {
    stopWaiting?.();
    stopWaiting = null;
    if (state.resume !== null) publish({ resume: null });
  }

  function halt(error: PlayerError | null) {
    wanted = false;
    automatic = false;
    generation++;
    attempt = 0;
    clearTimers();
    detach();
    // A room that is gone or switched off is not rejoined next time.
    if (error === "closed" || error === "radio_off") forget();
    publish({ status: error ? "error" : "idle", error, retrying: false });
  }

  /** The browser refused to start the remembered room on its own: wait for the person's first gesture. */
  function waitForGesture(station: string) {
    wanted = false;
    automatic = false;
    generation++;
    attempt = 0;
    clearTimers();
    detach();
    publish({ status: "idle", error: null, retrying: false, resume: station });
    // A grant in hand lets the gesture start the audio without a network wait (Safari needs that).
    player.prime(station);
    stopWaiting?.();
    stopWaiting = deps.onGesture?.(() => player.resumeNow()) ?? null;
  }

  function scheduleRetry(error: PlayerError) {
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]!;
    attempt++;
    publish({ status: "error", error, retrying: true });
    retryTimer = clear(retryTimer);
    retryTimer = deps.setTimer(() => {
      retryTimer = null;
      void connect();
    }, delay);
  }

  async function connect() {
    const station = state.station;
    if (!station || !wanted) return;
    const mine = ++generation;
    clearTimers();
    publish({ status: "connecting", retrying: false });
    // With a primed grant nothing is awaited before `play()`, so it runs inside the click that
    // called `play`. Safari refuses `play()` once a network wait has broken the user gesture.
    let url = takePrimed(station);
    if (url === null) {
      try {
        url = (await deps.fetchGrant(station)).url;
      } catch (error) {
        if (mine !== generation) return;
        if (isRadioOff(error)) return halt("radio_off");
        if (isGone(error)) return halt("closed");
        return scheduleRetry(error instanceof ApiError && error.code === "full" ? "full" : "network");
      }
      if (mine !== generation) return;
    }
    const target = element();
    attached = true;
    target.src = url;
    try {
      await target.play();
      automatic = false;
    } catch (error) {
      if (mine !== generation || isAborted(error)) return;
      if (isBlocked(error)) return automatic ? waitForGesture(station) : halt("blocked");
      attached = false;
      detach();
      return scheduleRetry("network");
    }
  }

  const applyVolume = () => {
    if (!audio) return;
    audio.volume = state.volume / 100;
    audio.muted = state.muted;
  };

  const saveVolume = () => {
    if (!sub) return;
    try {
      storage()?.setItem(volumeKey(sub), String(state.volume));
    } catch {
      // Storage can be blocked. The level still works for this visit.
    }
  };

  deps.onPageHide?.(() => {
    if (wanted && state.station) remember(state.station);
  });

  const player = {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => state,
    /**
     * Load this person's saved volume, and on the first call of the visit join the room they were
     * listening to (see `restore`). Does nothing when already loaded for them.
     */
    use(person: string) {
      if (sub === person) return;
      sub = person;
      let raw: string | null = null;
      try {
        raw = storage()?.getItem(volumeKey(person)) ?? null;
      } catch {
        // Blocked storage: the default level.
      }
      publish({ volume: parseVolume(raw) });
      applyVolume();
      player.restore();
    },
    /**
     * Joins the room remembered for this person, once per visit, unless something already plays.
     * Plays at once where the browser allows it; otherwise waits in `resume` for a gesture.
     */
    restore() {
      if (restored || !sub) return;
      restored = true;
      if (wanted || state.resume !== null) return;
      let raw: string | null = null;
      try {
        raw = storage()?.getItem(lastListenKey(sub)) ?? null;
      } catch {
        return;
      }
      const last = parseLastListen(raw, now());
      if (!last) {
        if (raw) forget();
        return;
      }
      wanted = true;
      automatic = true;
      attempt = 0;
      publish({ station: last.station, error: null });
      void connect();
    },
    /** Starts the room waiting in `resume`. Call it from a click or key handler; does nothing otherwise. */
    resumeNow() {
      const station = state.resume;
      if (station === null) return;
      player.play(station);
      // Still refused (Safari after a network wait): keep waiting for the next gesture, no error.
      automatic = true;
    },
    /**
     * Fetches a listen grant ahead of a click, so `play` can start the audio at once. The page
     * calls it on load and about every 40 seconds while not playing. Failures are ignored; `play`
     * then fetches its own grant.
     */
    prime(station: string) {
      if (primed && primed.station === station && primed.expiresAt - now() > GRANT_MARGIN_MS * 2) return;
      if (priming) return;
      priming = deps
        .fetchGrant(station)
        .then((grant) => {
          primed = { station, url: grant.url, expiresAt: Date.parse(grant.expires_at) };
        })
        .catch(() => {})
        .finally(() => {
          priming = null;
        });
    },
    /** Must run inside a click or key handler. Starts, or restarts on another station. Remembered for the next load. */
    play(station: string) {
      cancelResume();
      restored = true;
      wanted = true;
      automatic = false;
      attempt = 0;
      detach();
      remember(station);
      publish({ station, error: null });
      void connect();
    },
    /** Leaves: drops the live stream and forgets the room. Listening again joins the live edge with a new token. */
    pause() {
      cancelResume();
      restored = true;
      forget();
      halt(null);
    },
    /** The station went off (snapshot `off` is set): stop and say why. */
    noteOff(station: string, off: string | null) {
      if (off === null) return;
      if (state.resume === station) {
        cancelResume();
        forget();
      }
      if (wanted && state.station === station) halt("radio_off");
    },
    /** The room was closed: stop if it is the one playing. */
    noteClosed(station: string) {
      if (state.resume === station) {
        cancelResume();
        forget();
      }
      if (wanted && state.station === station) halt("closed");
    },
    setVolume(value: number) {
      const volume = clampVolume(value);
      publish({ volume, muted: volume > 0 ? false : state.muted });
      applyVolume();
      saveVolume();
    },
    setMuted(muted: boolean) {
      publish({ muted });
      applyVolume();
    },
  };
  return player;
}

/**
 * Events that carry user activation, so `play()` inside them is allowed. Not `pointerdown`: a
 * touch only activates the page when it ends.
 */
const GESTURES = ["click", "keydown", "touchend"] as const;

/** The next click, tap or key press on the page, in the capture phase so nothing can swallow it. */
function onFirstGesture(run: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const options = { capture: true } as const;
  const stop = () => {
    for (const type of GESTURES) window.removeEventListener(type, handle, options);
  };
  function handle() {
    stop();
    run();
  }
  for (const type of GESTURES) window.addEventListener(type, handle, options);
  return stop;
}

export const radioPlayer = createRadioPlayer({
  createAudio: () => {
    const created = new Audio();
    created.preload = "none";
    return created;
  },
  fetchGrant: (station) =>
    apiJson(ListenGrant, `/radio/stations/${encodeURIComponent(station)}/listen`, { method: "POST" }),
  storage: () => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  },
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  onGesture: onFirstGesture,
  onPageHide: (run) => {
    if (typeof window !== "undefined") window.addEventListener("pagehide", run);
  },
});

const subscribe = (listener: () => void) => radioPlayer.subscribe(listener);
const snapshot = () => radioPlayer.snapshot();

export const useRadioPlayer = () => useSyncExternalStore(subscribe, snapshot);
