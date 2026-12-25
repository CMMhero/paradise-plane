import { z } from "zod";
import { FlangeClass } from "./public.ts";
import { EffortState } from "./effort.ts";
import { IssueEstimate, IssuePriority } from "./space-api.ts";

/** Work item weights, XS to XL. */
export const Weight = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(8)]);
export type Weight = z.infer<typeof Weight>;

export const Timeliness = z.enum(["on_time", "late", "very_late", "no_target"]);
export type Timeliness = z.infer<typeof Timeliness>;

/**
 * How the weight of an item was decided.
 *
 * - `estimate_ai_agreed`: estimate and AI within one step, the estimate counts.
 * - `ai_only`: no estimate, the AI weight (3 or less) counts.
 * - `ai_only_held`: no estimate and the AI said more than 3. 3 counts; the rest needs a lead.
 * - `disagreed_lower`: two or more steps apart, the lower one counts until a lead reviews it.
 * - `estimate_ai_unavailable` / `fallback_ai_unavailable`: the AI could not answer, so the
 *   estimate (or 2 without one) counts until the retry job reassesses it.
 * - `not_assessed`: the item earned nothing (closed within ten minutes), so no AI call was made.
 */
export const WeightBasis = z.enum([
  "estimate_ai_agreed",
  "ai_only",
  "ai_only_held",
  "disagreed_lower",
  "estimate_ai_unavailable",
  "fallback_ai_unavailable",
  "not_assessed",
]);
export type WeightBasis = z.infer<typeof WeightBasis>;

export const XpEventKind = z.enum(["issue", "weight_review", "event_bonus", "capped"]);
export type XpEventKind = z.infer<typeof XpEventKind>;

/** Why an item's XP waits: not lost, it is paid once the reason is gone. */
export const XpHold = z.enum(["description", "evidence", "daily_hours"]);
export type XpHold = z.infer<typeof XpHold>;

/** The factors of the rules VX01_v2 (docs/xp-rules-v2.md) behind a ledger row, in percent. */
export const XpFactors = z.object({
  version: z.literal("VX01_v2"),
  role: z.enum(["worker", "approver", "rejecter", "commenter", "assigner"]),
  /** Standard minutes and difficulty as the AI set them; `weight` = hours x difficulty x 10. */
  minutes: z.int().nonnegative(),
  difficulty_pct: z.int(),
  weight: z.number().nonnegative(),
  /** This person's part of the weight. */
  share_pct: z.number(),
  quality_pct: z.int(),
  time_pct: z.int(),
  /** `recorded_late`: written into Space after its due date, so it is never late. */
  due: z.enum(["on_time", "late", "recorded_late", "no_due_date"]),
  days_late: z.int().nonnegative(),
  repeat_pct: z.int(),
  urgency_pct: z.int(),
  /** Taken off for a long overdue item nobody touched. */
  stale_pct: z.int().nonnegative(),
  /**
   * Set on an approver's or rejecter's row that was paid for reviewing the item (2.47): what they did before
   * deciding, the percent it added to a plain decision, the XP that made (counted against `REVIEW_WEEKLY_CAP`) and
   * the part that came from a comment or file, which is not paid again as a comment.
   */
  review: z
    .object({
      comments: z.int().nonnegative(),
      edits: z.int().nonnegative(),
      files: z.int().nonnegative(),
      bonus_pct: z.number().nonnegative(),
      bonus_xp: z.int().nonnegative(),
      said_pct: z.number().nonnegative(),
    })
    .nullish(),
});
export type XpFactors = z.infer<typeof XpFactors>;

