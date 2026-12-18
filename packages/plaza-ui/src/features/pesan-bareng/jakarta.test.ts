import { describe, expect, test } from "vite-plus/test";
import { addMinutesInput, describeCountdown, effectiveStatus, fromJakartaInput, toJakartaInput } from "./jakarta";

describe("Jakarta datetime-local helpers", () => {
  test("write an instant as Jakarta wall time", () => {
    expect(toJakartaInput(new Date("2026-12-19T02:30:00Z"))).toBe("2026-12-19T09:30");
    expect(toJakartaInput(new Date("2026-12-18T20:00:00Z"))).toBe("2026-12-19T03:00");
  });
  test("read an input value as +07:00", () => {
    const iso = fromJakartaInput("2026-12-19T09:30");
    expect(iso).toBe("2026-12-19T09:30:00+07:00");
    expect(new Date(iso!).toISOString()).toBe("2026-12-19T02:30:00.000Z");
  });
  test("round trips", () => {
    const value = "2026-01-01T00:05";
    expect(toJakartaInput(new Date(fromJakartaInput(value)!))).toBe(value);
  });
  test("reject empty, partial and impossible values", () => {
    expect(fromJakartaInput("")).toBeNull();
    expect(fromJakartaInput("2026-12-19")).toBeNull();
    expect(fromJakartaInput("2026-02-31T10:00")).toBeNull();
    expect(fromJakartaInput("2026-12-19T25:00")).toBeNull();
  });
  test("quick chips add minutes across midnight", () => {
    expect(addMinutesInput(new Date("2026-12-19T16:50:00Z"), 15)).toBe("2026-12-20T00:05");
    expect(addMinutesInput(new Date("2026-12-19T16:50:00Z"), 30)).toBe("2026-12-20T00:20");
    expect(addMinutesInput(new Date("2026-12-19T02:00:00Z"), 60)).toBe("2026-12-19T10:00");
  });
});

describe("describeCountdown", () => {
  const min = 60_000;
  test("steps from minutes to days", () => {
    expect(describeCountdown(0)).toBe("Cutoff passed");
    expect(describeCountdown(-5 * min)).toBe("Cutoff passed");
    expect(describeCountdown(30_000)).toBe("Less than a minute left");
    expect(describeCountdown(12 * min + 59_000)).toBe("12 min left");
    expect(describeCountdown(65 * min)).toBe("1 h 05 min left");
    expect(describeCountdown(120 * min)).toBe("2 h left");
    expect(describeCountdown(51 * 60 * min)).toBe("2 d 3 h left");
    expect(describeCountdown(48 * 60 * min)).toBe("2 d left");
  });
});

describe("effectiveStatus", () => {
  const now = new Date("2026-12-19T10:00:00Z");
  test("an open order past its cutoff counts as closed", () => {
    expect(effectiveStatus("open", "2026-12-19T09:59:00Z", now)).toBe("closed");
    expect(effectiveStatus("open", "2026-12-19T10:01:00Z", now)).toBe("open");
  });
  test("cancelled and closed stay as they are", () => {
    expect(effectiveStatus("cancelled", "2026-12-19T09:00:00Z", now)).toBe("cancelled");
    expect(effectiveStatus("closed", "2026-12-19T11:00:00Z", now)).toBe("closed");
  });
});
