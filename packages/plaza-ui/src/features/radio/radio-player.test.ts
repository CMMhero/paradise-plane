import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { ApiError } from "../common/http";
import {
  createRadioPlayer,
  DEFAULT_VOLUME,
  parseVolume,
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
