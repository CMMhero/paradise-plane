import type { RadioTrack } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { ApiError } from "../common/http";
import {
  apiErrorCopy,
  auditTitle,
  clock,
  clockOffset,
  elapsedSeconds,
  INPUT_ERROR_COPY,
  playerStatusCopy,
  problemCopy,
  queueLength,
  remainingAllowance,
} from "./radio-format";

describe("clock", () => {
  test("formats minutes, hours and bad input", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(65.9)).toBe("1:05");
    expect(clock(3723)).toBe("1:02:03");
    expect(clock(-4)).toBe("0:00");
  });
});

describe("elapsedSeconds", () => {
  const track = { started_at: "2026-12-18T10:00:00.000Z", duration_s: 200 };
  const start = Date.parse(track.started_at);

  test("uses the server's clock through the offset", () => {
    // Our clock runs 5 s behind the server's.
    const offset = clockOffset("2026-12-18T10:01:00.000Z", start + 55_000);
    expect(offset).toBe(5_000);
    expect(elapsedSeconds(track, start + 55_000, offset)).toBe(60);
  });

  test("clamps to the track and to zero", () => {
    expect(elapsedSeconds(track, start + 900_000, 0)).toBe(200);
    expect(elapsedSeconds(track, start - 3_000, 0)).toBe(0);
  });

  test("is null before the track has audio", () => {
    expect(elapsedSeconds({ started_at: null, duration_s: 200 }, start, 0)).toBeNull();
  });
});

describe("queue helpers", () => {
  const track = (sub: string, duration_s: number) =>
    ({ requested_by: { sub, name: sub, avatar_url: null }, duration_s }) as RadioTrack;
  const queue = [track("ana", 100), track("budi", 80), track("ana", 70)];

  test("total length", () => expect(queueLength(queue)).toBe("4:10"));

  test("allowance counts what the person has waiting; admins have none", () => {
    expect(remainingAllowance(queue, "ana", 3, false)).toBe(1);
    expect(remainingAllowance(queue, "ana", 2, false)).toBe(0);
    expect(remainingAllowance(queue, "ana", 1, false)).toBe(0);
    expect(remainingAllowance(queue, "cici", 3, false)).toBe(3);
    expect(remainingAllowance(queue, "ana", 1, true)).toBe(Infinity);
  });
});

describe("copy", () => {
  test("every input error has a message", () => {
    for (const message of Object.values(INPUT_ERROR_COPY)) expect(message.length).toBeGreaterThan(5);
  });

  test("API errors map to plain words", () => {
    expect(apiErrorCopy(new ApiError(400, "host_not_allowed"))).toBe(INPUT_ERROR_COPY.host_not_allowed);
    expect(apiErrorCopy(new ApiError(429, "rate_limited"))).toMatch(/slow down/i);
    expect(apiErrorCopy(new ApiError(422, "banned"))).toMatch(/not allowed/i);
    expect(apiErrorCopy(new ApiError(409, "not_listening"))).toMatch(/listen/i);
    expect(apiErrorCopy(new ApiError(500, null))).toMatch(/try again/i);
    expect(apiErrorCopy(new Error("x"))).toMatch(/reach/i);
  });

  test("candidate problems", () => {
    expect(problemCopy("too_long", 600)).toBe("Longer than 10 min");
    expect(problemCopy("unknown_duration", 600)).toBe("Unknown length");
  });

  test("player status", () => {
    expect(playerStatusCopy("playing", null)).toBeNull();
    expect(playerStatusCopy("error", "radio_off")).toBe("Radio is off");
    expect(playerStatusCopy("connecting", null)).toBe("Connecting…");
    expect(playerStatusCopy("error", "network")).toMatch(/reconnecting/i);
  });

  test("audit title is read from detail", () => {
    expect(auditTitle({ title: "Song" })).toBe("Song");
    expect(auditTitle({ title: 4 })).toBeNull();
    expect(auditTitle({})).toBeNull();
  });
});
