import { z } from "zod";
import { BadgeTier, PinnedBadge } from "./public.ts";

/** Achievements and badges (module M2). Routes live under `/api/achievements/`. */

/** The tiers in order, named after pipe schedules. */
export const BADGE_TIERS = [40, 80, 160] as const satisfies readonly BadgeTier[];

/** The tier a weekly crown earns by placement: gold 160, silver 80, bronze 40. */
export const PLACE_TIER = { 1: 160, 2: 80, 3: 40 } as const satisfies Record<number, BadgeTier>;

/**
 * Level XP an achievement tier pays once, when it is first reached. It counts toward the Plaza
 * level (so the lobby's locked looks and rooms) but never toward season XP, flange classes or
 * leaderboards, which stay a measure of work. 5, 10 and 20 since 2.44 (was 10, 25 and 50): with the
 * cheaper level curve the old amounts made a collection of badges worth as many levels as months of work
 * (docs/xp-curve.md). It is read when the level is worked out, so the change applies to awards already held.
 */
export const ACHIEVEMENT_TIER_XP = { 40: 5, 80: 10, 160: 20 } as const satisfies Record<BadgeTier, number>;

export const MAX_PINNED = 3;

export const AchievementTier = z.object({
  tier: BadgeTier,
  threshold: z.int().positive(),
  awarded_at: z.iso.datetime({ offset: true }).nullable(),
  /** Share of active members holding this tier, 0 to 1. */
  held_by: z.number().min(0).max(1),
  /** Level XP this tier pays when reached (`ACHIEVEMENT_TIER_XP`). */
  xp: z.number().int().nonnegative().optional(),
});
export type AchievementTier = z.infer<typeof AchievementTier>;

/** Where an achievement sits on the page. Crowns and event badges have their own sections. */
export const AchievementGroup = z.enum(["work", "games", "sap-lab", "plaza", "lobby", "radio", "avatar", "seasonal"]);
export type AchievementGroup = z.infer<typeof AchievementGroup>;

export const Achievement = z.object({
  code: z.string(),
  group: AchievementGroup.default("work"),
  name: z.string(),
  emoji: z.string(),
  description: z.string(),
  /** What `value` counts, for example "items" or "days". */
  unit: z.string(),
  value: z.int().nonnegative(),
  /** The three tiers lowest first, or one tier for a one-off achievement. */
  tiers: z.array(AchievementTier).min(1).max(3),
  /**
   * A secret achievement. Until the person earns it, `name` is "???", `description` a hint and
   * `emoji` a lock, so the page does not give the trick away.
   */
  hidden: z.boolean().default(false),
});
export type Achievement = z.infer<typeof Achievement>;

export const EarnedBadge = PinnedBadge.extend({ awarded_at: z.iso.datetime({ offset: true }) });
export type EarnedBadge = z.infer<typeof EarnedBadge>;

/** `GET /api/achievements/me`. */
export const AchievementsMe = z.object({
  achievements: z.array(Achievement),
  /** What the profile popup shows: the person's pins, or their three rarest badges. */
  pinned: z.array(PinnedBadge).max(MAX_PINNED),
  /** True when the person never chose pins and `pinned` is the rarest three. */
  pinned_is_default: z.boolean(),
  /** Badges earned since the person last saw a toast for them. */
  unseen: z.array(EarnedBadge),
  /** Badges registered at run time (an event's own badge) that the person holds, newest first. */
  registered: z.array(EarnedBadge).default([]),
  /** Every weekly crown held (person podium and winning division), newest week first. Tier follows the place: 1st 160, 2nd 80, 3rd 40; a division crown is 160. */
  crowns: z.array(EarnedBadge).default([]),
  /**
   * Everything the person can pin: one entry per code at the highest tier held, across the catalog,
   * crowns (`crown_week`, `crown_division_week`) and event badges, in the order a profile page shows them.
   */
  held: z.array(PinnedBadge).default([]),
});
export type AchievementsMe = z.infer<typeof AchievementsMe>;

/** `PUT /api/achievements/me/pinned`. Codes of any held badge (achievement, crown or event); the highest tier held shows. `[]` pins nothing. */
export const PutPinnedBadges = z.object({
  codes: z
    .array(z.string())
    .max(MAX_PINNED)
    .refine((codes) => new Set(codes).size === codes.length, { message: "codes repeat" }),
});
export type PutPinnedBadges = z.infer<typeof PutPinnedBadges>;

/** `POST /api/achievements/me/seen`: stop toasting these. */
export const SeenBadges = z.object({
  badges: z.array(z.object({ code: z.string(), tier: BadgeTier })).max(100),
});
export type SeenBadges = z.infer<typeof SeenBadges>;
