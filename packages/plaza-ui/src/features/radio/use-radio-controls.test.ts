import { describe, expect, test, vi } from "vite-plus/test";
import {
  installMediaHandlers,
  mediaMetaOf,
  radioKeyAction,
  runRadioAction,
  syncMediaSession,
  type KeyEventLike,
  type MediaSessionLike,
} from "./use-radio-controls";
import type { PlayerState } from "./radio-player";

const plain = { closest: () => null };
const typing = { closest: (selector: string) => (selector.includes("textarea") ? {} : null) };
const key = (patch: Partial<KeyEventLike>): KeyEventLike => ({ key: " ", code: "Space", target: plain, ...patch });

describe("keys", () => {
  test("the media keys always count, even while typing", () => {
    expect(radioKeyAction(key({ key: "MediaPlayPause", code: "MediaPlayPause", target: typing }))).toBe("toggle");
    expect(radioKeyAction(key({ key: "MediaPause" }))).toBe("pause");
    expect(radioKeyAction(key({ key: "MediaPlay" }))).toBe("play");
  });

  test("Space toggles on its own, once", () => {
    expect(radioKeyAction(key({}))).toBe("toggle");
    expect(radioKeyAction(key({ key: "Spacebar", code: "Space" }))).toBe("toggle");
    expect(radioKeyAction(key({ repeat: true }))).toBeNull();
    expect(radioKeyAction(key({ ctrlKey: true }))).toBeNull();
    expect(radioKeyAction(key({ shiftKey: true }))).toBeNull();
    expect(radioKeyAction(key({ defaultPrevented: true }))).toBeNull();
    expect(radioKeyAction(key({ key: "a", code: "KeyA" }))).toBeNull();
  });

  test("Space is left alone while typing or on a control that uses it", () => {
    expect(radioKeyAction(key({ target: typing }))).toBeNull();
    expect(radioKeyAction(key({ target: null }))).toBe("toggle");
  });
});

const state = (patch: Partial<PlayerState>): PlayerState => ({
  status: "idle",
  station: null,
  volume: 80,
  muted: false,
  error: null,
  retrying: false,
  resume: null,
  held: false,
  pausedAt: null,
  note: null,
  ...patch,
});

function fakePlayer(initial: PlayerState) {
  const fake = {
    state: initial,
    snapshot: () => fake.state,
    toggle: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    resumeNow: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
  };
  return fake;
}

describe("runRadioAction", () => {
  test("toggle acts on what the player is doing, and plays the open room only when idle", () => {
    const playing = fakePlayer(state({ status: "playing", station: "main" }));
    expect(runRadioAction("toggle", "other", playing)).toBe(true);
    expect(playing.toggle).toHaveBeenCalledWith("other");

    const idleOnPage = fakePlayer(state({}));
    expect(runRadioAction("toggle", "main", idleOnPage)).toBe(true);
    expect(idleOnPage.toggle).toHaveBeenCalledWith("main");

    const idleNoRoom = fakePlayer(state({}));
    expect(runRadioAction("toggle", null, idleNoRoom)).toBe(false);
    expect(idleNoRoom.toggle).not.toHaveBeenCalled();

    const waiting = fakePlayer(state({ resume: "main" }));
    expect(runRadioAction("toggle", null, waiting)).toBe(true);
  });

  test("pause only pauses what plays; play resumes what is paused", () => {
    const playing = fakePlayer(state({ status: "playing", station: "main" }));
    expect(runRadioAction("pause", null, playing)).toBe(true);
    expect(playing.pause).toHaveBeenCalledOnce();

    const paused = fakePlayer(state({ status: "paused", station: "main" }));
    expect(runRadioAction("pause", null, paused)).toBe(false);
    expect(runRadioAction("play", null, paused)).toBe(true);
    expect(paused.resume).toHaveBeenCalledOnce();

    const stopped = fakePlayer(state({}));
    expect(runRadioAction("play", null, stopped)).toBe(false);
    const gone = fakePlayer(state({ station: "main" }));
    expect(runRadioAction("play", null, gone)).toBe(true);
    expect(gone.play).toHaveBeenCalledWith("main");
  });
});