/** Why a ledger row has the amount it has. Snapshotted when the row is written. */
export const XpReason = z.object({
  issue_ref: z.string(),
  issue_name: z.string(),
  weight: Weight,
  basis: WeightBasis,
  estimate: z.object({ label: z.string(), kind: IssueEstimate.shape.kind, weight: Weight }).nullable(),
  ai: z.object({ weight: Weight, reason: z.string() }).nullable(),
  priority: IssuePriority,
  timeliness: Timeliness,
  /** Set when a guard changed the amount. */
  guard: z.enum(["quick_close", "daily_cap", "duplicate"]).nullable(),
  /**
   * Set on `weight_review` rows. `lead_lowered` and `duplicate_removed` rows are negative.
   * `duplicate_removed` is what the dedupe script writes to take back XP a repeated item was paid.
   * `rescored_v2` is the difference between what an item had paid and what VX01_v2 pays (the rescore script).
   * `timeliness_corrected` adds what an item recorded late and closed the same day was short once it counted as on time.
   */
  review: z
    .enum([
      "lead_confirmed",
      "lead_lowered",
      "ai_reassessed",
      "duplicate_removed",
      "activity_bonus",
      "timeliness_corrected",
      "rescored_v2",
    ])
    .nullable(),
  /**
   * Set with `guard: "duplicate"`: `same_day` paid nothing (the same item name already paid this
   * person that office day), `earlier` paid 0 because the same name was paid on another day (v2.41), and `within_week` is the old rule: half of the first one (rows written before 2.41).
   */
  repeat: z.enum(["same_day", "earlier", "within_week"]).nullish(),
  /**
   * Bonus for discussion and progress updates on the item (docs/xp-curve.md, "Activity bonus"):
   * the substantive comments, distinct commenters and progress updates counted, and the XP the
   * bonus added. On an `issue` row it is what the first grant paid; an `activity_bonus` review row
   * carries the totals at the 24 hour re-check and the extra XP that row paid.
   */
  activity: z
    .object({
      comments: z.int().nonnegative(),
      commenters: z.int().nonnegative(),
      updates: z.int().nonnegative(),
      bonus: z.int().nonnegative(),
    })
    .nullish(),
  /** Set on `event_bonus` rows: the sprint that paid the extra and its multiplier in percent. */
  event: z.object({ id: z.string(), title: z.string(), multiplier_pct: z.int() }).nullish(),
  /** Set on rows a history backfill wrote. The "+N XP" toast skips them. */
  backfill: z.boolean().nullish(),
  /** Set on every row the rules VX01_v2 wrote. */
  rules: XpFactors.nullish(),
  /**
   * Set on the `rescored_v2` rows that pay old work over ten standard hours a day in full (user decision
   * 2026-12-24). The first rescore had left that part unpaid.
   */
  paid_in_full: z.boolean().nullish(),
});
export type XpReason = z.infer<typeof XpReason>;

export const XpEvent = z.object({
  kind: XpEventKind,
  /** Negative only on a `weight_review` row where a lead lowered the weight. */
  xp: z.int(),
  /** When the work earned (completion or approval). */
  occurred_at: z.iso.datetime({ offset: true }),
  /** When Plaza wrote the row; the "+N XP" toast keys on it. */
  created_at: z.iso.datetime({ offset: true }),
  /** True when the row counts in the season the viewer is in now (a `capped` row never does). */
  counts_this_season: z.boolean(),
  reason: XpReason,
  /**
   * Since 2.47 a line of the history is one work item, not one ledger row: `xp` is what all its rows add up to for
   * the person and `reason` its most telling row. These are the rows behind it, in the order they were written,
   * when there is more than one. Absent on a line with one row and from older servers.
   */
  changes: z
    .array(
      z.object({
        kind: XpEventKind,
        xp: z.int(),
        review: XpReason.shape.review,
        role: XpFactors.shape.role.nullable(),
        paid_in_full: z.boolean(),
      }),
    )
    .optional(),
});
export type XpEvent = z.infer<typeof XpEvent>;

/** Why a finished item paid nothing. */
export const XpZeroWhy = z.enum([
  "duplicate",
  "own_rework",
  "repeat",
  "over_hours",
  "over_cap",
  "quick_close",
  "taken_back",
  "small",
]);
export type XpZeroWhy = z.infer<typeof XpZeroWhy>;

