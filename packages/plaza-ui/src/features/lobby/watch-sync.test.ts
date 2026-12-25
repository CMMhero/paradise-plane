import { WATCH_DRIFT_S, type WatchState } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  applyWatchEvent,
  isWatching,
  resetWatch,
  setWatchDock,
  setWatches,
  watchDock,
  watchOf,
  type HeardWatch,
} from "./watch-store";
import { BLOCKED_AFTER_MS, createWatchEngine, OWN_ACTION_MS, roomTarget, type RoomTarget } from "./watch-sync";
import { tvClock, tvMarquee } from "./watch-draw";
import { loadYouTubeApi, resetYouTubeApi, YT_API_URL, YT_STATE, type PlayerLike } from "./youtube-api";

/** Keeping a player in step with the room, against a fake YouTube player. */

const ID = "dQw4w9WgXcQ";
const item = (uid: string, id = ID) => ({ uid, id, start: 0, title: null, by: "ana", by_name: "Ana" });
const state = (patch: Partial<WatchState> = {}): WatchState => ({
  object: "tv",
  current: item("u1"),
  queue: [],
  playing: true,
  started_at: 100_000,
  position: 0,
  votes: [],
  watchers: [],
  ...patch,
});

/** A player that plays at real speed on a fake clock, with the browser's autoplay rule switchable. */
class FakePlayer implements PlayerLike {
  calls: string[] = [];
  video: string | null = null;
  time = 0;
  playerState: number = YT_STATE.UNSTARTED;
  /** The browser refuses to start playback without a click. */
  blocked = false;
  volume = 100;
  muted = false;
  private clock: { now: number };
  constructor(clock: { now: number }) {
    this.clock = clock;
  }
  advance(ms: number) {
    if (this.playerState === YT_STATE.PLAYING) this.time += ms / 1000;
    this.clock.now += ms;
  }
  loadVideoById({ videoId, startSeconds = 0 }: { videoId: string; startSeconds?: number }) {
    this.calls.push(`load ${videoId} ${startSeconds}`);
    this.video = videoId;
    this.time = startSeconds;
    this.playerState = this.blocked ? YT_STATE.UNSTARTED : YT_STATE.PLAYING;
  }
  cueVideoById({ videoId, startSeconds = 0 }: { videoId: string; startSeconds?: number }) {
    this.calls.push(`cue ${videoId} ${startSeconds}`);
    this.video = videoId;
    this.time = startSeconds;
    this.playerState = YT_STATE.CUED;
  }
  playVideo() {
    this.calls.push("play");
    if (!this.blocked) this.playerState = YT_STATE.PLAYING;
  }
  pauseVideo() {
    this.calls.push("pause");
    this.playerState = YT_STATE.PAUSED;
  }
  seekTo(seconds: number) {
    this.calls.push(`seek ${Math.round(seconds * 10) / 10}`);
    this.time = seconds;
  }
  getCurrentTime = () => this.time;
  getDuration = () => 212;
  getPlayerState = () => this.playerState;
  setVolume(volume: number) {
    this.volume = volume;
  }
  mute() {
    this.muted = true;
  }
  unMute() {
    this.muted = false;
  }
  destroy() {
    this.calls.push("destroy");
  }
}

function setup(blocked = false) {
  const clock = { now: 100_000 };
  const player = new FakePlayer(clock);
  player.blocked = blocked;
  const ended: string[] = [];
  const views: string[] = [];
  const engine = createWatchEngine({
    player,
    now: () => clock.now,
    onView: (view) => views.push(`${view.blocked ? "blocked" : "-"} ${view.detached ? "detached" : "-"}`),
    onEnded: (uid, duration) => ended.push(`${uid} ${duration}`),
  });
  engine.ready();
  /** The room as the server said at `started_at`, heard with no clock offset. */
  let heard: HeardWatch = { state: state(), offset: 0 };
  const target = (): RoomTarget | null => roomTarget(heard, clock.now);
  const set = (patch: Partial<WatchState>) => {
    heard = { state: state({ ...heard.state, ...patch }), offset: heard.offset };
  };
  const step = (ms: number) => {
    player.advance(ms);
    engine.sync(target());
  };
  return { clock, player, engine, ended, views, target, set, step, setOffset: (o: number) => (heard.offset = o) };
}

afterEach(() => resetWatch());

