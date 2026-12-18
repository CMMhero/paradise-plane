import { describe, expect, test } from "vite-plus/test";
import { AUTO_OFF } from "@plaza/contracts";
import {
  autoEnterReason,
  burnInOffset,
  BURN_IN_STEP_MS,
  isNight,
  modeReducer,
  type ModeEvent,
  type ModeState,
} from "./lib";

const at = (hhmm: string) => new Date(`2026-12-18T${hhmm}:00`);

describe("isNight", () => {
  const overnight = { start: "21:00", end: "06:00" };

  test("covers a window that crosses midnight, start inclusive and end exclusive", () => {
    expect(
      [at("20:59"), at("21:00"), at("23:30"), at("00:00"), at("05:59"), at("06:00")].map((d) => isNight(d, overnight)),
    ).toEqual([false, true, true, true, true, false]);
  });

  test("covers a same-day window", () => {
    const nap = { start: "12:00", end: "13:00" };
    expect([at("11:59"), at("12:30"), at("13:00")].map((d) => isNight(d, nap))).toEqual([false, true, false]);
  });

  test("never dims without a window or with an empty one", () => {
    expect(isNight(at("23:00"), null)).toBe(false);
    expect(isNight(at("23:00"), { start: "22:00", end: "22:00" })).toBe(false);
  });
});

describe("burnInOffset", () => {
  test("moves the board every step and never more than a few pixels", () => {
    const steps = Array.from({ length: 10 }, (_, i) => burnInOffset(new Date(i * BURN_IN_STEP_MS), false));
    expect(new Set(steps.map(String)).size).toBeGreaterThan(1);
    expect(steps.every(([x, y]) => Math.abs(x) <= 4 && Math.abs(y) <= 4)).toBe(true);
    expect(burnInOffset(new Date(BURN_IN_STEP_MS - 1), false)).toEqual(burnInOffset(new Date(0), false));
  });

  test("stays still under reduced motion", () => {
    expect(burnInOffset(new Date(BURN_IN_STEP_MS * 3), true)).toEqual([0, 0]);
  });
});

describe("autoEnterReason", () => {
  const MIN = 60_000;

  test("does nothing while both triggers are off, however long the screen sits idle", () => {
    expect(autoEnterReason(AUTO_OFF, true, 600 * MIN)).toBeNull();
  });

  test("enters on the charger after a minute untouched, where the browser reports charging", () => {
    const charging = { ...AUTO_OFF, when_charging: true };
    expect(autoEnterReason(charging, true, MIN - 1)).toBeNull();
    expect(autoEnterReason(charging, true, MIN)).toBe("charging");
    expect(autoEnterReason(charging, false, 60 * MIN)).toBeNull();
    expect(autoEnterReason(charging, null, 60 * MIN)).toBeNull();
  });

  test("enters like a screensaver after the idle minutes", () => {
    const idle = { ...AUTO_OFF, idle_minutes: 5 };
    expect(autoEnterReason(idle, null, 5 * MIN - 1)).toBeNull();
    expect(autoEnterReason(idle, null, 5 * MIN)).toBe("idle");
  });
});

describe("modeReducer", () => {
  const watching: ModeState = { mode: { kind: "watching" }, charging: null, lastInput: 0 };
  const run = (state: ModeState, ...events: ModeEvent[]) => events.reduce(modeReducer, state);
  const onCharger = { ...AUTO_OFF, when_charging: true };

  test("starts on the charger after a minute without input, and input restarts the minute", () => {
    const docked = run(watching, { type: "charging", charging: true, now: 0 }, { type: "input", now: 50_000 });
    expect(run(docked, { type: "tick", now: 70_000, auto: onCharger }).mode).toEqual({ kind: "watching" });
    expect(run(docked, { type: "tick", now: 110_000, auto: onCharger }).mode).toEqual({
      kind: "active",
      reason: "charging",
    });
  });

  test("stays put when auto enter is off", () => {
    const docked = run(watching, { type: "charging", charging: true, now: 0 });
    expect(run(docked, { type: "tick", now: 10 * 60_000, auto: AUTO_OFF }).mode).toEqual({ kind: "watching" });
  });

  test("unplugging ends Standby only when the charger started it", () => {
    const docked = run(
      watching,
      { type: "charging", charging: true, now: 0 },
      { type: "tick", now: 60_000, auto: onCharger },
    );
    expect(run(docked, { type: "charging", charging: false, now: 1 }).mode).toEqual({ kind: "watching" });

    const manual = run(watching, { type: "charging", charging: true, now: 0 }, { type: "start", reason: "manual" });
    expect(run(manual, { type: "charging", charging: false, now: 1 }).mode).toEqual({
      kind: "active",
      reason: "manual",
    });
  });
});