/** Days a repeat of the same item name still pays at most half (see `dedupeAmount` in the server's xp rules). */
export const REPEAT_WINDOW_DAYS = 7;

export const FLANGE_CLASSES = [150, 300, 600, 900, 1500, 2500] as const satisfies readonly FlangeClass[];

/**
 * Season XP needed for each class, index-aligned with `FLANGE_CLASSES`. A season is a calendar quarter
 * (since 2.36). The top two floors were refit in 2.44 to a quarter of real VX01_v2 work (docs/xp-curve.md):
 * a median active quarter (about 390) is the third class, the 80th percentile (about 650) the fourth, the
 * busiest regulars (1,500 to 2,900) the fifth, and the top class wants a very strong quarter: 3,500 alone,
 * or 3,050 on top of the 450 a fifth-class quarter carries in.
 */
export const CLASS_FLOORS = [0, 50, 180, 450, 1200, 3500] as const;

/**
 * The Plaza level: level XP on a power curve. Level XP is work XP (counted ledger rows by `day`) plus what
 * achievement tiers paid (`ACHIEVEMENT_TIER_XP`, by award date) plus what finished daily games paid
 * (`game-performance.ts`), all earned in one calendar year (Asia/Jakarta). It starts again on 1 January;
 * cosmetics unlocked by level keep the highest level reached in any year.
 *
 * Reaching level `n` takes `2 × (n^2.5 − 1)` level XP in total, rounded: level 2 is 9 XP (one hour of
 * routine work), 5 is 110, 10 is 630, 15 is 1,741, 20 is 3,576, 30 is 9,857 and 40 is 20,237. Refit in
 * 2.44 to a year of real VX01_v2 work (docs/xp-curve.md): the median active person ends a year around
 * level 12 to 14, the 80th percentile around 18, the busiest few around 30 to 34, and 40 and 50 stay
 * stretch goals. Up to level 35 every level costs less than under the 2.39 curve (`12 × (n² − 1)`), so
 * no real person's level went down with the change. Unlike the flange class it never drops at a season
 * change; within a year only a lead lowering a weight (or a correction) can take XP, and so a level, back.
 *
 * Season XP, the flange class and every leaderboard stay work XP only.
 */
export const LEVEL_XP_FACTOR = 2;
export const LEVEL_XP_POWER = 2.5;
export const MAX_LEVEL = 99;

/**
 * The easier start (2.48): up to level 5 a level costs half of the curve, then 5% more of it with each level, and from
 * `EASY_START_LEVEL` on the whole. Every cost went down or stayed, so nobody's level can drop from it.
 */
export const EASY_START_LEVEL = 15;
const startShare = (level: number) => Math.min(1, Math.max(0.5, 0.5 + (level - 5) * 0.05));

/** Lifetime XP needed to reach `level` (1 needs nothing). `balanced` false is the curve before 2.48. */
export const xpForLevel = (level: number, balanced = true): number => {
  const n = Math.min(Math.max(Math.floor(level), 1), MAX_LEVEL);
  return Math.round(Math.round(LEVEL_XP_FACTOR * (n ** LEVEL_XP_POWER - 1)) * (balanced ? startShare(n) : 1));
};

/** The level lifetime `xp` reaches, 1 to `MAX_LEVEL`. */
export function levelForXp(xp: number, balanced = true): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  let level = Math.min(Math.max(Math.floor((xp / LEVEL_XP_FACTOR + 1) ** (1 / LEVEL_XP_POWER)), 1), MAX_LEVEL);
  // Guard the float root and the rounding at exact boundaries.
  while (level < MAX_LEVEL && xpForLevel(level + 1, balanced) <= xp) level += 1;
  while (level > 1 && xpForLevel(level, balanced) > xp) level -= 1;
  return level;
}

