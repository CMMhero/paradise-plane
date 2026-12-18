import { describe, expect, test } from "vite-plus/test";
import { fullDue, relativeDay } from "./time";

describe("reminder preview dates", () => {
  test("name the weekday and the date in Jakarta time", () => {
    expect(fullDue(new Date("2026-12-19T09:00:00+07:00"))).toBe("Sat 19 Dec 09:00");
    // 20:00 UTC on Friday is already Saturday 03:00 in Jakarta.
    expect(fullDue(new Date("2026-12-18T20:00:00Z"))).toBe("Sat 19 Dec 03:00");
  });

  test("say today or tomorrow by the Jakarta calendar", () => {
    const now = new Date("2026-12-19T02:00:00+07:00");
    expect(relativeDay(new Date("2026-12-19T09:00:00+07:00"), now)).toBe("today");
    expect(relativeDay(new Date("2026-12-20T09:00:00+07:00"), now)).toBe("tomorrow");
    expect(relativeDay(new Date("2026-12-22T09:00:00+07:00"), now)).toBeNull();
  });
});
