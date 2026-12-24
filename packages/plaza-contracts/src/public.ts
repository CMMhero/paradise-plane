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
  /** Plaza level from level XP (work + achievements + games). Missing from older servers. */
  level: z.int().min(1).optional(),
  /** Level XP: work XP plus what achievements and won games paid. Missing from older servers. */
  level_xp: z.int().nonnegative().optional(),
  /** The person's internal profile page inside Space ("View profile"). Null only for older servers. */
  profile_url: z.url().nullable(),
  /** The public page (`<origin>/<slug>`, or `/@<slug>` before short addresses are on) while published, else null. */
  public_url: z.url().nullable(),
  /**
   * The profile's address slug while the page is public, else null. Named `handle` because Space's
   * parser reads that name; it is the Space display name as a slug, not something picked.
   */
  handle: z.string().nullable(),
  /**
   * The profile banner, so Space's own profile cover shows the same thing (Plaza is the source).
   * `background` is a CSS background made of colours and numbers only. `space_cover`: show Space's
   * cover photo when the person has one, `background` otherwise; false: always `background`.
   * Missing from older servers.
   */
  banner: z.object({ background: z.string(), space_cover: z.boolean() }).optional(),
  /**
   * What the person wears from their Plaza collection: cosmetic ids from `cosmetics.ts` (avatar
   * border, name style, profile card style, background). Space can render them later; missing from
   * older servers.
   */
  styles: z
    .object({
      border: z.string(),
      name_style: z.string(),
      card_style: z.string(),
      background: z.string(),
      title: z.string().optional(),
      /** The chat bubble they picked in the lobby (`LobbyChatBubble`) and the body colour its `tint` style uses (2.47). */
      chat_bubble: z.string().optional(),
      chat_color: z.string().nullable().optional(),
    })
    .optional(),
});
export type PublicCard = z.infer<typeof PublicCard>;
