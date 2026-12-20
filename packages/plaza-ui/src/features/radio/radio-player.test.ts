import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { ApiError } from "../common/http";
import {
  createRadioPlayer,
  DEFAULT_VOLUME,
  lastListenKey,
  parseLastListen,
  parseVolume,
  RESUME_MAX_AGE_MS,
  RETRY_DELAYS_MS,
  STALL_MS,
  volumeKey,
  type AudioLike,
} from "./radio-player";

class FakeAudio implements AudioLike {
  src = "";
  volume = 1;
  muted = false;
  loads = 0;
  playError: Error | null = null;
  private handlers = new Map<string, (() => void)[]>();
  play = vi.fn(async () => {
    if (this.playError) throw this.playError;
  });
  pause = vi.fn();
  load() {
    this.loads++;
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  addEventListener(type: string, listener: () => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), listener]);
  }
  emit(type: string) {
    for (const handler of this.handlers.get(type) ?? []) handler();
  }
}

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (key: string) => this.data.get(key) ?? null;
  setItem = (key: string, value: string) => void this.data.set(key, value);
}

const future = () => new Date(Date.now() + 60_000).toISOString();

function setup(
  grants: (station: string) => Promise<{ url: string; expires_at: string }> = async () => ({
    url: "/stream?token=a",
    expires_at: future(),
  }),
) {
  const audio = new FakeAudio();
  const storage = new MemoryStorage();
  const fetchGrant = vi.fn(grants);
  const player = createRadioPlayer({
    createAudio: () => audio,
    fetchGrant,
    storage: () => storage,
    setTimer: (run, ms) => setTimeout(run, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  return { audio, storage, fetchGrant, player };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("volume", () => {
  test("parses, clamps and falls back", () => {
    expect(parseVolume("40")).toBe(40);
    expect(parseVolume("250")).toBe(100);
    expect(parseVolume("-3")).toBe(0);
    expect(parseVolume("12.6")).toBe(13);
    expect(parseVolume("loud")).toBe(DEFAULT_VOLUME);
    expect(parseVolume("")).toBe(DEFAULT_VOLUME);
    expect(parseVolume(null)).toBe(DEFAULT_VOLUME);
  });

  test("is saved per person and applied to the element", async () => {
    const { player, audio, storage } = setup();
    storage.setItem(volumeKey("ana"), "30");
    player.use("ana");
    expect(player.snapshot().volume).toBe(30);
    player.play("main");
    await settle();
    expect(audio.volume).toBeCloseTo(0.3);
    player.setVolume(150);
    expect(player.snapshot().volume).toBe(100);
    expect(audio.volume).toBe(1);
    expect(storage.getItem(volumeKey("ana"))).toBe("100");
    expect(storage.getItem(volumeKey("budi"))).toBeNull();
  });

  test("keeps working when storage throws", () => {
    const player = createRadioPlayer({
      createAudio: () => new FakeAudio(),
      fetchGrant: async () => ({ url: "/x", expires_at: future() }),
      storage: () => ({
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      }),
      setTimer: (run, ms) => setTimeout(run, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    });
    player.use("ana");
    expect(player.snapshot().volume).toBe(DEFAULT_VOLUME);
    player.setVolume(10);
    expect(player.snapshot().volume).toBe(10);
  });

  test("moving the slider unmutes", () => {
    const { player } = setup();
    player.setMuted(true);
    player.setVolume(50);
    expect(player.snapshot().muted).toBe(false);
  });
});

describe("state transitions", () => {
  test("idle until a click, then connecting, then playing", async () => {
    const { player, audio, fetchGrant } = setup();
    expect(player.snapshot().status).toBe("idle");
    expect(fetchGrant).not.toHaveBeenCalled();
    player.play("main");
    expect(player.snapshot()).toMatchObject({ status: "connecting", station: "main" });
    await settle();
    expect(audio.src).toBe("/stream?token=a");
    expect(audio.play).toHaveBeenCalledOnce();
    audio.emit("playing");
    expect(player.snapshot()).toMatchObject({ status: "playing", error: null, retrying: false });
  });

  test("pause drops the stream and play fetches a new token", async () => {
    let n = 0;
    const { player, audio, fetchGrant } = setup(async () => ({ url: `/stream?token=${++n}`, expires_at: future() }));
    player.play("main");
    await settle();
    audio.emit("playing");
    player.pause();
    expect(player.snapshot().status).toBe("idle");
    expect(audio.src).toBe("");
    expect(audio.loads).toBeGreaterThan(0);
    player.play("main");
    await settle();
    expect(fetchGrant).toHaveBeenCalledTimes(2);
    expect(audio.src).toBe("/stream?token=2");
  });

  test("a pause while the token is on its way wins", async () => {
    let release: (grant: { url: string; expires_at: string }) => void = () => {};
    const { player, audio } = setup(() => new Promise((resolve) => (release = resolve)));
    player.play("main");
    player.pause();
    release({ url: "/late", expires_at: future() });
    await settle();
    expect(audio.src).toBe("");
    expect(player.snapshot().status).toBe("idle");
  });

  test("the browser refusing to play stops without retrying", async () => {
    const { player, audio, fetchGrant } = setup();
    audio.playError = Object.assign(new Error("no"), { name: "NotAllowedError" });
    player.play("main");
    await settle();
    expect(player.snapshot()).toMatchObject({ status: "error", error: "blocked", retrying: false });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchGrant).toHaveBeenCalledTimes(1);
  });
});

describe("retry", () => {
  test("backs off 1, 2, 5, 10, 30, 30 seconds with a fresh token each time", async () => {
    let n = 0;
    const { player, audio, fetchGrant } = setup(async () => ({ url: `/stream?token=${++n}`, expires_at: future() }));
    player.play("main");
    await settle();
    for (const [index, delay] of [...RETRY_DELAYS_MS, 30_000].entries()) {
      audio.emit("error");
      expect(player.snapshot()).toMatchObject({ status: "error", error: "network", retrying: true });
      expect(audio.src).toBe("");
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(fetchGrant).toHaveBeenCalledTimes(index + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchGrant).toHaveBeenCalledTimes(index + 2);
      expect(audio.src).toBe(`/stream?token=${index + 2}`);
    }
  });

  test("a stream that ends is retried", async () => {
    const { player, audio, fetchGrant } = setup();
    player.play("main");
    await settle();
    audio.emit("playing");
    audio.emit("ended");
    expect(player.snapshot().retrying).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchGrant).toHaveBeenCalledTimes(2);
  });

  test("a long stall counts as dropped, a short one does not", async () => {
    const { player, audio } = setup();
    player.play("main");
    await settle();
    audio.emit("playing");
    audio.emit("waiting");
    await vi.advanceTimersByTimeAsync(STALL_MS - 1);
    audio.emit("playing");
    await vi.advanceTimersByTimeAsync(STALL_MS * 2);
    expect(player.snapshot().status).toBe("playing");
    audio.emit("stalled");
    await vi.advanceTimersByTimeAsync(STALL_MS);
    expect(player.snapshot()).toMatchObject({ status: "error", retrying: true });
  });

  test("a failing grant request is retried too, and 503 full is named", async () => {
    let calls = 0;
    const { player, fetchGrant } = setup(async () => {
      calls++;
      if (calls === 1) throw new ApiError(503, "full");
      if (calls === 2) throw new Error("offline");
      return { url: "/ok", expires_at: future() };
    });
    player.play("main");
    await settle();
    expect(player.snapshot()).toMatchObject({ status: "error", error: "full", retrying: true });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(player.snapshot()).toMatchObject({ error: "network", retrying: true });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(fetchGrant).toHaveBeenCalledTimes(3);
    expect(player.snapshot().status).toBe("connecting");
  });

  test("stops for good on 403 radio_off", async () => {
    const { player, fetchGrant } = setup(async () => {
      throw new ApiError(403, "radio_off");
    });
    player.play("main");
    await settle();
    expect(player.snapshot()).toMatchObject({ status: "error", error: "radio_off", retrying: false });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchGrant).toHaveBeenCalledTimes(1);
  });

  test("radio_off during a retry also stops", async () => {
    let calls = 0;
    const { player, audio, fetchGrant } = setup(async () => {
      if (++calls > 1) throw new ApiError(403, "radio_off");
      return { url: "/ok", expires_at: future() };
    });
    player.play("main");
    await settle();
    audio.emit("error");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(player.snapshot()).toMatchObject({ error: "radio_off", retrying: false });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchGrant).toHaveBeenCalledTimes(2);
  });

  test("events from a stream we dropped are ignored", async () => {
    const { player, audio } = setup();
    player.play("main");
    await settle();
    player.pause();
    audio.emit("error");
    expect(player.snapshot().status).toBe("idle");
  });
});

describe("off snapshot", () => {
  test("stops the engine and says the radio is off", async () => {
    const { player, audio } = setup();
    player.play("main");
    await settle();
    audio.emit("playing");
    player.noteOff("main", null);
    expect(player.snapshot().status).toBe("playing");
    player.noteOff("other", "station_off");
    expect(player.snapshot().status).toBe("playing");
    player.noteOff("main", "station_off");
    expect(player.snapshot()).toMatchObject({ status: "error", error: "radio_off", retrying: false });
    expect(audio.src).toBe("");
  });
});

describe("priming for Safari", () => {
  test("with a primed grant, play() reaches audio.play() in the same tick as the click", async () => {
    const { player, audio, fetchGrant } = setup();
    player.prime("main");
    await settle();
    expect(fetchGrant).toHaveBeenCalledTimes(1);
    player.play("main");
    // No await between the click and play(): the gesture is still live.
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.src).toBe("/stream?token=a");
    expect(fetchGrant).toHaveBeenCalledTimes(1);
  });

  test("a grant close to expiry, or for another station, is not used", async () => {
    let n = 0;
    const { player, audio, fetchGrant } = setup(async () => ({
      url: `/s?token=${++n}`,
      expires_at: new Date(Date.now() + 10_000).toISOString(),
    }));
    player.prime("main");
    await settle();
    player.play("main");
    expect(audio.play).not.toHaveBeenCalled();
    await settle();
    expect(fetchGrant).toHaveBeenCalledTimes(2);
    expect(audio.src).toBe("/s?token=2");
    player.pause();
    player.prime("other");
    await settle();
    player.play("main");
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  test("a failed prime is ignored and play fetches its own grant", async () => {
    let first = true;
    const { player, audio } = setup(async () => {
      if (first) {
        first = false;
        throw new Error("offline");
      }
      return { url: "/ok", expires_at: future() };
    });
    player.prime("main");
    await settle();
    player.play("main");
    await settle();
    expect(audio.src).toBe("/ok");
  });
});

describe("remembered room", () => {
  const NOW = Date.parse("2026-12-20T09:00:00Z");

  /** A player for `ana` on a page that may already hold a remembered room; gestures are fired by hand. */
  function reload(storage = new MemoryStorage(), { blocked = false } = {}) {
    const audio = new FakeAudio();
    if (blocked) audio.playError = Object.assign(new Error("no"), { name: "NotAllowedError" });
    let gesture: (() => void) | null = null;
    let pageHide: (() => void) | null = null;
    const fetchGrant = vi.fn(async () => ({
      url: "/stream?token=a",
      expires_at: new Date(NOW + 60_000).toISOString(),
    }));
    const player = createRadioPlayer({
      createAudio: () => audio,
      fetchGrant,
      storage: () => storage,
      setTimer: (run, ms) => setTimeout(run, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      now: () => NOW,
      onGesture: (run) => {
        gesture = run;
        return () => {
          gesture = null;
        };
      },
      onPageHide: (run) => {
        pageHide = run;
      },
    });
    return {
      audio,
      storage,
      player,
      fetchGrant,
      gesture: () => gesture?.(),
      waiting: () => gesture !== null,
      pageHide: () => pageHide?.(),
    };
  }

  test("parses only a recent, well-formed entry", () => {
    expect(parseLastListen(JSON.stringify({ station: "main", at: NOW - 1_000 }), NOW)).toEqual({
      station: "main",
      at: NOW - 1_000,
    });
    expect(parseLastListen(JSON.stringify({ station: "main", at: NOW - RESUME_MAX_AGE_MS - 1 }), NOW)).toBeNull();
    expect(parseLastListen(JSON.stringify({ station: "main", at: NOW + 3_600_000 }), NOW)).toBeNull();
    expect(parseLastListen(JSON.stringify({ station: "", at: NOW }), NOW)).toBeNull();
    expect(parseLastListen(JSON.stringify({ station: 5, at: NOW }), NOW)).toBeNull();
    expect(parseLastListen("{not json", NOW)).toBeNull();
    expect(parseLastListen("", NOW)).toBeNull();
    expect(parseLastListen(null, NOW)).toBeNull();
  });

  test("joining remembers the room per person; leaving forgets it", async () => {
    const page = reload();
    page.player.use("ana");
    page.player.play("main");
    await settle();
    expect(JSON.parse(page.storage.getItem(lastListenKey("ana"))!)).toEqual({ station: "main", at: NOW });
    expect(page.storage.getItem(lastListenKey("budi"))).toBeNull();
    page.player.pause();
    expect(page.storage.getItem(lastListenKey("ana"))).toBeFalsy();
  });

  test("a reload joins the remembered room and plays when the browser allows it", async () => {
    const first = reload();
    first.player.use("ana");
    first.player.play("main");
    await settle();

    const next = reload(first.storage);
    next.player.use("ana");
    await settle();
    expect(next.fetchGrant).toHaveBeenCalledWith("main");
    expect(next.audio.play).toHaveBeenCalledTimes(1);
    next.audio.emit("playing");
    expect(next.player.snapshot()).toMatchObject({ status: "playing", station: "main", resume: null });
  });

  test("a blocked autoplay waits quietly and the first gesture resumes it", async () => {
    const first = reload();
    first.player.use("ana");
    first.player.play("main");
    await settle();

    const next = reload(first.storage, { blocked: true });
    next.player.use("ana");
    await settle();
    expect(next.player.snapshot()).toMatchObject({ status: "idle", error: null, resume: "main" });
    expect(next.waiting()).toBe(true);
    // The grant is fetched ahead, so the gesture starts the audio without a network wait.
    expect(next.fetchGrant).toHaveBeenCalledTimes(2);

    next.audio.playError = null;
    next.gesture();
    await settle();
    expect(next.waiting()).toBe(false);
    expect(next.player.snapshot()).toMatchObject({ station: "main", resume: null });
    expect(next.audio.play).toHaveBeenCalledTimes(2);
    // The Resume button's own click, right after the page-wide gesture, does nothing more.
    next.player.resumeNow();
    expect(next.audio.play).toHaveBeenCalledTimes(2);
  });

  test("a gesture still refused keeps waiting instead of showing an error", async () => {
    const first = reload();
    first.player.use("ana");
    first.player.play("main");
    await settle();
    const next = reload(first.storage, { blocked: true });
    next.player.use("ana");
    await settle();
    next.gesture();
    await settle();
    expect(next.player.snapshot()).toMatchObject({ error: null, resume: "main" });
    expect(next.waiting()).toBe(true);
  });

  test("leaving while it waits forgets the room and stops waiting", async () => {
    const first = reload();
    first.player.use("ana");
    first.player.play("main");
    await settle();
    const next = reload(first.storage, { blocked: true });
    next.player.use("ana");
    await settle();
    next.player.pause();
    expect(next.waiting()).toBe(false);
    expect(next.player.snapshot().resume).toBeNull();
    expect(next.storage.getItem(lastListenKey("ana"))).toBeFalsy();
  });

  test("a closed room is forgotten, and a stale or junk entry is cleared without playing", async () => {
    const storage = new MemoryStorage();
    storage.setItem(lastListenKey("ana"), JSON.stringify({ station: "gone", at: NOW }));
    const next = reload(storage);
    next.fetchGrant.mockRejectedValueOnce(new ApiError(404, "not_found"));
    next.player.use("ana");
    await settle();
    expect(storage.getItem(lastListenKey("ana"))).toBeFalsy();

    storage.setItem(lastListenKey("ana"), JSON.stringify({ station: "main", at: NOW - RESUME_MAX_AGE_MS - 1 }));
    const stale = reload(storage);
    stale.player.use("ana");
    await settle();
    expect(stale.fetchGrant).not.toHaveBeenCalled();
    expect(storage.getItem(lastListenKey("ana"))).toBeFalsy();
  });

  test("restores once per visit, and not over something already playing", async () => {
    const storage = new MemoryStorage();
    storage.setItem(lastListenKey("ana"), JSON.stringify({ station: "main", at: NOW }));
    const page = reload(storage);
    page.player.use("ana");
    await settle();
    page.player.restore();
    await settle();
    expect(page.fetchGrant).toHaveBeenCalledTimes(1);
  });

  test("the page going away stamps the room it is playing", async () => {
    const page = reload();
    page.player.use("ana");
    page.player.play("main");
    await settle();
    page.storage.setItem(lastListenKey("ana"), JSON.stringify({ station: "main", at: NOW - 1 }));
    page.pageHide();
    expect(JSON.parse(page.storage.getItem(lastListenKey("ana"))!).at).toBe(NOW);
  });
});
