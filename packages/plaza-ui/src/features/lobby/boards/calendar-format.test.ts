import { describe, expect, test } from "vite-plus/test";
import {
  addDays,
  addMonths,
  dayOf,
  dayLabel,
  daysInMonth,
  groupDue,
  isoWeek,
  isYmd,
  localYmd,
  mergeWork,
  monthMatrix,
  moveDay,
  nextHoliday,
  nextHolidayLine,
  specialDaysByDay,
  specialDaysOfYear,
  specialDaysOn,
  weekdayIndex,
  weekStart,
} from "./calendar-format";

describe("dates", () => {
  test("the weekday is Monday-first", () => {
    expect(weekdayIndex("2026-12-21")).toBe(0); // Monday
    expect(weekdayIndex("2026-12-20")).toBe(6); // Sunday
    expect(weekdayIndex("1970-01-01")).toBe(3); // Thursday
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
  });

  test("days and months move without a daylight-saving slip", () => {
    // The days a European or American clock changes: still exactly one day apart.
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-11-01", -1)).toBe("2026-10-31");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
    expect(addMonths("2026-05-31", -3)).toBe("2026-02-28");
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
  });

  test("the device's own day is read from its local fields", () => {
    expect(localYmd(new Date(2026, 11, 20, 23, 59, 59))).toBe("2026-12-20");
    expect(localYmd(new Date(2026, 0, 1, 0, 0, 0))).toBe("2026-01-01");
    expect(localYmd(new Date(2026, 2, 29, 2, 30))).toBe("2026-03-29");
  });

  test("a due date is only a real day", () => {
    expect(isYmd("2026-02-28")).toBe(true);
    expect(isYmd("2026-02-30")).toBe(false);
    expect(isYmd("26-02-28")).toBe(false);
    expect(isYmd(null)).toBe(false);
    expect(dayOf("2026-12-20T17:00:00Z")).toBe("2026-12-20");
    expect(dayOf("soon")).toBeNull();
    expect(dayOf(null)).toBeNull();
  });
});

describe("week numbers", () => {
  test("ISO weeks, including the turn of the year", () => {
    expect(isoWeek("2026-01-01")).toEqual({ week: 1, year: 2026 }); // a Thursday
    expect(isoWeek("2026-12-20")).toEqual({ week: 51, year: 2026 });
    expect(isoWeek("2026-12-28")).toEqual({ week: 53, year: 2026 }); // 2026 has 53 weeks
    expect(isoWeek("2027-01-03")).toEqual({ week: 53, year: 2026 });
    expect(isoWeek("2027-01-04")).toEqual({ week: 1, year: 2027 });
    expect(isoWeek("2025-12-29")).toEqual({ week: 1, year: 2026 });
    expect(isoWeek("2024-12-30")).toEqual({ week: 1, year: 2025 });
    expect(isoWeek("2028-01-02")).toEqual({ week: 52, year: 2027 });
  });
});

describe("monthMatrix", () => {
  test("six Monday-first weeks that start with the week of the 1st", () => {
    const weeks = monthMatrix(2026, 11); // December 2026 starts on a Tuesday
    expect(weeks).toHaveLength(6);
    for (const week of weeks) expect(week.days).toHaveLength(7);
    expect(weeks[0]!.days[0]!.ymd).toBe("2026-11-30");
    expect(weeks[0]!.days[0]!.inMonth).toBe(false);
    expect(weeks[0]!.days[1]!.ymd).toBe("2026-12-01");
    expect(weeks[0]!.days[1]!.inMonth).toBe(true);
    expect(weeks[5]!.days[6]!.ymd).toBe("2027-01-10");
    expect(weeks.map((week) => week.week)).toEqual([49, 50, 51, 52, 53, 1]);
  });

  test("a month that starts on a Monday has no days before it", () => {
    const weeks = monthMatrix(2026, 5); // June 2026 starts on a Monday
    expect(weeks[0]!.days[0]!.ymd).toBe("2026-06-01");
    expect(weeks[0]!.days[0]!.inMonth).toBe(true);
    expect(weeks[0]!.week).toBe(23);
  });

  test("every day of the month appears once, in order, and weekends are marked", () => {
    for (const [year, month] of [
      [2026, 1],
      [2028, 1],
      [2026, 11],
      [2027, 0],
    ] as const) {
      const cells = monthMatrix(year, month).flatMap((week) => week.days);
      const inMonth = cells.filter((cell) => cell.inMonth).map((cell) => cell.day);
      expect(inMonth).toEqual(Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1));
      cells.forEach((cell, i) => {
        if (i > 0) expect(cell.ymd).toBe(addDays(cells[i - 1]!.ymd, 1));
        expect(cell.weekend).toBe(weekdayIndex(cell.ymd) >= 5);
      });
    }
  });
});

