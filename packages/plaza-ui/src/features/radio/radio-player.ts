import { ListenGrant } from "@plaza/contracts";
import { useSyncExternalStore } from "react";
import { ApiError, apiJson } from "../common/http";

/**
 * The listening side of the radio: one audio element for the whole visit, so the music keeps
 * playing while the person changes page.
 *
 * Pause really pauses. The room stays selected and the status is `paused`. The stream is held
 * open (the person still counts as joined, the element keeps what it buffered):
 * - for `PAUSE_WINDOW_MS`, pressing play carries on where it stopped, from what the element
 *   buffered. Rooms and 24/7 stations are endless streams with no DVR, so that is all the "window"
 *   there is, and a live feed (a live item, an autoplay station, a 24/7 station) never resumes in
 *   place: it rejoins the live edge;
 * - past the window, or when the stream broke while paused, play opens a fresh stream at the live
 *   edge and says so (`note: "back_to_live"`), never an error;
 * - after `PAUSE_DROP_MS` the stream is dropped and the person stops counting as joined. The
 *   `paused` state stays, so one click still resumes (live edge). Reloading the page while paused
 *   restores that state without starting any sound.
 * `stop` is the old pause: leave the room and forget it.
 *
 * The room the person joined is remembered per person in this browser (`lastListenKey`) until
 * they leave it. On the next load (`use`) the player joins it again by itself. A browser that
 * will not play sound before a click leaves it waiting in `resume`: the first click or key press
 * anywhere on the page (or the "Resume radio" button) starts it.
 *
 * One tab of the browser has the sound (`takeTurn`, a Web Lock, so a closed or crashed tab lets go of
 * it by itself). Pressing play takes it over: the tab that played goes quiet, still on its room
 * (`paused`, `note: "other_tab"`). What starts by itself, a new tab or a reload, never takes it from a
 * tab that plays.
 */

export type PlayerStatus = "idle" | "connecting" | "playing" | "paused" | "error";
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
  /** While `paused`: the stream is still open, so the person still counts as joined. */
  held: boolean;
  /** When the person paused (our clock), so pages freeze their clocks there; null unless `paused`. */
  pausedAt: number | null;
  /** Something worth telling after a resume: it rejoined the live edge instead of carrying on. */
  note: PlayerNote | null;
};

export type PlayerNote = "back_to_live" | "other_tab";

export const DEFAULT_VOLUME = 80;
/** Wait before the 1st, 2nd, ... retry; the last value repeats. */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;
/** A stream stuck buffering this long counts as dropped. */
export const STALL_MS = 10_000;
/** Playing this long without a drop resets the backoff. */
export const STABLE_MS = 10_000;
/** A pause this short resumes where it stopped (what the element buffered); a longer one rejoins live. */
export const PAUSE_WINDOW_MS = 60_000;
/** A pause this long drops the stream; the paused state stays. */
export const PAUSE_DROP_MS = 5 * 60_000;
/** "Back to live" is shown this long after a resume. */
export const NOTE_MS = 8_000;

/**
 * What the player is doing for `station` (or for whatever room it has when `station` is omitted):
 * `playing` (connecting, playing or reconnecting), `paused`, or `off`. Pages show Pause while
 * `playing`, Play while `paused`, and a Leave button for both.
 */
export type PlayerPhase = "off" | "playing" | "paused";
export function playerPhase(
  state: Pick<PlayerState, "status" | "retrying" | "station">,
  station: string | null = state.station,
): PlayerPhase {
  if (station === null || state.station !== station) return "off";
  if (state.status === "paused") return "paused";
  if (state.status === "connecting" || state.status === "playing" || (state.status === "error" && state.retrying))
    return "playing";
  return "off";
}

/** Whether this player state counts as being in the room: playing, connecting, retrying, or paused with the stream still held. */
export const isJoinedState = (state: Pick<PlayerState, "status" | "retrying" | "held">): boolean =>
  state.status === "connecting" ||
  state.status === "playing" ||
  (state.status === "error" && state.retrying) ||
  (state.status === "paused" && state.held);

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