describe("Media Session", () => {
  class Metadata {
    readonly init: Record<string, unknown>;
    constructor(init: Record<string, unknown>) {
      this.init = init;
    }
  }
  const session = () => {
    const handlers = new Map<string, (() => void) | null>();
    const fake: MediaSessionLike & { handlers: typeof handlers } = {
      metadata: null,
      playbackState: "none",
      handlers,
      setActionHandler: (action, handler) => void handlers.set(action, handler),
    };
    return fake;
  };
  const meta = { title: "Song", artist: "Band", album: "Paradise FM", artwork: "https://img.test/a.jpg" };

  test("playback state and metadata follow the player", () => {
    const s = session();
    syncMediaSession(s, { status: "playing", retrying: false, station: "main" }, meta, Metadata);
    expect(s.playbackState).toBe("playing");
    expect(s.metadata).toMatchObject({
      init: { title: "Song", artist: "Band", album: "Paradise FM", artwork: [{ src: "https://img.test/a.jpg" }] },
    });
    syncMediaSession(s, { status: "paused", retrying: false, station: "main" }, meta, Metadata);
    expect(s.playbackState).toBe("paused");
    expect(s.metadata).not.toBeNull();
    syncMediaSession(s, { status: "idle", retrying: false, station: "main" }, meta, Metadata);
    expect(s.playbackState).toBe("none");
    expect(s.metadata).toBeNull();
    syncMediaSession(s, { status: "playing", retrying: false, station: "main" }, { ...meta, artwork: null }, Metadata);
    expect((s.metadata as Metadata).init).not.toHaveProperty("artwork");
  });

  test("headphone and lock-screen buttons pause, resume and stop; removing them clears the handlers", () => {
    const s = session();
    const player = fakePlayer(state({ status: "playing", station: "main" }));
    const remove = installMediaHandlers(s, player);
    s.handlers.get("pause")!();
    expect(player.pause).toHaveBeenCalledOnce();
    player.state = state({ status: "paused", station: "main" });
    s.handlers.get("play")!();
    expect(player.resume).toHaveBeenCalledOnce();
    s.handlers.get("stop")!();
    expect(player.stop).toHaveBeenCalledOnce();
    remove();
    expect([...s.handlers.values()].every((handler) => handler === null)).toBe(true);
  });

  test("a browser that rejects an action does not break the others", () => {
    const s = session();
    s.setActionHandler = (action, handler) => {
      if (action === "stop") throw new TypeError("unsupported");
      s.handlers.set(action, handler);
    };
    installMediaHandlers(s, fakePlayer(state({})));
    expect(s.handlers.has("play")).toBe(true);
    expect(s.handlers.has("pause")).toBe(true);
  });

  test("the lock screen shows the track, or the autoplay station, or the room", () => {
    const station = { name: "Paradise FM" };
    expect(
      mediaMetaOf({
        station,
        now_playing: { title: "Song", channel: "Band", stream_title: null, thumbnail_url: "https://img.test/a.jpg" },
        autoplay: null,
      }),
    ).toEqual({ title: "Song", artist: "Band", album: "Paradise FM", artwork: "https://img.test/a.jpg" });
    expect(
      mediaMetaOf({
        station,
        now_playing: null,
        autoplay: { on_air: true, title: "beats", preset: { name: "Lofi Girl" } },
      }),
    ).toEqual({ title: "Lofi Girl", artist: "beats", album: "Paradise FM", artwork: null });
    expect(mediaMetaOf({ station, now_playing: null, autoplay: null })?.title).toBe("Paradise FM");
    expect(mediaMetaOf(null)).toBeNull();
  });
});
