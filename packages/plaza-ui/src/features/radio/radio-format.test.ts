import { NOTICE_SHOW_MS, type RadioNotice, type RadioTrack } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { ApiError } from "../common/http";
import {
  apiErrorCopy,
  auditTitle,
  clock,
  clockOffset,
  elapsedSeconds,
  INPUT_ERROR_COPY,
  lengthLabel,
  listeningText,
  NOTICE_COPY,
  noticeVisible,
  playerStatusCopy,
  progressPercent,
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

  test("a live item has no length: it never clamps and never yields NaN", () => {
    const live = { started_at: track.started_at, duration_s: null };
    expect(elapsedSeconds(live, start + 7_200_000, 0)).toBe(7_200);
    expect(elapsedSeconds(live, start - 3_000, 0)).toBe(0);
    expect(progressPercent(7_200, null)).toBe(0);
    expect(progressPercent(null, 200)).toBe(0);
    expect(progressPercent(50, 200)).toBe(25);
    expect(progressPercent(500, 200)).toBe(100);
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

  test("live items add nothing to the total and show LIVE instead of a length", () => {
    const live = { live: true, duration_s: null } as RadioTrack;
    expect(queueLength([...queue, live])).toBe("4:10");
    expect(lengthLabel(live)).toBe("LIVE");
    expect(lengthLabel({ live: false, duration_s: 65 })).toBe("1:05");
    expect(lengthLabel({ live: false, duration_s: null })).toBe("");
  });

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

  test("new live errors and problems have short copy", () => {
    expect(INPUT_ERROR_COPY.private_address).toMatch(/private/i);
    expect(problemCopy("upcoming", 600)).toBe("Not live yet");
    expect(problemCopy("not_audio", 600)).toBe("Not an audio stream");
    expect(apiErrorCopy(new ApiError(400, "private_address"))).toBe(INPUT_ERROR_COPY.private_address);
    expect(NOTICE_COPY.stream_dropped).toBe("Stream lost, skipped");
    expect(NOTICE_COPY.live_cap).toBe("Live time limit reached");
    expect(NOTICE_COPY.station_paused).toBe("Station paused for the queue");
  });

  test("a notice is visible for NOTICE_SHOW_MS on the server's clock, then gone", () => {
    const at = "2026-12-18T10:00:00.000Z";
    const notice: RadioNotice = { kind: "live_cap", title: null, at };
    const start = Date.parse(at);
    expect(noticeVisible(null, start, 0)).toBe(false);
    expect(noticeVisible(notice, start + 1_000, 0)).toBe(true);
    expect(noticeVisible(notice, start + NOTICE_SHOW_MS - 1, 0)).toBe(true);
    expect(noticeVisible(notice, start + NOTICE_SHOW_MS, 0)).toBe(false);
    // Our clock is 10 s behind the server's: the notice has aged 10 s more than it looks.
    expect(noticeVisible(notice, start + NOTICE_SHOW_MS - 5_000, 10_000)).toBe(false);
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

describe("listeningText", () => {
  const p = (sub: string, name = sub) => ({ sub, name });
  test("puts you first, then the others by name", () => {
    expect(listeningText([p("ana", "Ana")], "ana")).toBe("You are listening");
    expect(listeningText([p("budi", "Budi")], "ana")).toBe("Budi is listening");
    expect(listeningText([p("citra", "Citra"), p("ana", "Ana"), p("budi", "Budi")], "ana")).toBe(
      "You, Budi and Citra are listening",
    );
    expect(listeningText([p("a", "A"), p("b", "B"), p("c", "C"), p("me", "Me"), p("d", "D")], "me")).toBe(
      "You, A and 3 others are listening",
    );
    expect(listeningText([], "ana")).toBe("");
  });
});