describe("holidays and special days", () => {
  const names = (ymd: string) => specialDaysOn(ymd).map((day) => day.name);

  test("fixed days", () => {
    expect(names("2026-12-25")).toEqual(["Natal"]);
    expect(names("2026-08-17")).toEqual(["HUT RI"]);
    expect(names("2026-01-01")).toEqual(["Tahun Baru Masehi"]);
    expect(names("2026-05-01")).toEqual(["Hari Buruh"]);
    expect(specialDaysOn("2026-12-25")[0]!.kind).toBe("holiday");
    expect(specialDaysOn("2026-10-31")[0]).toMatchObject({ name: "Halloween", kind: "special" });
  });

  test("moving days come from the season tables", () => {
    expect(names("2026-03-21")).toEqual(["Idulfitri (1 Syawal)"]);
    expect(names("2026-03-22")).toEqual(["Idulfitri (2 Syawal)"]);
    expect(names("2026-05-27")).toEqual(["Iduladha"]);
    expect(names("2026-02-17")).toEqual(["Tahun Baru Imlek"]);
    expect(names("2026-05-31")).toEqual(["Hari Raya Waisak"]);
    expect(specialDaysOn("2026-02-18")[0]).toMatchObject({ name: "Awal Ramadan", kind: "special" });
    // The SKB has not published Waisak beyond 2027, so there is none.
    expect(specialDaysOfYear(2028).some((day) => day.name.includes("Waisak"))).toBe(false);
  });

  test("Easter, Good Friday and Ascension follow the computus", () => {
    expect(names("2026-04-03")).toEqual(["Wafat Yesus Kristus"]);
    expect(names("2026-04-05")).toEqual(["Paskah"]);
    expect(names("2026-05-14")).toEqual(["Kenaikan Yesus Kristus"]);
  });

  test("a table entry that belongs to the next year is not listed in this one", () => {
    // 1454 H Idulfitri falls on 2033-01-03 and 1455 H on 2033-12-23: both are in 2033, none in 2032 twice.
    expect(specialDaysOfYear(2033).filter((day) => day.name === "Idulfitri (1 Syawal)")).toHaveLength(2);
    expect(specialDaysOfYear(2032).filter((day) => day.name === "Idulfitri (1 Syawal)")).toHaveLength(1);
  });

  test("a year is sorted, with holidays before special days of the same day", () => {
    const list = specialDaysOfYear(2026);
    const days = list.map((day) => day.ymd);
    expect(days).toEqual(days.slice().sort());
    expect(specialDaysOn("2026-12-31").map((day) => day.kind)).toEqual(["special"]);
  });

  test("a grid picks up the days of the neighbouring months it shows", () => {
    // December 2026's grid reaches 2027-01-01 (Tahun Baru) and 2026-11-30.
    const byDay = specialDaysByDay(monthMatrix(2026, 11));
    expect(byDay.get("2027-01-01")!.map((day) => day.name)).toEqual(["Tahun Baru Masehi"]);
    expect(byDay.get("2026-12-25")!.map((day) => day.name)).toEqual(["Natal"]);
    expect(byDay.has("2026-12-24")).toBe(false);
  });

  test("the next holiday on or after a day", () => {
    expect(nextHoliday("2026-12-20")?.name).toBe("Natal");
    expect(nextHoliday("2026-12-25")?.name).toBe("Natal");
    expect(nextHoliday("2026-12-26")).toMatchObject({ ymd: "2027-01-01", name: "Tahun Baru Masehi" });
  });
});

