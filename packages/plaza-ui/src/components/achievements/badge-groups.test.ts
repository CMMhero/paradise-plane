import { TIER_LABEL, type Achievement } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { earnedOn, groupAchievements, togglePin } from "./badge-groups";

const make = (code: string, group: Achievement["group"]): Achievement =>
  ({
    code,
    group,
    name: code,
    emoji: "x",
    description: "",
    unit: "items",
    value: 0,
    tiers: [],
  }) as unknown as Achievement;

describe("badge groups", () => {
  test("sections keep catalog order and drop empty groups", () => {
    const sections = groupAchievements([make("a", "games"), make("b", "work"), make("c", "games")]);
    expect(sections.map((s) => [s.title, s.achievements.map((a) => a.code)])).toEqual([
      ["Work and streaks", ["b"]],
      ["Games", ["a", "c"]],
    ]);
  });

  test("toggling pins keeps order, appends last and refuses a fourth", () => {
    expect(togglePin(["a", "b"], "c", 3)).toEqual(["a", "b", "c"]);
    expect(togglePin(["a", "b", "c"], "d", 3)).toEqual(["a", "b", "c"]);
    expect(togglePin(["a", "b", "c"], "b", 3)).toEqual(["a", "c"]);
  });

  test("dates show in Jakarta and the tier label is the shared one", () => {
    expect(earnedOn({ awarded_at: "2026-12-17T20:00:00Z" })).toBe("18 Dec 2026");
    expect(TIER_LABEL(80)).toBe("SCH 80");
  });
});