/**
 * Level XP a finished daily game pays (2.46): a win pays `GAME_WIN_XP_MIN` to `GAME_WIN_XP_MAX` by how
 * well it was played (`game-performance.ts`), a finished play without a win `GAME_LOSS_XP`. Every finished
 * game pays in full, every day (user decision 2026-12-24; it was at most 12 a day and 40 a week before).
 * One play per game per day (the engine's key) is the only limit, so a game cannot be repeated for XP.
 */
export const GAME_WIN_XP_MIN = 2;
export const GAME_WIN_XP_MAX = 6;
export const GAME_LOSS_XP = 1;

/** Monday (`YYYY-MM-DD`) of the office week a `YYYY-MM-DD` day is in. */
export function weekStartOf(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** What `xp` from daily games adds to the level: half of it since the 2.48 rules (user decision 2026-12-24). The games pay in full. */
export const gameLevelXp = (xp: number, balanced = true): number =>
  balanced ? Math.floor(Math.max(0, xp) / 2) : Math.max(0, xp);

/** A person's level XP, where it came from, and where it puts them. */
export const LevelXp = z.object({
  /** The calendar year (Asia/Jakarta) these figures cover. */
  year: z.int(),
  /** `work + achievements + games + packs + weekly` of `year`; decides the level. */
  total: z.int().nonnegative(),
  work: z.int().nonnegative(),
  achievements: z.int().nonnegative(),
  games: z.int().nonnegative(),
  /** What the games paid, when half of it counts (2.48). Absent when it counts in full. */
  games_paid: z.int().nonnegative().optional(),
  /** Found in packs (2.47); 0 from an older server. */
  packs: z.int().nonnegative().default(0),
  /** The first items of each week, and what keeps a level where it was when the rules changed (2.48). */
  weekly: z.int().nonnegative().default(0),
  level: z.int().min(1).max(MAX_LEVEL),
  /** Level XP the current level started at. */
  level_at: z.int().nonnegative(),
  /** Level XP the next level starts at; null at `MAX_LEVEL`. */
  next_at: z.int().positive().nullable(),
  /** 0 to 1 within the current level; 1 at `MAX_LEVEL`. */
  progress: z.number().min(0).max(1),
});
export type LevelXp = z.infer<typeof LevelXp>;

const jakartaYear = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" });

/** `year` defaults to the current Asia/Jakarta year. */
export function levelXpFrom(parts: {
  work: number;
  achievements: number;
  games: number;
  packs?: number;
  weekly?: number;
  year?: number;
  /** The 2.48 rules: the easier start and games counted half. */
  balanced?: boolean;
}): LevelXp {
  const year = parts.year ?? Number(jakartaYear.format(new Date()));
  const work = Math.max(0, Math.round(parts.work));
  const achievements = Math.max(0, Math.round(parts.achievements));
  const paid = Math.max(0, Math.round(parts.games));
  const balanced = parts.balanced ?? true;
  const games = gameLevelXp(paid, balanced);
  const packs = Math.max(0, Math.round(parts.packs ?? 0));
  const weekly = Math.max(0, Math.round(parts.weekly ?? 0));
  const total = work + achievements + games + packs + weekly;
  const level = levelForXp(total, balanced);
  const levelAt = xpForLevel(level, balanced);
  const nextAt = level >= MAX_LEVEL ? null : xpForLevel(level + 1, balanced);
  const progress = nextAt === null ? 1 : Math.min(1, Math.max(0, (total - levelAt) / (nextAt - levelAt)));
  return {
    year,
    total,
    work,
    achievements,
    games,
    ...(balanced ? { games_paid: paid } : {}),
    packs,
    weekly,
    level,
    level_at: levelAt,
    next_at: nextAt,
    progress,
  };
}

/** A finished item whose XP waits, and for what. */
export const XpHeldItem = z.object({
  issue_ref: z.string(),
  issue_name: z.string(),
  finished_at: z.iso.datetime({ offset: true }),
  hold: XpHold,
  /** What it pays once released; null while the item has not been sized. */
  xp: z.int().nonnegative().nullable(),
});
export type XpHeldItem = z.infer<typeof XpHeldItem>;

/** XP found in an opened pack (2.47): level XP only. */
export const PackXp = z.object({
  /** "Premium pack", "Wardrobe pack". */
  pack: z.string(),
  xp: z.int().positive(),
  at: z.iso.datetime({ offset: true }),
});
export type PackXp = z.infer<typeof PackXp>;

/** `GET /api/xp/me`. */
export const XpMe = z.object({
  /** `YYYY-MM`, a calendar month in Asia/Jakarta. */
  season: z.string(),
  /** XP carried in from last season's class (the floor of one class below it). */
  carried: z.int().nonnegative(),
  /** XP earned this season. */
  earned: z.int().nonnegative(),
  /** `carried + earned`; decides the class. */
  season_xp: z.int().nonnegative(),
  flange_class: FlangeClass,
  next: z.object({ flange_class: FlangeClass, at: z.int() }).nullable(),
  /** 0 to 1 within the current class; 1 at the top class. */
  progress: z.number().min(0).max(1),
  recent: z.array(XpEvent),
  /** This year's level XP (work + achievements + games + packs) and the level it reaches. Season fields above are work only. */
  level: LevelXp,
  /** The highest level reached in any year. Cosmetic unlocks use it, so they never reset. */
  peak_level: z.int().min(1).max(MAX_LEVEL),
  /** Finished items whose XP waits, newest first, at most 20. Absent from servers before VX01_v2. */
  held: z.array(XpHeldItem).optional(),
  /** Items that paid nothing in the end, newest first (at most 50), and how many there are in all. Not in `recent`. */
  zero: z.object({ count: z.int().nonnegative(), items: z.array(XpEvent.extend({ why: XpZeroWhy })) }).optional(),
  /** The newest ledger rows that added XP, for the "+N XP" toast: `recent` shows an item's total instead. */
  fresh: z
    .array(z.object({ xp: z.int().positive(), label: z.string(), created_at: z.iso.datetime({ offset: true }) }))
    .optional(),
  /** XP found in packs, newest first. Absent from servers before 2.47. */
  packs: z.array(PackXp).optional(),
  /** The rewards for steady work (2.48). Absent until the rules are switched on. */
  effort: EffortState.optional(),
});
export type XpMe = z.infer<typeof XpMe>;

export const ReviewItem = z.object({
  issue_id: z.string(),
  issue_ref: z.string(),
  issue_name: z.string(),
  earned_at: z.iso.datetime({ offset: true }),
  /** Null when the item had no estimate and only the AI sized it. */
  estimate: z.object({ label: z.string(), weight: Weight }).nullable(),
  ai: z.object({ weight: Weight, reason: z.string() }),
  /** The weight paid now. */
  paid_weight: Weight,
  /** The weight `confirm` moves everyone to: higher pays the difference, lower takes it back. */
  proposed_weight: Weight,
  /** False when nobody in Plaza leads the item's department, so only an admin can decide it. */
  has_lead: z.boolean(),
  recipients: z.array(z.object({ sub: z.string(), name: z.string() })),
});
export type ReviewItem = z.infer<typeof ReviewItem>;

/**
 * `GET /api/xp/review`: items waiting for a lead, limited to the departments the viewer leads
 * (every item for admins), never items that pay the viewer.
 */
export const ReviewList = z.array(ReviewItem);

/** `POST /api/xp/review/:issueId`. `confirm` moves to the proposed weight, `keep` keeps the paid one. */
export const ReviewDecision = z.object({ decision: z.enum(["confirm", "keep"]) });
export type ReviewDecision = z.infer<typeof ReviewDecision>;

export const ReviewResult = z.object({ status: z.enum(["confirmed", "kept"]), final_weight: Weight });
export type ReviewResult = z.infer<typeof ReviewResult>;
