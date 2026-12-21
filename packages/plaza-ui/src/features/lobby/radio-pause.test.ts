import { roomById } from "@plaza/contracts";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { createRadioPlayer, type PlayerState, type PlayerStatus } from "../radio/radio-player";

type JukeboxState = Pick<PlayerState, "status" | "station">;
import {
  deskRadio,
  deskRadioLine,
  deskRadioVerb,
  jukeboxAction,
  jukeboxNow,
  jukeboxPaused,
  jukeboxVerb,
  nextDeskRadio,
  pressDeskRadio,
  pressJukebox,
  resetRadioPause,
} from "./radio-pause";
import { readPlay, resetPlay, setPlayFrame, type PlayFrame } from "./world-play";

const frameFor = (you: string): PlayFrame => ({
  room: roomById("hallway"),
  you,
  self: null,
  moving: false,
  facing: "down",
  people: [],
  objects: undefined,
  now: 0,
  reducedMotion: false,
  font: "sans-serif",
  scale: 1,
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  resetRadioPause();
  resetPlay();
});

describe("desk radio", () => {
  test("off turns on, then each press pauses or resumes", () => {
    expect(nextDeskRadio("off")).toBe("on");
    expect(nextDeskRadio("on")).toBe("paused");
    expect(nextDeskRadio("paused")).toBe("on");
    expect(deskRadioVerb("on")).toBe("Pause the radio");
    expect(deskRadioVerb("paused")).toBe("Resume the radio");
    expect(deskRadioLine("paused")).toMatch(/Paused/);
  });

  test("pressing it walks the states and remembers them per person", () => {
    setPlayFrame(frameFor("ana"));
    expect(deskRadio()).toBe("off");
    expect(pressDeskRadio()).toBe("on");
    expect(readPlay("radioOn", false)).toBe(true);
    expect(pressDeskRadio()).toBe("paused");
    expect(deskRadio()).toBe("paused");
    // Someone else on this browser has their own radio.
    setPlayFrame(frameFor("ben"));
    expect(deskRadio()).toBe("off");
    setPlayFrame(frameFor("ana"));
    expect(deskRadio()).toBe("paused");
    expect(pressDeskRadio()).toBe("on");
  });
});

describe("jukebox", () => {
  const player = (state: JukeboxState) => {
    const fake = {
      state,
      snapshot: () => fake.state,
      pause: vi.fn(() => {
        fake.state = { status: "paused", station: fake.state.station };
      }),
      resume: vi.fn(() => {
        fake.state = { status: "connecting", station: fake.state.station };
      }),
    };
    return fake;
  };

  test("pauses what plays, resumes what is paused, otherwise opens the radio", () => {
    expect(jukeboxAction({ status: "playing", station: "main" })).toBe("pause");
    expect(jukeboxAction({ status: "connecting", station: "main" })).toBe("pause");
    expect(jukeboxAction({ status: "error", station: "main", retrying: true })).toBe("pause");
    expect(jukeboxAction({ status: "paused", station: "main" })).toBe("resume");
    expect(jukeboxAction({ status: "idle", station: null })).toBe("open");
    expect(jukeboxAction({ status: "idle", station: "main" })).toBe("open");
    expect(jukeboxAction({ status: "error", station: "main", retrying: false })).toBe("open");
    expect(jukeboxAction({ status: "paused", station: null })).toBe("open");
    expect(jukeboxVerb("open")).toBe("Pick a song");
  });

  test("every player status maps to one action, and only paused shows the jukebox paused", () => {
    const statuses: PlayerStatus[] = ["idle", "connecting", "playing", "paused", "error"];
    expect(statuses.map((status) => jukeboxAction({ status, station: "main", retrying: false }))).toEqual([
      "open",
      "pause",
      "pause",
      "resume",
      "open",
    ]);
    for (const status of statuses) expect(jukeboxPaused(player({ status, station: "main" }))).toBe(status === "paused");
  });

  test("a press pauses the player and the next one resumes it", () => {
    const radio = player({ status: "playing", station: "lofi" });
    expect(jukeboxNow(radio)).toBe("pause");
    expect(pressJukebox(radio)).toBe("pause");
    expect(radio.pause).toHaveBeenCalledOnce();
    expect(jukeboxPaused(radio)).toBe(true);
    expect(jukeboxVerb(jukeboxNow(radio))).toBe("Resume the radio");
    expect(pressJukebox(radio)).toBe("resume");
    expect(radio.resume).toHaveBeenCalledOnce();
    expect(jukeboxPaused(radio)).toBe(false);
  });

  test("a radio paused somewhere else (chip, page, headphones) shows paused and the jukebox resumes it", () => {
    const radio = player({ status: "paused", station: "lofi" });
    expect(jukeboxPaused(radio)).toBe(true);
    expect(pressJukebox(radio)).toBe("resume");
    expect(radio.resume).toHaveBeenCalledOnce();
  });

  test("nothing playing and nothing paused opens the radio page and touches no audio", () => {
    const radio = player({ status: "idle", station: null });
    expect(pressJukebox(radio)).toBe("open");
    expect(radio.pause).not.toHaveBeenCalled();
    expect(radio.resume).not.toHaveBeenCalled();
  });

  test("with the real player: jukebox pause and resume follow its states through a full cycle", async () => {
    const handlers = new Map<string, (() => void)[]>();
    const audio = {
      src: "",
      volume: 1,
      muted: false,
      play: vi.fn(async () => {}),
      pause: vi.fn(),
      load: vi.fn(),
      removeAttribute: () => {},
      addEventListener: (type: string, listener: () => void) =>
        handlers.set(type, [...(handlers.get(type) ?? []), listener]),
    };
    const real = createRadioPlayer({
      createAudio: () => audio,
      fetchGrant: async () => ({ url: "/stream?token=a", expires_at: new Date(Date.now() + 60_000).toISOString() }),
      storage: () => null,
      setTimer: (run, ms) => setTimeout(run, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    });
    real.play("main");
    await vi.advanceTimersByTimeAsync(0);
    for (const run of handlers.get("playing") ?? []) run();
    expect(jukeboxNow(real)).toBe("pause");

    expect(pressJukebox(real)).toBe("pause");
    expect(real.snapshot().status).toBe("paused");
    expect(jukeboxPaused(real)).toBe(true);
    // The header chip resumes it: the jukebox follows without knowing.
    real.toggle();
    expect(jukeboxPaused(real)).toBe(false);
    real.pause();
    expect(pressJukebox(real)).toBe("resume");
    expect(real.snapshot().status).toBe("connecting");
    // Leaving the room forgets it: the jukebox has nothing to resume and opens the page.
    real.stop();
    expect(jukeboxNow(real)).toBe("open");
  });
});
