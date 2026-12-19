import { describe, expect, test } from "vite-plus/test";
import { describeDue, fullDate } from "./time";

describe("Jakarta dates", () => {
  test("fullDate names the weekday and the date", () => {
    expect(fullDate(new Date("2026-12-19T09:00:00+07:00"))).toBe("Sat 19 Dec");
    // 20:00 UTC on Friday is already Saturday 03:00 in Jakarta.
    expect(fullDate(new Date("2026-12-18T20:00:00Z"))).toBe("Sat 19 Dec");
  });

  test("describeDue says today or tomorrow by the Jakarta calendar", () => {
    const now = new Date("2026-12-19T02:00:00+07:00");
    expect(describeDue(new Date("2026-12-19T14:30:00+07:00"), now)).toBe("Today 14:30");
    expect(describeDue(new Date("2026-12-20T09:00:00+07:00"), now)).toBe("Tomorrow 09:00");
    expect(describeDue(new Date("2026-12-22T09:00:00+07:00"), now)).toBe("Tue 22 Dec 09:00");
  });
});
