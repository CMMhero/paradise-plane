import type { XpEvent, XpFactors, XpReason } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { describeGrant, groupRecentGrants } from "./xp";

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

describe("rows of the rules VX01_v2", () => {
  const rules: XpFactors = {
    version: "VX01_v2",
    role: "worker",
    minutes: 120,
    difficulty_pct: 150,
    weight: 30,
    share_pct: 50,
    quality_pct: 80,
    time_pct: 90,
    due: "late",
    days_late: 1,
    repeat_pct: 50,
    urgency_pct: 110,
    stale_pct: 0,
  };
  const line = (overrides: Partial<XpFactors>, extra: Partial<XpReason> = {}) =>
    describeGrant({ kind: "issue", reason: { ...reason, ...extra, rules: { ...rules, ...overrides } } });

  test("name every factor that changed the amount, and only those", () => {
    expect(line({})).toBe(
      "2 h × 1.5 × 10 = 30 weight · your share 50% · 1 day late 90% · sent back once 80% · done before 50% · urgent 110%",
    );
    const plain = { share_pct: 100, quality_pct: 100, repeat_pct: 100, urgency_pct: 100, minutes: 15, weight: 2.5 };
    expect(line({ ...plain, difficulty_pct: 100, due: "no_due_date", time_pct: 100, days_late: 0 })).toBe(
      "15 min × 1 × 10 = 2.5 weight",
    );
  });

  test("say that work recorded later is not late", () => {
    expect(line({ due: "recorded_late", days_late: 0, time_pct: 100 })).toContain("recorded later, not late 100%");
  });

  test("read differently for an approver and for a recalculated item", () => {
    expect(line({ role: "approver", share_pct: 10 })).toBe("You approved it: 10% of 30 weight");
    expect(line({ role: "assigner", share_pct: 5 })).toBe("You wrote the task and gave it to someone: 5% of 30 weight");
    expect(line({}, { review: "rescored_v2" })).toMatch(/^Recalculated with the new rules: 2 h/);
    expect(line({}, { guard: "duplicate" })).toBe("Same work recorded twice, no XP");
  });
});

describe("groupRecentGrants", () => {
  const row = (kind: XpEvent["kind"], xp: number, ref: string, over: Partial<XpReason> = {}): XpEvent => ({
    kind,
    xp,
    occurred_at: "2026-12-22T03:00:00+07:00",
    created_at: "2026-12-22T03:00:00+07:00",
    counts_this_season: kind !== "capped",
    reason: { ...reason, issue_ref: ref, ...over },
  });

  test("one row per work item: the finish row stands for it and the counted XP is summed", () => {
    const groups = groupRecentGrants([
      row("capped", 120, "IT-1"),
      row("weight_review", 0, "IT-1", { guard: "daily_cap" }),
      row("issue", 80, "IT-1"),
      row("weight_review", 30, "IT-1"),
      row("issue", 50, "IT-2"),
    ]);
    expect(groups.map((g) => [g.event.reason.issue_ref, g.event.kind, g.total, g.folded])).toEqual([
      ["IT-1", "issue", 110, 3],
      ["IT-2", "issue", 50, 0],
    ]);
  });

  test("an item that only has a capped row shows that row; a bonus stands alone", () => {
    const groups = groupRecentGrants([row("capped", 90, "IT-9"), row("event_bonus", 10, "")]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ total: 90, folded: 0 });
  });
});
