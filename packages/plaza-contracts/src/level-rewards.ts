import { PACK_CATEGORIES, PACK_SPECS, type PackCategory, type PackKind } from "./card-packs.ts";
import { RARITIES, type CollectionId } from "./cards.ts";
import { ITEM_PACK_KINDS, type ItemPackKind } from "./item-pack-pool.ts";
import { ACTIVE_CARDS } from "./series.ts";
import { MAX_LEVEL } from "./xp.ts";

/*
 * What reaching a level pays (2.48). One rule for the server, the XP page and the docs:
 * - any level: a standard card pack;
 * - 5, 15, 25...: a premium card pack and an item pack;
 * - 10, 20, 30...: a deluxe card pack and two different item packs.
 * Only the multiples themselves are better: 11 is an ordinary level again. The card pack's category is random for each person,
 * year and level and never the one of the level before, and so are the item packs' kinds. They come
 * from a hash, so a retry, a second process or the next page load always gets the same answer.
 */

export type LevelReward = {
  level: number;
  card: { kind: PackKind; category: PackCategory };
  items: ItemPackKind[];
};

export type LevelStep5 = "level" | "five" | "ten";
export const levelStep = (level: number): LevelStep5 => (level % 10 === 0 ? "ten" : level % 5 === 0 ? "five" : "level");

const CARD_KIND = { level: "standard", five: "premium", ten: "deluxe" } as const satisfies Record<LevelStep5, PackKind>;
const ITEM_COUNT = { level: 0, five: 1, ten: 2 } as const satisfies Record<LevelStep5, number>;

/** FNV-1a with a final mix, 0 to 2^32 - 1. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The categories with enough cards for a whole pack of `kind`, its guaranteed slots included. */
export function rewardCategories(kind: PackKind): CollectionId[] {
  const spec = PACK_SPECS[kind];
  const from = (id: CollectionId, rarity: (typeof RARITIES)[number]) =>
    ACTIVE_CARDS.filter((c) => c.collection === id && RARITIES.indexOf(c.rarity) >= RARITIES.indexOf(rarity)).length;
  return PACK_CATEGORIES.map((c) => c.id).filter(
    (id) =>
      from(id, spec.floor) >= spec.size &&
      (spec.guaranteed === null || from(id, spec.guaranteed.rarity) >= spec.guaranteed.slots),
  );
}

const pools = new Map<PackKind, readonly PackCategory[]>();
const poolOf = (kind: PackKind): readonly PackCategory[] => {
  let pool = pools.get(kind);
  // Mixed is one of the draws.
  if (!pool) pools.set(kind, (pool = [null, ...rewardCategories(kind)]));
  return pool;
};

/** What `level` pays. `seed` names the person and the year (`levelRewardSeed`). */
export function levelRewards(level: number, seed: string): LevelReward {
  let category: PackCategory | undefined;
  const top = Math.min(MAX_LEVEL, Math.max(2, Math.floor(level)));
  // From the first level up, because each draw leaves out the category of the one before it.
  for (let at = 2; at <= top; at++) {
    const step = levelStep(at);
    const cards = poolOf(CARD_KIND[step]).filter((c) => c !== category);
    category = cards[hash(`${seed}:${at}:card`) % cards.length]!;
  }
  const items = ITEM_PACK_KINDS.map((kind) => ({ kind, at: hash(`${seed}:${top}:item:${kind}`) }))
    .sort((a, b) => a.at - b.at)
    .slice(0, ITEM_COUNT[levelStep(top)])
    .map(({ kind }) => kind);
  return { level: top, card: { kind: CARD_KIND[levelStep(top)], category: category! }, items };
}

/** The item packs of `level` when its first one, paid under the older rule, was a `had`: the extras are of other kinds. */
export function levelItemKinds(level: number, seed: string, had?: ItemPackKind): ItemPackKind[] {
  const { items } = levelRewards(level, seed);
  return had === undefined || items[0] === had
    ? items
    : [had, ...[...items, ...ITEM_PACK_KINDS.filter((k) => !items.includes(k))].filter((k) => k !== had)].slice(
        0,
        items.length,
      );
}

export const levelRewardSeed = (sub: string, year: number): string => `${sub}:${year}`;

/** What comes next from `level`: the next level, and the next multiple of 5 after it (none when that is the next one). */
export function nextLevelRewards(level: number, seed: string): LevelReward[] {
  const next = level + 1;
  const step = Math.ceil(next / 5) * 5;
  return [...new Set([next, step])].filter((l) => l <= MAX_LEVEL).map((l) => levelRewards(l, seed));
}