export type LastListen = { station: string; at: number; paused?: boolean };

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
  const { station, at, paused } = value as { station?: unknown; at?: unknown; paused?: unknown };
  if (typeof station !== "string" || station.length === 0 || station.length > 200) return null;
  if (typeof at !== "number" || !Number.isFinite(at) || at > now + 60_000 || now - at > RESUME_MAX_AGE_MS) return null;
  return paused === true ? { station, at, paused: true } : { station, at };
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
  /**
   * Asks for the browser's one turn to play sound. With `steal` it is taken from the tab that has it;
   * without, `answer(false)` says another tab plays. `lost` runs when another tab takes it later.
   * Returns the function that lets go. Without this dependency every tab plays on its own.
   */
  takeTurn?: (steal: boolean, answer: (got: boolean) => void, lost: () => void) => () => void;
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
    held: false,
    pausedAt: null,
    note: null,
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
  let windowTimer: unknown = null;
  let dropTimer: unknown = null;
  let noteTimer: unknown = null;
  /** The held stream can still resume in place: inside the window and not broken. */
  let resumable = false;
  /** The next `playing` event is a rejoin of the live edge after a pause: say so. */
  let rejoined = false;
  /** Resumed in place from the buffer: if that stream ends, the reconnect that follows rejoins live. */
  let lagging = false;
  /** Which stations are live feeds (no place to resume in), as the pages report from their snapshots. */
  const liveFeeds = new Set<string>();
  const listeners = new Set<() => void>();
  /** This tab's turn to play sound, or its request for one. */
  let turn: { release: () => void } | null = null;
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
  const clearPauseTimers = () => {
    windowTimer = clear(windowTimer);
    dropTimer = clear(dropTimer);
    resumable = false;
  };

  /** Back to a state with no pause: forgets the held stream and clears the paused fields. */
  const unpause = (): Partial<PlayerState> => {
    clearPauseTimers();
    return { held: false, pausedAt: null };
  };

  function detach() {
    attached = false;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }

  function dropTurn() {
    const mine = turn;
    turn = null;
    mine?.release();
  }

  /** Asks for the turn; `answer` is not called when something else happened here in the meantime. */
  function askTurn(steal: boolean, answer: (got: boolean) => void) {
    dropTurn();
    if (!deps.takeTurn) return answer(true);
    const mine = { release: () => {} };
    turn = mine;
    mine.release = deps.takeTurn(
      steal,
      (got) => {
        if (turn === mine) answer(got);
      },
      () => {
        if (turn !== mine) return;
        turn = null;
        yieldTo(state.station);
      },
    );
  }

  /** Another tab plays: be quiet here, on `station`, and leave what is remembered to that tab. */
  function yieldTo(station: string | null) {
    wanted = false;
    automatic = false;
    rejoined = false;
    lagging = false;
    generation++;
    attempt = 0;
    clearTimers();
    clearPauseTimers();
    noteTimer = clear(noteTimer);
    dropTurn();
    detach();
    if (station === null) return;
    publish({
      station,
      status: "paused",
      error: null,
      retrying: false,
      held: false,
      pausedAt: now(),
      note: "other_tab",
    });
  }

  function dropped() {
    if (state.status === "paused") {
      // The held stream broke while paused (the server drops a listener that does not read, or the
      // network went). No error and no retry: stay paused, and play will open a fresh stream.
      if (attached) {
        detach();
        clearPauseTimers();
        publish({ held: false });
      }
      return;
    }
    if (!wanted || !attached) return;
    if (lagging) {
      lagging = false;
      rejoined = true;
    }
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
      const note = rejoined ? "back_to_live" : state.note;
      if (rejoined) {
        rejoined = false;
        noteTimer = clear(noteTimer);
        noteTimer = deps.setTimer(() => {
          noteTimer = null;
          if (state.note !== null) publish({ note: null });
        }, NOTE_MS);
      }
      publish({ status: "playing", error: null, retrying: false, note });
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
  function remember(station: string, paused = false) {
    if (!sub) return;
    try {
      storage()?.setItem(
        lastListenKey(sub),
        JSON.stringify((paused ? { station, at: now(), paused: true } : { station, at: now() }) satisfies LastListen),
      );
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
    rejoined = false;
    lagging = false;
    generation++;
    attempt = 0;
    clearTimers();
    clearPauseTimers();
    noteTimer = clear(noteTimer);
    dropTurn();
    detach();
    // A room that is gone or switched off is not rejoined next time.
    if (error === "closed" || error === "radio_off") forget();
    publish({
      status: error ? "error" : "idle",
      error,
      retrying: false,
      held: false,
      pausedAt: null,
      note: null,
    });
  }

  /** The browser refused to start the remembered room on its own: wait for the person's first gesture. */
  function waitForGesture(station: string) {
    wanted = false;
    automatic = false;
    generation++;
    attempt = 0;
    clearTimers();
    dropTurn();
    detach();
    publish({ status: "idle", error: null, retrying: false, resume: station, ...unpause() });
    // A grant in hand lets the gesture start the audio without a network wait (Safari needs that).
    player.prime(station);
    stopWaiting?.();
    // Any click on the page does this, so it must not take the sound from a tab that plays.
    stopWaiting = deps.onGesture?.(() => resumeWaiting(false)) ?? null;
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
    publish({ status: "connecting", retrying: false, ...unpause() });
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

  /** Starts the room waiting in `resume`. */
  function resumeWaiting(steal: boolean) {
    const station = state.resume;
    if (station === null) return;
    start(station, steal);
    // Still refused (Safari after a network wait): keep waiting for the next gesture, no error.
    if (wanted) automatic = true;
  }

  /** Joins `station` now. The sound starts inside the click; the answer about the turn follows at once. */
  function start(station: string, steal: boolean) {
    cancelResume();
    restored = true;
    wanted = true;
    automatic = false;
    rejoined = false;
    lagging = false;
    attempt = 0;
    noteTimer = clear(noteTimer);
    detach();
    remember(station);
    publish({ station, error: null, note: null, ...unpause() });
    askTurn(steal, (got) => {
      if (!got) yieldTo(station);
    });
    if (wanted) void connect();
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
    if (!state.station) return;
    if (state.note === "other_tab") return;
    if (state.status === "paused") remember(state.station, true);
    else if (wanted) remember(state.station);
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
      if (last.paused) {
        // Reloaded while paused: show the paused room and start nothing. A click resumes, with a
        // grant already waiting so Safari plays inside it.
        publish({ station: last.station, status: "paused", error: null, held: false, pausedAt: now() });
        player.prime(last.station);
        return;
      }
      askTurn(false, (got) => {
        if (!got) return yieldTo(last.station);
        wanted = true;
        automatic = true;
        attempt = 0;
        publish({ station: last.station, error: null });
        void connect();
      });
    },
    /** Starts the room waiting in `resume`. Call it from a click or key handler; does nothing otherwise. */
    resumeNow() {
      resumeWaiting(true);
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
      // Play on the room that is paused is a resume.
      if (state.status === "paused" && state.station === station) return player.resume();
      start(station, true);
    },
    /**
     * Pauses for real: the room stays selected, the status is `paused`, and the stream stays open
     * for a while (see the top of this file). Does nothing unless the radio is playing, connecting
     * or reconnecting. Remembered as paused, so a reload shows it paused.
     */
    pause() {
      const station = state.station;
      if (!wanted || station === null) return;
      cancelResume();
      restored = true;
      const holding = attached && state.status === "playing" && audio !== null;
      wanted = false;
      automatic = false;
      rejoined = false;
      lagging = false;
      generation++;
      attempt = 0;
      clearTimers();
      clearPauseTimers();
      dropTurn();
      if (holding) {
        audio!.pause();
        // A live feed has nowhere to resume in: what the element buffered is old by the time play is pressed.
        resumable = !liveFeeds.has(station);
        windowTimer = deps.setTimer(() => {
          windowTimer = null;
          resumable = false;
        }, PAUSE_WINDOW_MS);
        dropTimer = deps.setTimer(() => {
          dropTimer = null;
          detach();
          publish({ held: false });
        }, PAUSE_DROP_MS);
      } else detach();
      remember(station, true);
      publish({ status: "paused", error: null, retrying: false, held: holding, pausedAt: now(), note: null });
    },
    /**
     * Plays again after `pause`. Must run inside a click or key handler. Inside the pause window it
     * carries on from what the stream buffered; otherwise (past the window, a live feed, a stream
     * that broke, a reload) it opens a fresh stream at the live edge and sets `note: "back_to_live"`.
     */
    resume() {
      const station = state.station;
      if (state.status !== "paused" || station === null) return;
      cancelResume();
      restored = true;
      const inPlace = resumable && attached && audio !== null;
      clearPauseTimers();
      wanted = true;
      automatic = false;
      attempt = 0;
      remember(station);
      askTurn(true, () => {});
      if (inPlace) {
        const mine = ++generation;
        lagging = true;
        publish({ status: "connecting", error: null, held: false, pausedAt: null, note: null });
        audio!.play().catch((error: unknown) => {
          if (mine !== generation || isAborted(error)) return;
          // The held stream would not start again: rejoin the live edge instead.
          lagging = false;
          detach();
          rejoined = true;
          void connect();
        });
        return;
      }
      detach();
      // Coming from another tab nothing was missed here, so there is nothing to say about it.
      rejoined = state.note !== "other_tab";
      publish({ error: null, held: false, pausedAt: null, note: null });
      void connect();
    },
    /** Pause when playing, resume when paused, play `station` (or the last one) when idle. For keys and headphones. */
    toggle(station?: string) {
      if (state.status === "paused") return player.resume();
      if (state.resume !== null) return player.resumeNow();
      if (wanted) return player.pause();
      const target = state.station ?? station;
      if (target) player.play(target);
    },
    /** Leaves: drops the stream and forgets the room. Listening again joins the live edge with a new token. */
    stop() {
      cancelResume();
      restored = true;
      forget();
      halt(null);
    },
    /** A page's snapshot says whether `station` is a live feed (a live item, an autoplay station or a 24/7 station). */
    noteLive(station: string, live: boolean) {
      if (live) liveFeeds.add(station);
      else liveFeeds.delete(station);
    },
    /** The station went off (snapshot `off` is set): stop and say why. */
    noteOff(station: string, off: string | null) {
      if (off === null) return;
      if (state.resume === station) {
        cancelResume();
        forget();
      }
      if ((wanted || state.status === "paused") && state.station === station) halt("radio_off");
    },
    /** The room was closed: stop if it is the one playing. */
    noteClosed(station: string) {
      if (state.resume === station) {
        cancelResume();
        forget();
      }
      if ((wanted || state.status === "paused") && state.station === station) halt("closed");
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

/** The turn to play sound, as a Web Lock all tabs of this browser share. Browsers without locks play in each tab. */
function takeSoundTurn(steal: boolean, answer: (got: boolean) => void, lost: () => void): () => void {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) {
    answer(true);
    return () => {};
  }
  let had = false;
  let released = false;
  let letGo = () => {};
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  locks
    .request("plaza-radio-sound", steal ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (released) return;
      had = lock !== null;
      answer(had);
      return had ? held : undefined;
    })
    .catch(() => {
      if (released) return;
      // Taken by another tab, or a browser that has locks but refuses them here.
      if (had) lost();
      else answer(true);
    });
  return () => {
    released = true;
    letGo();
  };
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
  takeTurn: takeSoundTurn,
});

const subscribe = (listener: () => void) => radioPlayer.subscribe(listener);
const snapshot = () => radioPlayer.snapshot();

export const useRadioPlayer = () => useSyncExternalStore(subscribe, snapshot);
