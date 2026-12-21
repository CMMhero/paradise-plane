import { roomById } from "@plaza/contracts";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import type { PlayerState } from "../radio/radio-player";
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

afterEach(() => {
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
  const player = (state: Pick<PlayerState, "status" | "station">) => {
    const fake = {
      state,
      snapshot: () => fake.state,
      pause: vi.fn(() => {
        fake.state = { status: "idle", station: fake.state.station };
      }),
      play: vi.fn((station: string) => {
        fake.state = { status: "connecting", station };
      }),
    };
    return fake;
  };

  test("pauses what plays, resumes what it paused, otherwise opens the radio", () => {
    expect(jukeboxAction({ status: "playing", station: "main" }, null)).toBe("pause");
    expect(jukeboxAction({ status: "connecting", station: "main" }, "old")).toBe("pause");
    expect(jukeboxAction({ status: "idle", station: null }, "main")).toBe("resume");
    expect(jukeboxAction({ status: "error", station: "main" }, null)).toBe("open");
    expect(jukeboxVerb("open")).toBe("Pick a song");
  });

  test("a press pauses the stream and the next one resumes the same station", () => {
    setPlayFrame(frameFor("ana"));
    const radio = player({ status: "playing", station: "lofi" });
    expect(jukeboxNow(radio)).toBe("pause");
    expect(pressJukebox(radio)).toBe("pause");
    expect(radio.pause).toHaveBeenCalledOnce();
    expect(jukeboxPaused(radio)).toBe(true);
    expect(jukeboxVerb(jukeboxNow(radio))).toBe("Resume the radio");
    expect(pressJukebox(radio)).toBe("resume");
    expect(radio.play).toHaveBeenCalledWith("lofi");
    expect(jukeboxPaused(radio)).toBe(false);
  });

  test("nothing playing and nothing paused opens the radio page and touches no audio", () => {
    setPlayFrame(frameFor("ana"));
    const radio = player({ status: "idle", station: null });
    expect(pressJukebox(radio)).toBe("open");
    expect(radio.pause).not.toHaveBeenCalled();
    expect(radio.play).not.toHaveBeenCalled();
  });
});
