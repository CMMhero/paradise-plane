import { TIER_LABEL, type Achievement } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { earnedOn, groupAchievements, isMaskedSecret, secretsProgress, tierColumns, togglePin } from "./badge-groups";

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

describe("new sections and secrets", () => {
  test("lobby, radio, avatar and seasonal sections follow the original three", () => {
    const sections = groupAchievements([
      make("s", "seasonal"),
      make("r", "radio"),
      make("w", "work"),
      make("l", "lobby"),
      make("a", "avatar"),
      make("p", "plaza"),
    ]);
    expect(sections.map((s) => s.group)).toEqual(["work", "plaza", "lobby", "radio", "avatar", "seasonal"]);
  });

  test("a secret is masked only until a tier is earned", () => {
    const tier = (awarded_at: string | null) => ({ tier: 80 as const, threshold: 1, awarded_at, held_by: 0 });
    expect(isMaskedSecret({ hidden: true, tiers: [tier(null)] })).toBe(true);
    expect(isMaskedSecret({ hidden: true, tiers: [tier("2026-12-17T03:00:00Z")] })).toBe(false);
    expect(isMaskedSecret({ hidden: false, tiers: [tier(null)] })).toBe(false);
  });

  test("the tier row has one column per tier", () => {
    expect(tierColumns(1)).toBe("grid-cols-1");
    expect(tierColumns(3)).toBe("grid-cols-3");
  });
});

describe("secrets progress", () => {
  const secret = (code: string, group: Achievement["group"], earned: boolean): Achievement =>
    ({
      ...make(code, group),
      hidden: true,
      tiers: [{ tier: 40, threshold: 1, awarded_at: earned ? "2026-12-17T20:00:00Z" : null, held_by: 0 }],
    }) as unknown as Achievement;

  test("counts the lobby's earned secrets out of all of them and ignores everything else", () => {
    const list = [
      secret("a", "lobby", true),
      secret("b", "lobby", false),
      secret("c", "lobby", false),
      secret("d", "games", true),
      make("e", "lobby"),
    ];
    expect(secretsProgress(list)).toEqual({ found: 1, total: 3 });
    expect(secretsProgress([make("x", "work")])).toEqual({ found: 0, total: 0 });
  });
});