describe("due work", () => {
  const item = (id: string, targetDate: string | null) => ({ id, targetDate });

  test("groups work by due day and skips undated or malformed ones", () => {
    const grouped = groupDue([
      item("a", "2026-12-24"),
      item("b", "2026-12-24"),
      item("c", "2026-12-31T10:00:00Z"),
      item("d", null),
      item("e", "tomorrow"),
    ]);
    expect([...grouped.keys()]).toEqual(["2026-12-24", "2026-12-31"]);
    expect(grouped.get("2026-12-24")!.map((x) => x.id)).toEqual(["a", "b"]);
    expect(grouped.get("2026-12-31")!.map((x) => x.id)).toEqual(["c"]);
  });

  test("your work and your department's show an item once", () => {
    const merged = mergeWork([item("a", "2026-12-24"), item("b", null)], [item("b", null), item("c", "2026-12-25")]);
    expect(merged.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
});

describe("keyboard moves", () => {
  test("arrows move by a day or a week", () => {
    expect(moveDay("2026-12-20", "ArrowLeft")).toBe("2026-12-19");
    expect(moveDay("2026-12-20", "ArrowRight")).toBe("2026-12-21");
    expect(moveDay("2026-12-20", "ArrowUp")).toBe("2026-12-13");
    expect(moveDay("2026-12-20", "ArrowDown")).toBe("2026-12-27");
    expect(moveDay("2026-12-31", "ArrowRight")).toBe("2027-01-01");
  });

  test("Page Up and Page Down change the month, shift changes the year", () => {
    expect(moveDay("2026-03-31", "PageDown")).toBe("2026-04-30");
    expect(moveDay("2026-03-31", "PageUp")).toBe("2026-02-28");
    expect(moveDay("2026-12-20", "PageDown", true)).toBe("2027-12-20");
    expect(moveDay("2028-02-29", "PageUp", true)).toBe("2027-02-28");
  });

  test("Home and End go to the Monday and Sunday of the week", () => {
    expect(moveDay("2026-12-23", "Home")).toBe("2026-12-21");
    expect(moveDay("2026-12-23", "End")).toBe("2026-12-27");
    expect(moveDay("2026-12-20", "Home")).toBe("2026-12-14");
    expect(moveDay("2026-12-21", "End")).toBe("2026-12-27");
  });

  test("other keys are left alone", () => {
    expect(moveDay("2026-12-20", "Enter")).toBeNull();
    expect(moveDay("2026-12-20", "a")).toBeNull();
  });
});

describe("words", () => {
  test("a day's label for a screen reader", () => {
    expect(dayLabel("2026-12-25", ["Natal"], 2, false)).toBe("Friday, 25 December 2026, Natal, 2 work items due");
    expect(dayLabel("2026-12-20", [], 1, true)).toBe("Sunday, 20 December 2026, 1 work item due, today");
  });

  test("the next holiday line counts whole days", () => {
    expect(nextHolidayLine("Natal", "2026-12-25", "2026-12-20")).toBe("Next holiday: Natal, in 5 days.");
    expect(nextHolidayLine("Natal", "2026-12-25", "2026-12-24")).toBe("Next holiday: Natal, tomorrow.");
    expect(nextHolidayLine("Natal", "2026-12-25", "2026-12-25")).toBe("Next holiday: Natal, today.");
  });
});
