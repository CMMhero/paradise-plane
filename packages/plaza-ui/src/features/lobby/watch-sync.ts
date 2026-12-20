import { WATCH_DRIFT_S, watchPosition } from "@plaza/contracts";
import type { HeardWatch } from "./watch-store";
import { YT_STATE, type PlayerLike } from "./youtube-api";

/**
 * Keeping one browser's player in step with the room (watch together). The server sends an
 * anchor (`started_at` on its clock, or a paused `position`); `roomTarget` turns it into "this
 * video, this second, playing or not" on this browser's clock. The engine compares that with the
 * player once a second and on every change: a different video loads, play and pause follow the
 * room, and a drift past `WATCH_DRIFT_S` seeks back.
 *
 * Two states stop it correcting:
 * - `blocked`: the browser would not start sound without a click (autoplay policy). The panel
 *   shows "Click to join the video"; that click plays it inside the gesture.
 * - `detached`: the person paused or seeked in the player themself. The engine leaves them be
 *   and the panel offers "Sync to room".
 */

export type RoomTarget = { uid: string; id: string; position: number; playing: boolean };

/** What the room plays at local time `localNow`, or null when the TV is idle. */
export function roomTarget(heard: HeardWatch | null, localNow: number): RoomTarget | null {
  const current = heard?.state.current;
  if (!heard || !current) return null;
  return {
    uid: current.uid,
    id: current.id,
    position: watchPosition(heard.state, localNow + heard.offset),
    playing: heard.state.playing,
  };
}

/** No PLAYING this long after asking to play: the browser blocked it. */
export const BLOCKED_AFTER_MS = 2_500;
/** After the engine itself seeks or pauses, jumps and pauses this soon are its own. */
export const OWN_ACTION_MS = 1_500;
/** A jump this far from where playback should be, not made by the engine, is the person seeking. */
export const LOCAL_JUMP_S = 3;
/** Paused players are put this close to the room's spot. */
const PAUSED_SLACK_S = 0.5;

export type EngineView = { blocked: boolean; detached: boolean; duration: number };

export type WatchEngine = {
  /** The player finished loading; corrections can start. */
  ready(): void;
  stateChanged(state: number): void;
  /** Brings the player in line with `target` (null: nothing on). Call once a second and on every change. */
  sync(target: RoomTarget | null): void;
  /** "Click to join the video": plays inside the click, so the browser allows sound. */
  join(target: RoomTarget | null): void;
  /** "Sync to room": stop leaving the person be, and jump to where the room is. */
  syncToRoom(target: RoomTarget | null): void;
  setVolume(volume: number, muted: boolean): void;
  view(): EngineView;
};

export function createWatchEngine({
  player,
  now,
  onView,
  onEnded,
}: {
  player: PlayerLike;
  now: () => number;
  onView: (view: EngineView) => void;
  /**
   * The video `uid` played to its end here, `duration` seconds long. Called once per video, and
   * not while detached (someone who dragged their own player to the end skips nothing).
   */
  onEnded: (uid: string, duration: number) => void;
}): WatchEngine {
  let isReady = false;
  let loadedUid: string | null = null;
  let started = false;
  let askedAt = 0;
  let ownAt = -Infinity;
  /** The engine paused it (the room paused): a pause the person did not make. */
  let ownPause = false;
  let endedUid: string | null = null;
  let sample: { at: number; time: number; state: number } | null = null;
  let view: EngineView = { blocked: false, detached: false, duration: 0 };

  const publish = (patch: Partial<EngineView>) => {
    const next = { ...view, ...patch };
    if (next.blocked === view.blocked && next.detached === view.detached && next.duration === view.duration) return;
    view = next;
    onView(view);
  };
  const own = () => {
    ownAt = now();
  };
  /** Asks to play. The blocked timer runs from the first ask after a load or a click, not from every retry. */
  const askPlay = () => {
    player.playVideo();
    if (!started && askedAt === 0) askedAt = now();
    ownPause = false;
    own();
  };
  const pause = () => {
    player.pauseVideo();
    ownPause = true;
    own();
  };

  function load(target: RoomTarget) {
    loadedUid = target.uid;
    started = false;
    sample = null;
    ownPause = !target.playing;
    const options = { videoId: target.id, startSeconds: target.position };
    askedAt = target.playing ? now() : 0;
    if (target.playing) player.loadVideoById(options);
    else player.cueVideoById(options);
    own();
    publish({ blocked: false, detached: false, duration: 0 });
  }

  function correct(target: RoomTarget, state: number, time: number) {
    const active = state === YT_STATE.PLAYING || state === YT_STATE.BUFFERING;
    if (target.playing && !active) askPlay();
    else if (!target.playing && active) pause();
    const slack = target.playing ? WATCH_DRIFT_S : PAUSED_SLACK_S;
    if (Math.abs(time - target.position) > slack) {
      player.seekTo(target.position, true);
      // The next sample starts after the jump, so it is never read as the person's seek.
      sample = null;
      own();
    }
  }

  const engine: WatchEngine = {
    ready() {
      isReady = true;
    },

    stateChanged(state) {
      if (state === YT_STATE.PLAYING) {
        started = true;
        publish({ blocked: false });
      }
      if (state === YT_STATE.ENDED && loadedUid && endedUid !== loadedUid && !view.detached) {
        endedUid = loadedUid;
        const duration = player.getDuration();
        onEnded(loadedUid, Number.isFinite(duration) && duration > 0 ? duration : player.getCurrentTime());
      }
    },

    sync(target) {
      if (!isReady) return;
      if (!target) {
        if (loadedUid) player.pauseVideo();
        loadedUid = null;
        return;
      }
      if (target.uid !== loadedUid) return load(target);
      const at = now();
      const state = player.getPlayerState();
      const time = player.getCurrentTime();
      const duration = player.getDuration();
      if (Number.isFinite(duration) && duration > 0) publish({ duration });
      if (state === YT_STATE.PLAYING) started = true;
      const quiet = at - ownAt > OWN_ACTION_MS;

      if (target.playing && !started && askedAt > 0 && at - askedAt > BLOCKED_AFTER_MS && state !== YT_STATE.BUFFERING)
        publish({ blocked: true });
      if (started && !view.detached && quiet) {
        const pausedByThem = target.playing && state === YT_STATE.PAUSED && !ownPause;
        const expected =
          sample && sample.state === YT_STATE.PLAYING && state === YT_STATE.PLAYING
            ? sample.time + (at - sample.at) / 1000
            : null;
        const jumped = expected !== null && Math.abs(time - expected) > LOCAL_JUMP_S;
        if (pausedByThem || jumped) publish({ detached: true });
      }
      sample = { at, time, state };
      if (view.blocked || view.detached || state === YT_STATE.ENDED) return;
      correct(target, state, time);
    },

    join(target) {
      publish({ blocked: false });
      askedAt = 0;
      if (target && target.uid === loadedUid) {
        player.seekTo(target.position, true);
        own();
      }
      askPlay();
    },

    syncToRoom(target) {
      publish({ detached: false });
      sample = null;
      if (!target || target.uid !== loadedUid) return;
      player.seekTo(target.position, true);
      own();
      if (target.playing) askPlay();
      else pause();
    },

    setVolume(volume, muted) {
      player.setVolume(Math.min(100, Math.max(0, Math.round(volume))));
      if (muted) player.mute();
      else player.unMute();
    },

    view: () => view,
  };
  return engine;
}
