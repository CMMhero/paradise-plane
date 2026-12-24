import { z } from "zod";
import { RARITIES } from "./cards.ts";
import { UnlockRuleSchema } from "./collection.ts";

/*
 * The admin collectibles catalog (`GET /api/collection/admin/catalog`, Plaza admins only; Space's
 * God Mode > Plaza > Collectibles reads it through its own proxy). Read-only: every collectible
 * kind Plaza hands out, with its unlock requirement and how many active members own it.
 *
 * Ownership is counted over ACTIVE members only. `owned_by` is null where nobody can "own" the
 * thing in a countable way (a retired item with no records, the streak bonus rule).
 */

export const CATALOG_CATEGORIES = [
  "cards",
  "border",
  "name_style",
  "card_style",
  "background",
  "lobby",
  "achievements",
  "trophies",
  "covers",
  "stickers",
  "packs",
  "season_rewards",
  "level_rewards",
  "daily",
] as const;
export const CatalogCategoryId = z.enum(CATALOG_CATEGORIES);
export type CatalogCategoryId = z.infer<typeof CatalogCategoryId>;

export const CATALOG_CATEGORY_LABEL: Record<CatalogCategoryId, string> = {
  cards: "Trading cards",
  border: "Avatar borders",
  name_style: "Name styles",
  card_style: "Profile card styles",
  background: "Profile backgrounds",
  lobby: "Lobby look parts",
  achievements: "Achievements",
  trophies: "Trophies",
  covers: "Book covers",
  stickers: "Photo booth stickers",
  packs: "Pack tiers",
  season_rewards: "Season rewards",
  level_rewards: "Level rewards",
  daily: "Daily pack and streak",
};

const RarityEnum = z.enum(RARITIES);

/** How a pack tier rolls (`PACK_SPECS`), for the pack-tier rows. */
export const CatalogPack = z.object({
  tier: z.string(),
  size: z.int().positive(),
  /** The size letter (XS to XL), or "God". */
  size_label: z.string().default(""),
  /** Rarity odds in percent, one per rarity (0 for a rarity the tier never rolls). */
  rates: z.record(z.string(), z.number()),
  /** Finish odds in percent (`special`, `holo`, `foil`). */
  finish: z.record(z.string(), z.number()),
  floor: RarityEnum,
  guaranteed: z.object({ slots: z.int(), rarity: RarityEnum }).nullable(),
  hint: z.string(),
});
export type CatalogPack = z.infer<typeof CatalogPack>;

export const CatalogItem = z.object({
  /** Unique inside its category. */
  id: z.string(),
  category: CatalogCategoryId,
  /** The sub-group: a card collection, a lobby look field, an achievement group, a rank band. */
  group: z.string().nullable(),
  /** Always null since 2.47 (the cards are one set); kept so an older page still parses the catalog. */
  series: z.string().nullable(),
  name: z.string(),
  rarity: RarityEnum.nullable(),
  /** A tier label that is not a rarity: a pack's material, an achievement's top tier. */
  tier: z.string().nullable(),
  /** The exact unlock requirement, in words, from the unlock registry. */
  requirement: z.string(),
  rules: z.array(UnlockRuleSchema).default([]),
  /** Obtainable now. False: an unreleased series, a retired crown, an item whose trigger is not wired yet. */
  released: z.boolean(),
  /** A secret achievement: its name and trick stay hidden from members until they earn it. */
  hidden: z.boolean().default(false),
  animated: z.boolean().default(false),
  /** Active members who own it, or null when it is not countable. */
  owned_by: z.int().nonnegative().nullable(),
  /** `owned_by` over active members, 0 to 1. */
  owned_pct: z.number().min(0).max(1).nullable(),
  emoji: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  /** Cards only. `finishes` lists each obtainable finish with the members holding it. */
  card: z
    .object({
      no: z.int().positive(),
      art: z.string(),
      collection: z.string(),
      finishes: z.array(z.object({ finish: z.string(), owned_by: z.int().nonnegative() })),
    })
    .nullable()
    .default(null),
  /** Achievements only: each tier with its threshold and the members holding it. */
  tiers: z
    .array(z.object({ tier: z.int(), threshold: z.int().positive(), owned_by: z.int().nonnegative() }))
    .default([]),
  pack: CatalogPack.nullable().default(null),
});
export type CatalogItem = z.infer<typeof CatalogItem>;

export const CatalogCategory = z.object({
  id: CatalogCategoryId,
  label: z.string(),
  /** Items in the category. */
  total: z.int().nonnegative(),
  released: z.int().nonnegative(),
  /** Items with a countable owner list. */
  counted: z.int().nonnegative(),
  /** Released, countable items nobody owns yet. */
  nobody: z.int().nonnegative(),
  /** Mean `owned_pct` over the released, countable items (0 to 1). */
  average_pct: z.number().min(0).max(1),
});
export type CatalogCategory = z.infer<typeof CatalogCategory>;

export const CatalogSeries = z.object({
  id: z.string(),
  name: z.string(),
  released: z.boolean(),
  collections: z.array(z.object({ id: z.string(), name: z.string(), cards: z.int().nonnegative() })),
});
export type CatalogSeries = z.infer<typeof CatalogSeries>;

/** `GET /api/collection/admin/catalog?category=`. `items` holds the asked category, or all of them. */
export const CollectionCatalog = z.object({
  generated_at: z.iso.datetime(),
  /** Counts are cached for this many seconds. */
  cache_seconds: z.int().positive(),
  active_members: z.int().nonnegative(),
  categories: z.array(CatalogCategory),
  series: z.array(CatalogSeries),
  items: z.array(CatalogItem),
});
export type CollectionCatalog = z.infer<typeof CollectionCatalog>;

export const CatalogQuery = z.object({ category: CatalogCategoryId.optional() });
export type CatalogQuery = z.infer<typeof CatalogQuery>;

/** Rolls a flat item list up into the category cards (also used by tests and the Space page). */
export function summarizeCategories(items: readonly CatalogItem[]): CatalogCategory[] {
  return CATALOG_CATEGORIES.map((id) => {
    const rows = items.filter((item) => item.category === id);
    const counted = rows.filter((item) => item.released && item.owned_pct !== null);
    return {
      id,
      label: CATALOG_CATEGORY_LABEL[id],
      total: rows.length,
      released: rows.filter((item) => item.released).length,
      counted: counted.length,
      nobody: counted.filter((item) => item.owned_by === 0).length,
      average_pct:
        counted.length === 0 ? 0 : counted.reduce((sum, item) => sum + (item.owned_pct ?? 0), 0) / counted.length,
    };
  });
}
