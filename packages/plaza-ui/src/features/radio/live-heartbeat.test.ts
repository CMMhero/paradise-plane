import { LIVE_HEARTBEAT_MS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { liveStationIn, watchLiveListening } from "./live-heartbeat";
import type { PlayerState } from "./radio-player";

const idle: PlayerState = {
  status: "idle",
  station: null,
  volume: 80,
  muted: false,
  error: null,
  retrying: false,
  resume: null,
};

/** A player whose state the test sets, and timers the test fires. */
function rig() {
  let state = idle;
  const listeners = new Set<() => void>();
  const sent: string[] = [];
  const timers = new Map<number, { run: () => void; ms: number }>();
  let next = 1;
  const stop = watchLiveListening({
    player: {
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      snapshot: () => state,
    },
    send: async (key, on) => {
      sent.push(`${on ? "beat" : "stop"} ${key}`);
    },
    setInterval: (run, ms) => {
      timers.set(next, { run, ms });
      return next++;
    },
    clearInterval: (handle) => timers.delete(handle as number),
  });
  return {
    sent,
    timers,
    stop,
    set(patch: Partial<PlayerState>) {
      state = { ...state, ...patch };
      for (const listener of listeners) listener();
    },
    tick: () => {
      for (const timer of timers.values()) timer.run();
    },
  };
}

describe("liveStationIn", () => {
  test("a 24/7 station while connecting, playing or reconnecting; never a room", () => {
    expect(liveStationIn({ ...idle, station: "live-jazz", status: "playing" })).toBe("live-jazz");
    expect(liveStationIn({ ...idle, station: "live-jazz", status: "connecting" })).toBe("live-jazz");
    expect(liveStationIn({ ...idle, station: "live-jazz", status: "error", retrying: true })).toBe("live-jazz");
    expect(liveStationIn({ ...idle, station: "live-jazz", status: "error", retrying: false })).toBeNull();
    expect(liveStationIn({ ...idle, station: "live-jazz", status: "idle" })).toBeNull();
    expect(liveStationIn({ ...idle, station: "main", status: "playing" })).toBeNull();
  });
});

describe("watchLiveListening", () => {
  test("a beat on joining and every LIVE_HEARTBEAT_MS, a stop on leaving", () => {
    const r = rig();
    r.set({ station: "live-jazz", status: "connecting" });
    // Connecting to playing is the same station: no second beat, no second timer.
    r.set({ status: "playing" });
    expect(r.sent).toEqual(["beat live-jazz"]);
    expect([...r.timers.values()].map((timer) => timer.ms)).toEqual([LIVE_HEARTBEAT_MS]);
    r.tick();
    expect(r.sent).toEqual(["beat live-jazz", "beat live-jazz"]);
    r.set({ status: "idle" });
    expect(r.sent.at(-1)).toBe("stop live-jazz");
    expect(r.timers.size).toBe(0);
  });

  test("switching stations stops the old one before beating the new one", () => {
    const r = rig();
    r.set({ station: "live-jazz", status: "playing" });
    r.set({ station: "live-pop", status: "connecting" });
    expect(r.sent).toEqual(["beat live-jazz", "stop live-jazz", "beat live-pop"]);
    expect(r.timers.size).toBe(1);
  });

  test("rooms are left alone: the server already sees their streams", () => {
    const r = rig();
    r.set({ station: "main", status: "playing" });
    expect(r.sent).toEqual([]);
    r.set({ station: "live-jazz", status: "playing" });
    r.set({ station: "main", status: "connecting" });
    expect(r.sent).toEqual(["beat live-jazz", "stop live-jazz"]);
  });

  test("a dropped stream that is retrying keeps the lease; stopping the watcher ends it", () => {
    const r = rig();
    r.set({ station: "live-jazz", status: "playing" });
    r.set({ status: "error", retrying: true });
    expect(r.sent).toEqual(["beat live-jazz"]);
    r.stop();
    expect(r.sent).toEqual(["beat live-jazz", "stop live-jazz"]);
  });
});
