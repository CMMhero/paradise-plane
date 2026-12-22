import type { XpReason } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { describeGrant } from "./xp";

const reason: XpReason = {
  issue_ref: "IT-1",
  issue_name: "Fix the pump",
  weight: 3,
  basis: "estimate_ai_agreed",
  estimate: { label: "M", kind: "categories", weight: 3 },
  ai: { weight: 3, reason: "About a day." },
  priority: "high",
  timeliness: "on_time",
  guard: null,
  review: null,
};

describe("describeGrant", () => {
  test.each<[string, Partial<XpReason>, string]>([
    ["agreed", {}, "Estimate M, AI agreed"],
    [
      "points estimate",
      { estimate: { label: "5", kind: "points", weight: 5 }, weight: 5 },
      "Estimate 5 points, AI agreed",
    ],
    ["no estimate", { basis: "ai_only", estimate: null, ai: { weight: 5, reason: "" } }, "No estimate, AI sized it L"],
    [
      "disagreement",
      {
        basis: "disagreed_lower",
        estimate: { label: "XS", kind: "categories", weight: 1 },
        weight: 1,
        ai: { weight: 5, reason: "" },
      },
      "Estimate XS, AI said L: counted as XS until a lead reviews",
    ],
    ["AI down", { basis: "estimate_ai_unavailable", ai: null }, "Estimate M, AI check pending"],
    [
      "fallback",
      { basis: "fallback_ai_unavailable", estimate: null, ai: null, weight: 2 },
      "No estimate, counted as S until the AI checks it",
    ],
    ["quick close", { guard: "quick_close", basis: "not_assessed" }, "Closed within 10 minutes of creation, no XP"],
    ["capped part", { guard: "daily_cap" }, "Estimate M, AI agreed. Part of it went over the daily cap"],
    [
      "AI only, held at M",
      { basis: "ai_only_held", estimate: null, ai: { weight: 8, reason: "" }, weight: 3 },
      "No estimate, AI said XL: counted as M until a lead reviews",
    ],
    ["lead review", { review: "lead_confirmed", weight: 5 }, "Lead confirmed size L"],
    ["lead lowered", { review: "lead_lowered", weight: 1 }, "Lead lowered the size to XS"],
    [
      "repeat the same day",
      { guard: "duplicate", repeat: "same_day" },
      "Same item name already paid today: no XP for the repeat",
    ],
    [
      "repeat within a week",
      { guard: "duplicate", repeat: "within_week" },
      "Same item name again within 7 days: pays at most half the first one",
    ],
    [
      "bonus on the first grant",
      { activity: { comments: 3, commenters: 2, updates: 1, bonus: 6 } },
      "Estimate M, AI agreed. Includes +6 XP bonus for discussion and progress updates: 3 comments by 2 people, 1 progress update",
    ],
    [
      "no bonus, nothing added",
      { activity: { comments: 0, commenters: 0, updates: 0, bonus: 0 } },
      "Estimate M, AI agreed",
    ],
    [
      "bonus paid later",
      { review: "activity_bonus", activity: { comments: 4, commenters: 2, updates: 0, bonus: 9 } },
      "Bonus for discussion and progress updates: 4 comments by 2 people",
    ],
    [
      "dedupe correction",
      { guard: "duplicate", repeat: "same_day", review: "duplicate_removed" },
      "Same item name already paid today: no XP for the repeat",
    ],
  ])("%s", (_name, overrides, expected) => {
    expect(describeGrant({ kind: "issue", reason: { ...reason, ...overrides } })).toBe(expected);
  });

  test("capped rows say they did not count", () => {
    expect(describeGrant({ kind: "capped", reason: { ...reason, guard: "daily_cap" } })).toBe(
      "Over the 800 XP daily cap, kept for the record",
    );
  });
});
