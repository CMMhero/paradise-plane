import { describe, expect, test } from "vite-plus/test";
import { movementText, shiftSeason, shiftWeek, weekIdsBetween, weekLabel } from "./api";

describe("week ids", () => {
  test("shift across the ISO new year", () => {
    expect(shiftWeek("2026-W50", 1)).toBe("2026-W51");
    expect(shiftWeek("2026-W52", 1)).toBe("2026-W53");
    expect(shiftWeek("2026-W53", 1)).toBe("2027-W01");
    expect(shiftWeek("2026-W01", -1)).toBe("2025-W52");
  });

  test("list weeks newest first, down to the earliest", () => {
    expect(weekIdsBetween("2026-W49", "2026-W51")).toEqual(["2026-W51", "2026-W50", "2026-W49"]);
    expect(weekIdsBetween("2026-W01", "2026-W51", 3)).toEqual(["2026-W51", "2026-W50", "2026-W49"]);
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
    expect(movementText({ direction: "same", by: 0 }).spoken).toBe("Same place as last week");
  });
});

describe("seasons", () => {
  test("shift by months", () => {
    expect(shiftSeason("2026-12", 1)).toBe("2027-01");
    expect(shiftSeason("2026-01", -1)).toBe("2025-12");
  });
});
