import { z } from "zod";
import { BadgeTier, PinnedBadge } from "./public.ts";

/** Achievements and badges (module M2). Routes live under `/api/achievements/`. */

/** The tiers in order, named after pipe schedules. */
export const BADGE_TIERS = [40, 80, 160] as const satisfies readonly BadgeTier[];

export const MAX_PINNED = 3;

export const AchievementTier = z.object({
  tier: BadgeTier,
  threshold: z.int().positive(),
  awarded_at: z.iso.datetime({ offset: true }).nullable(),
  /** Share of active members holding this tier, 0 to 1. */
  held_by: z.number().min(0).max(1),
});
export type AchievementTier = z.infer<typeof AchievementTier>;

export const Achievement = z.object({
  code: z.string(),
  name: z.string(),
  emoji: z.string(),
  description: z.string(),
  /** What `value` counts, for example "items" or "days". */
  unit: z.string(),
  value: z.int().nonnegative(),
  /** Always the three tiers, lowest first. */
  tiers: z.array(AchievementTier).length(3),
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
});
export type AchievementsMe = z.infer<typeof AchievementsMe>;

/** `PUT /api/achievements/me/pinned`. Codes of held achievements; the highest tier held shows. `[]` pins nothing. */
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
