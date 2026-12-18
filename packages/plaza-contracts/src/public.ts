import { z } from "zod";

/** Contract 3: `GET /api/public/users/<sub>/card`, read by the Space profile popup. */

export const BadgeTier = z.union([z.literal(40), z.literal(80), z.literal(160)]);
export type BadgeTier = z.infer<typeof BadgeTier>;

/** How a tier reads everywhere a badge shows: Plaza, the public page, and the Space profile popup. */
export const TIER_LABEL = (tier: number) => `SCH ${tier}`;

export const FlangeClass = z.union([
  z.literal(150),
  z.literal(300),
  z.literal(600),
  z.literal(900),
  z.literal(1500),
  z.literal(2500),
]);
export type FlangeClass = z.infer<typeof FlangeClass>;

export const PinnedBadge = z.object({
  code: z.string(),
  tier: BadgeTier,
  emoji: z.string(),
  name: z.string(),
});
export type PinnedBadge = z.infer<typeof PinnedBadge>;

export const PublicCard = z.object({
  pinned_badges: z.array(PinnedBadge),
  streak: z.int().nonnegative(),
  flange_class: FlangeClass,
  /** The person's internal profile page inside Space ("View profile"). Null only for older servers. */
  profile_url: z.url().nullable(),
  /** The public page (`<origin>/@<handle>`) while published, else null. */
  public_url: z.url().nullable(),
  /** The person's handle, once chosen. */
  handle: z.string().nullable(),
});
export type PublicCard = z.infer<typeof PublicCard>;