describe("the room's position", () => {
  test("joining late lands where the room is, on this browser's clock", () => {
    const heard: HeardWatch = { state: state({ started_at: 100_000 }), offset: 0 };
    expect(roomTarget(heard, 160_000)).toEqual({ uid: "u1", id: ID, position: 60, playing: true });
    // This browser's clock is 5 s behind the server's: the offset puts it right.
    expect(roomTarget({ ...heard, offset: 5_000 }, 155_000)?.position).toBe(60);
    expect(roomTarget({ state: state({ playing: false, position: 42 }), offset: 0 }, 999_999)?.position).toBe(42);
    expect(roomTarget(null, 0)).toBeNull();
    expect(roomTarget({ state: state({ current: null }), offset: 0 }, 0)).toBeNull();
  });

  test("the first sync loads the video at the room's second", () => {
    const { player, engine, clock, set, target } = setup();
    clock.now = 130_000;
    set({ started_at: 100_000 });
    engine.sync(target());
    expect(player.calls).toEqual(["load dQw4w9WgXcQ 30"]);
  });

  test("a paused room cues the video instead of playing it", () => {
    const { player, engine, set, target } = setup();
    set({ playing: false, position: 12 });
    engine.sync(target());
    expect(player.calls).toEqual(["cue dQw4w9WgXcQ 12"]);
  });
});

describe("keeping in step", () => {
  test("drift past two seconds seeks back; small drift is left alone", () => {
    const { player, step, target } = setup();
    step(0);
    step(5_000);
    player.calls = [];
    player.time += WATCH_DRIFT_S - 0.5; // ahead, but within the slack
    step(OWN_ACTION_MS + 1_000);
    expect(player.calls).toEqual([]);
    // A stall: the player fell behind by more than the slack (buffering, a slow machine).
    player.playerState = YT_STATE.BUFFERING;
    step(4_000);
    expect(player.calls.at(-1)).toMatch(/^seek /);
    player.playerState = YT_STATE.PLAYING;
    step(1_000);
    expect(Math.abs(player.time - target()!.position)).toBeLessThan(0.01);
  });

  test("pause and play follow the room", () => {
    const { player, step, set, clock } = setup();
    step(0);
    step(10_000);
    set({ playing: false, position: 10 });
    step(1_000);
    expect(player.calls).toContain("pause");
    expect(player.playerState).toBe(YT_STATE.PAUSED);
    player.calls = [];
    set({ playing: true, started_at: clock.now - 10_000 });
    step(2_000);
    expect(player.calls).toContain("play");
  });

  test("a new video on the TV loads it; the end is reported once per video", () => {
    const { player, step, set, engine, ended, clock } = setup();
    step(0);
    set({ current: item("u2", "aaaaaaaaaaa"), started_at: clock.now });
    step(500);
    expect(player.video).toBe("aaaaaaaaaaa");
    engine.stateChanged(YT_STATE.ENDED);
    engine.stateChanged(YT_STATE.ENDED);
    expect(ended).toEqual(["u2 212"]);
  });

  test("the TV going idle pauses the player", () => {
    const { player, engine, step } = setup();
    step(0);
    engine.sync(null);
    expect(player.calls.at(-1)).toBe("pause");
  });
});

describe("autoplay blocked", () => {
  test("no playback after asking: the panel offers Click to join, and the click plays at the room's spot", () => {
    const { player, engine, step, target, views } = setup(true);
    step(0);
    step(1_000);
    expect(engine.view().blocked).toBe(false);
    step(BLOCKED_AFTER_MS);
    expect(engine.view().blocked).toBe(true);
    expect(views).toContain("blocked -");
    // While blocked, the engine does not keep hammering play.
    const asked = player.calls.length;
    step(1_000);
    expect(player.calls.length).toBe(asked);
    // The click is a user gesture: the browser allows it.
    player.blocked = false;
    engine.join(target());
    engine.stateChanged(YT_STATE.PLAYING);
    expect(engine.view().blocked).toBe(false);
    expect(player.playerState).toBe(YT_STATE.PLAYING);
    expect(player.calls.slice(-2)).toEqual([`seek ${Math.round(target()!.position * 10) / 10}`, "play"]);
  });
});

