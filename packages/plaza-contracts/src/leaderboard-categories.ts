import { z } from "zod";
import { Movement } from "./leaderboard.ts";
import { SpaceDivision } from "./space-api.ts";

/**
 * Leaderboards beyond work XP: one board per category (level, collection, achievements, daily
 * games, streaks, mini golf), each over the periods its data supports. The work-XP boards stay
 * on `/api/leaderboard`; these are `GET /api/leaderboard/categories` and
 * `GET /api/leaderboard/c/:category?period=`.
 */

export const LEADERBOARD_CATEGORY_IDS = ["level", "collection", "achievements", "games", "streaks", "golf"] as const;
export const LeaderboardCategoryId = z.enum(LEADERBOARD_CATEGORY_IDS);
export type LeaderboardCategoryId = z.infer<typeof LeaderboardCategoryId>;

/**
 * `season` is the current calendar quarter, `year` the current calendar year, `month` the current
 * calendar month (all Asia/Jakarta) and `all` has no start. `current` and `best` are the two views of
 * the streak board, which has no time window.
 */
export const LeaderboardPeriodId = z.enum(["season", "year", "month", "all", "current", "best"]);
export type LeaderboardPeriodId = z.infer<typeof LeaderboardPeriodId>;

export const LeaderboardPeriod = z.object({ id: LeaderboardPeriodId, label: z.string() });
export type LeaderboardPeriod = z.infer<typeof LeaderboardPeriod>;

export const LeaderboardCategory = z.object({
  id: LeaderboardCategoryId,
  label: z.string(),
  /** One sentence on what is ranked and how ties break. */
  description: z.string(),
  periods: z.array(LeaderboardPeriod).min(1),
  default_period: LeaderboardPeriodId,
});
export type LeaderboardCategory = z.infer<typeof LeaderboardCategory>;

export const LeaderboardCategories = z.object({ categories: z.array(LeaderboardCategory) });
export type LeaderboardCategories = z.infer<typeof LeaderboardCategories>;

export const CategoryEntry = z.object({
  /** Null when the person has nothing on this board; those rows are never listed in `entries`. */
  rank: z.int().positive().nullable(),
  sub: z.string(),
  name: z.string(),
  avatar_url: z.string().nullable(),
  division: SpaceDivision.nullable(),
  /** The number the board ranks on. */
  value: z.int().nonnegative(),
  /** `value` as shown on the row, for example `42%` or `1,280 XP`. */
  display: z.string(),
  /** A second line under the name: the numbers behind the rank. */
  detail: z.string().nullable(),
  /** Against the previous period; null where the period has no predecessor (all time, streaks, level). */
  movement: Movement.nullable(),
  is_me: z.boolean(),
});
export type CategoryEntry = z.infer<typeof CategoryEntry>;

/** `GET /api/leaderboard/c/:category`: the top 50, and the caller's own row (ranked or not). */
export const CategoryBoard = z.object({
  category: LeaderboardCategory,
  period: LeaderboardPeriodId,
  /** Human label of the period window, for example `Season 4 · Oct–Dec 2026` or `2026`. Null for all time. */
  window_label: z.string().nullable(),
  entries: z.array(CategoryEntry).max(50),
  me: CategoryEntry.nullable(),
  /** How many people hold a rank, so the viewer can read "12 of 80". */
  ranked_count: z.int().nonnegative(),
});
export type CategoryBoard = z.infer<typeof CategoryBoard>;
