import { describe, expect, test } from "vite-plus/test";
import {
  movementText,
  podiumFrom,
  seasonAt,
  seasonIdsBetween,
  seasonLabel,
  shiftSeason,
  shiftWeek,
  weekLabel,
} from "./api";

describe("old week ids", () => {
  test("shift across the ISO new year", () => {
    expect(shiftWeek("2026-W50", 1)).toBe("2026-W51");
    expect(shiftWeek("2026-W52", 1)).toBe("2026-W53");
    expect(shiftWeek("2026-W53", 1)).toBe("2027-W01");
    expect(shiftWeek("2026-W01", -1)).toBe("2025-W52");
  });

  test("label a week by its Monday to Sunday", () => {
    expect(weekLabel("2026-W50")).toBe("Week 50, 7 Dec to 13 Dec");
  });
});

describe("movement text", () => {
  test("says the same thing in a glyph and in words", () => {
    expect(movementText({ direction: "up", by: 2 })).toEqual({ glyph: "▲ 2", spoken: "Up 2 places" });
    expect(movementText({ direction: "down", by: 1 })).toEqual({ glyph: "▼ 1", spoken: "Down 1 place" });
    expect(movementText({ direction: "new", by: 0 }).glyph).toBe("New");
    expect(movementText({ direction: "same", by: 0 }).spoken).toBe("Same place as last season");
  });
});

describe("seasons", () => {
  test("shift by quarters across the year end", () => {
    expect(shiftSeason("2026-Q4", 1)).toBe("2027-Q1");
    expect(shiftSeason("2026-Q1", -1)).toBe("2025-Q4");
    expect(shiftSeason("2026-Q2", 5)).toBe("2027-Q3");
  });

  test("list seasons newest first, down to the earliest", () => {
    expect(seasonIdsBetween("2026-Q3", "2027-Q1")).toEqual(["2027-Q1", "2026-Q4", "2026-Q3"]);
    expect(seasonIdsBetween("2020-Q1", "2027-Q1", 2)).toEqual(["2027-Q1", "2026-Q4"]);
  });

  test("label a season by its number and months", () => {
    expect(seasonLabel("2026-Q4")).toBe("Season 4 · Oct–Dec 2026");
    expect(seasonLabel("2027-Q1")).toBe("Season 1 · Jan–Mar 2027");
  });

  test("the season turns at midnight in Jakarta", () => {
    expect(seasonAt(new Date("2026-09-30T16:59:59Z"))).toBe("2026-Q3");
    expect(seasonAt(new Date("2026-09-30T17:00:00Z"))).toBe("2026-Q4");
  });
});

describe("podium", () => {
  test("takes at most three people placed first to third, ties sharing a place", () => {
    const rows = [{ rank: 1 }, { rank: 1 }, { rank: 3 }, { rank: 3 }, { rank: 5 }];
    expect(podiumFrom(rows)).toEqual([{ rank: 1 }, { rank: 1 }, { rank: 3 }]);
    expect(podiumFrom([{ rank: 4 }, { rank: null }])).toEqual([]);
  });
});