describe("a person who seeks or pauses themself", () => {
  test("is left alone and offered Sync to room, which puts them back", () => {
    const { player, engine, step, target, ended } = setup();
    step(0);
    step(2_000);
    step(2_000);
    // They drag the player's bar a minute ahead.
    player.time += 60;
    step(1_000);
    expect(engine.view().detached).toBe(true);
    player.calls = [];
    step(5_000);
    expect(player.calls).toEqual([]);
    // Reaching the end while detached reports nothing: the room has not got there.
    engine.stateChanged(YT_STATE.ENDED);
    expect(ended).toEqual([]);
    engine.syncToRoom(target());
    expect(engine.view().detached).toBe(false);
    expect(Math.abs(player.time - target()!.position)).toBeLessThan(0.01);
  });

  test("pausing in the player while the room plays also detaches", () => {
    const { player, engine, step } = setup();
    step(0);
    step(OWN_ACTION_MS + 500);
    player.playerState = YT_STATE.PAUSED;
    step(1_000);
    expect(engine.view().detached).toBe(true);
    expect(player.calls.filter((call) => call === "play")).toHaveLength(0);
  });

  test("the engine's own seeks and pauses never count as the person's", () => {
    const { player, engine, step, set, clock } = setup();
    step(0);
    step(2_000);
    // A stall: the player buffers while the room moves on; the engine seeks it back.
    player.playerState = YT_STATE.BUFFERING;
    step(4_000);
    expect(player.calls.at(-1)).toMatch(/^seek /);
    player.playerState = YT_STATE.PLAYING;
    for (let i = 0; i < 4; i++) step(1_000);
    expect(engine.view().detached).toBe(false);
    // The room pauses (the engine pauses the player) and plays again later: still in step.
    set({ playing: false, position: 10 });
    step(1_000);
    set({ playing: true, started_at: clock.now - 10_000 });
    step(OWN_ACTION_MS + 1_000);
    expect(engine.view().detached).toBe(false);
    expect(player.playerState).toBe(YT_STATE.PLAYING);
  });

  test("volume and mute are applied to the player and clamped", () => {
    const { player, engine } = setup();
    engine.setVolume(140, true);
    expect(player.volume).toBe(100);
    expect(player.muted).toBe(true);
    engine.setVolume(-3, false);
    expect(player.volume).toBe(0);
    expect(player.muted).toBe(false);
  });
});

describe("the watch store", () => {
  test("a snapshot replaces every TV, events update or clear one, and the offset is kept per TV", () => {
    setWatches([state(), state({ object: "idle", current: null })], 50_000, 45_000);
    expect(watchOf("tv")?.offset).toBe(5_000);
    expect(watchOf("idle")).toBeNull();
    applyWatchEvent(state({ watchers: ["ana"] }), 60_000, 61_000);
    expect(watchOf("tv")?.offset).toBe(-1_000);
    expect(isWatching("ana")).toBe(true);
    expect(isWatching("budi")).toBe(false);
    applyWatchEvent(state({ current: null }), 60_000, 61_000);
    expect(watchOf("tv")).toBeNull();
    expect(isWatching("ana")).toBe(false);
  });

  test("the mini player remembers its room and TV", () => {
    setWatchDock({ room: "lounge", object: "tv" });
    expect(watchDock()).toEqual({ room: "lounge", object: "tv" });
    setWatchDock(null);
    expect(watchDock()).toBeNull();
  });

  test("the TV strip reads play state, title, time and watchers", () => {
    expect(tvClock(65)).toBe("1:05");
    expect(tvClock(3723)).toBe("1:02:03");
    expect(tvMarquee({ playing: true, current: { title: "Song" }, watchers: ["a", "b"] }, 65)).toBe(
      "▶ Song · 1:05 · 2 watching",
    );
    expect(tvMarquee({ playing: false, current: { title: null }, watchers: [] }, 0)).toBe(
      "❚❚ YouTube · 0:00 · 0 watching",
    );
  });
});

describe("loading the IFrame API", () => {
  test("one script from youtube.com, only when asked; a failed load can be tried again", async () => {
    resetYouTubeApi();
    const scripts: { src: string; onerror?: () => void; remove: () => void }[] = [];
    const doc = {
      createElement: () => ({ src: "", async: false, remove() {} }),
      head: { appendChild: (script: (typeof scripts)[number]) => scripts.push(script) },
    } as unknown as Document;
    const win = {} as Window;
    const first = loadYouTubeApi(doc, win);
    expect(loadYouTubeApi(doc, win)).toBe(first);
    expect(scripts.map((script) => script.src)).toEqual([YT_API_URL]);
    scripts[0]!.onerror!();
    await expect(first).rejects.toThrow("youtube_api");
    const second = loadYouTubeApi(doc, win);
    expect(scripts).toHaveLength(2);
    const yt = { Player: class {} } as unknown as NonNullable<Window["YT"]>;
    win.YT = yt;
    win.onYouTubeIframeAPIReady!();
    await expect(second).resolves.toBe(yt);
    // Ready already: no more scripts.
    await expect(loadYouTubeApi(doc, win)).resolves.toBe(yt);
    expect(scripts).toHaveLength(2);
    resetYouTubeApi();
  });
});
