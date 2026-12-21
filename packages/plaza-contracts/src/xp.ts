import { z } from "zod";
import { FlangeClass } from "./public.ts";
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
  guard: z.enum(["quick_close", "daily_cap"]).nullable(),
  /** Set on `weight_review` rows. `lead_lowered` rows are negative. */
  review: z.enum(["lead_confirmed", "lead_lowered", "ai_reassessed"]).nullable(),
  /** Set on `event_bonus` rows: the sprint that paid the extra and its multiplier in percent. */
  event: z.object({ id: z.string(), title: z.string(), multiplier_pct: z.int() }).nullish(),
  /** Set on rows a history backfill wrote. The "+N XP" toast skips them. */
  backfill: z.boolean().nullish(),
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
});
export type XpEvent = z.infer<typeof XpEvent>;

export const FLANGE_CLASSES = [150, 300, 600, 900, 1500, 2500] as const satisfies readonly FlangeClass[];

/** Season XP needed for each class, index-aligned with `FLANGE_CLASSES`. */
export const CLASS_FLOORS = [0, 500, 1500, 3000, 5000, 8000] as const;

/**
 * The Plaza level: level XP on a gentle quadratic. Level XP is work XP (counted ledger rows by
 * `day`) plus what achievement tiers paid (`ACHIEVEMENT_TIER_XP`, by award date) plus what won daily
 * games paid (`GAME_XP_STEPS`), all earned in one calendar year (Asia/Jakarta). It starts again on
 * 1 January; cosmetics unlocked by level keep the highest level reached in any year. Reaching
 * level `n` takes `30 × (n² − 1)` level XP in total, so level 2 is 90 XP, level 5 720, level 10
 * 2,970, level 20 11,970 and level 30 26,970. Unlike the flange class it never drops at a season
 * change; within a year only a lead lowering a weight can take XP, and so a level, back.
 *
 * Season XP, the flange class and every leaderboard stay work XP only.
 */
export const LEVEL_XP_FACTOR = 30;
export const MAX_LEVEL = 99;

/** Lifetime XP needed to reach `level` (1 needs nothing). */
export const xpForLevel = (level: number): number =>
  LEVEL_XP_FACTOR * (Math.min(Math.max(Math.floor(level), 1), MAX_LEVEL) ** 2 - 1);

/** The level lifetime `xp` reaches, 1 to `MAX_LEVEL`. */
export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  let level = Math.min(Math.floor(Math.sqrt(xp / LEVEL_XP_FACTOR + 1)), MAX_LEVEL);
  // Guard the float square root at exact boundaries.
  while (level < MAX_LEVEL && xpForLevel(level + 1) <= xp) level += 1;
  while (level > 1 && xpForLevel(level) > xp) level -= 1;
  return level;
}

/**
 * Level XP a won daily game pays, by how many games the person already won that Jakarta day:
 * the first win pays 20, the fifth 5, and nothing after. One play per game per day (the engine's
 * key) caps each game at one paid result a day, and the steps cap a day at `GAME_XP_DAILY_CAP`.
 */
export const GAME_XP_STEPS = [20, 15, 10, 10, 5] as const;
export const GAME_XP_DAILY_CAP = 60;

/** What the next win pays after `paidWins` paid wins worth `paidXp` today. */
export function gameXpFor(paidWins: number, paidXp: number): number {
  const step = GAME_XP_STEPS[paidWins] ?? 0;
  return Math.max(0, Math.min(step, GAME_XP_DAILY_CAP - paidXp));
}

/** A person's level XP, where it came from, and where it puts them. */
export const LevelXp = z.object({
  /** The calendar year (Asia/Jakarta) these figures cover. */
  year: z.int(),
  /** `work + achievements + games` of `year`; decides the level. */
  total: z.int().nonnegative(),
  work: z.int().nonnegative(),
  achievements: z.int().nonnegative(),
  games: z.int().nonnegative(),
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
export function levelXpFrom(parts: { work: number; achievements: number; games: number; year?: number }): LevelXp {
  const year = parts.year ?? Number(jakartaYear.format(new Date()));
  const work = Math.max(0, Math.round(parts.work));
  const achievements = Math.max(0, Math.round(parts.achievements));
  const games = Math.max(0, Math.round(parts.games));
  const total = work + achievements + games;
  const level = levelForXp(total);
  const levelAt = xpForLevel(level);
  const nextAt = level >= MAX_LEVEL ? null : xpForLevel(level + 1);
  const progress = nextAt === null ? 1 : Math.min(1, Math.max(0, (total - levelAt) / (nextAt - levelAt)));
  return { year, total, work, achievements, games, level, level_at: levelAt, next_at: nextAt, progress };
}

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
  /** This year's level XP (work + achievements + games) and the level it reaches. Season fields above are work only. */
  level: LevelXp,
  /** The highest level reached in any year. Cosmetic unlocks use it, so they never reset. */
  peak_level: z.int().min(1).max(MAX_LEVEL),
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
