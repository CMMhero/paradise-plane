import { z } from "zod";
import {
  CollectionEnum,
  FINISH_RATES,
  FIXED_FINISH,
  RARITIES,
  RARITY_RATES,
  type CardDef,
  type CollectionId,
  type Finish,
  type Rarity,
} from "./cards.ts";
import { ACTIVE_COLLECTIONS } from "./series.ts";

/*
 * Pack kinds (tiers) and the roll. Pure, so the server opens real packs with it (crypto rng) and
 * the Collection hub's simulation opens pretend ones with the same odds (Math.random), nothing saved.
 *
 * A pack is SIZE x CATEGORY (2.41). The size rides on the kind (the tier ladder is also the size
 * ladder, so `card_pack.kind` needs no migration and every stored id stays valid); the category is
 * a separate nullable column naming one collection ("Flanges pack", "Valves pack"), null = Mixed
 * (every collection). Sizes and counts: XS 3, S 5, M 8, L 12, XL 20 (`PACK_SIZES`).
 *
 * Six kinds, lowest first. The ids are stored on `card_pack.kind`, so they never change; the
 * ladder order is `PACK_KINDS`. Each tier is strictly better than the one below: more (or as many)
 * cards, a higher share of rare, epic and legendary cards, and higher finish odds
 * (`tests/pack-tiers.test.ts` checks it by simulation).
 *
 * - mini (XS, Bronze look): 3 cards, a notch under the standard odds, no guarantee. Gifts and daily
 *   base only; nothing earns it by itself.
 * - standard (S, Bronze): 5 cards. Every ordinary level-up, the season participation pack, the daily free pack. The
 *   original 5-card odds, bit-identical for a seed.
 * - premium (M, Silver): 8 cards, levels 5, 15, 25... (`level-rewards.ts`), season ranks 2 to 10. The last
 *   one at least rare.
 * - deluxe (L, Gold): 12 cards, levels 10, 20, 30..., no commons, the last two at least epic.
 * - elite (XL, Platinum): 20 cards, no commons, the last two at least legendary.
 * - god (God, no letter): never rolled by play. Season champion, Player of the Year, admin gifts.
 *   Ten cards, all epic or better, three legendary or better.
 *
 * Small categories: a category may lack a rarity (or even have few cards). A slot whose rolled
 * rarity is missing takes the nearest lower rarity that still respects the pack's floor, then the
 * nearest higher one; only when nothing else exists does it dip under the floor. A category with no
 * cards in the catalog rolls Mixed instead of failing.
 */

export const PACK_KINDS = ["mini", "standard", "premium", "deluxe", "elite", "god"] as const;
export const PackKind = z.enum(PACK_KINDS);
export type PackKind = z.infer<typeof PackKind>;

/** Pack sizes, smallest first, and the cards in each. A kind's size is `PACK_SPECS[kind].sizeLabel`. */
export const PACK_SIZES = ["XS", "S", "M", "L", "XL"] as const;
export type PackSize = (typeof PACK_SIZES)[number];
export const PACK_SIZE_CARDS: Record<PackSize, number> = { XS: 3, S: 5, M: 8, L: 12, XL: 20 };

/** The kind that carries each size (the God pack has none: it is its own thing). */
export const KIND_OF_SIZE: Record<PackSize, PackKind> = {
  XS: "mini",
  S: "standard",
  M: "premium",
  L: "deluxe",
  XL: "elite",
};

export type FinishRates = { special: number; holo: number; foil: number };

export type PackSpec = {
  label: string;
  /** The pack's material, shown as its tier name (Bronze to God). */
  tier: string;
  /** Cards in the pack. */
  size: number;
  /** The size letter (`PACK_SIZES`), or "God" for the one pack outside the ladder. */
  sizeLabel: PackSize | "God";
  rates: Record<Rarity, number>;
  finish: FinishRates;
  /** The lowest rarity every card may be (`common`: no floor). */
  floor: Rarity;
  /** How many slots (the last ones) roll at least `guaranteed.rarity`. */
  guaranteed: { slots: number; rarity: Rarity } | null;
  /** One line for the pack and the claim dialog: what it promises. */
  hint: string;
};

export const PACK_SPECS: Record<PackKind, PackSpec> = {
  mini: {
    label: "Mini pack",
    tier: "Bronze",
    size: PACK_SIZE_CARDS.XS,
    sizeLabel: "XS",
    rates: {
      common: 61.97,
      uncommon: 26,
      rare: 8.5,
      epic: 3,
      legendary: 0.4,
      mythic: 0.1,
      exotic: 0.025,
      class2500: 0.005,
    },
    finish: { special: 0.5, holo: 6, foil: 9 },
    floor: "common",
    guaranteed: null,
    hint: "3 cards, any rarity",
  },
  standard: {
    label: "Standard pack",
    tier: "Bronze",
    size: PACK_SIZE_CARDS.S,
    sizeLabel: "S",
    rates: RARITY_RATES,
    finish: FINISH_RATES,
    floor: "common",
    guaranteed: null,
    hint: "5 cards, any rarity",
  },
  premium: {
    label: "Premium pack",
    tier: "Silver",
    size: PACK_SIZE_CARDS.M,
    sizeLabel: "M",
    rates: {
      common: 37.76,
      uncommon: 30,
      rare: 18,
      epic: 9,
      legendary: 3.8,
      mythic: 1.2,
      exotic: 0.2,
      class2500: 0.04,
    },
    finish: { special: 1.5, holo: 12, foil: 15 },
    floor: "common",
    guaranteed: { slots: 1, rarity: "rare" },
    hint: "Guaranteed rare+",
  },
  deluxe: {
    label: "Deluxe pack",
    tier: "Gold",
    size: PACK_SIZE_CARDS.L,
    sizeLabel: "L",
    rates: { common: 0, uncommon: 39.4, rare: 32, epic: 17, legendary: 8, mythic: 3, exotic: 0.5, class2500: 0.1 },
    finish: { special: 3, holo: 16, foil: 18 },
    floor: "uncommon",
    guaranteed: { slots: 2, rarity: "epic" },
    hint: "No commons, 2 guaranteed epic+",
  },
  elite: {
    label: "Elite pack",
    tier: "Platinum",
    size: PACK_SIZE_CARDS.XL,
    sizeLabel: "XL",
    rates: { common: 0, uncommon: 13.8, rare: 40, epic: 27, legendary: 13, mythic: 5, exotic: 1, class2500: 0.2 },
    finish: { special: 5, holo: 22, foil: 24 },
    floor: "uncommon",
    guaranteed: { slots: 2, rarity: "legendary" },
    hint: "No commons, 2 guaranteed legendary+",
  },
  god: {
    label: "God Pack",
    tier: "God",
    size: 10,
    sizeLabel: "God",
    rates: { common: 0, uncommon: 0, rare: 0, epic: 52.5, legendary: 33, mythic: 12, exotic: 2, class2500: 0.5 },
    finish: { special: 10, holo: 30, foil: 30 },
    floor: "epic",
    guaranteed: { slots: 3, rarity: "legendary" },
    hint: "All epic+, 3 legendary+",
  },
};

/** 1 (mini and standard share the Bronze look) to 5 (god): the pack's material, for art. */
export const packTier = (kind: PackKind): number => Math.max(1, PACK_KINDS.indexOf(kind));

/** `kind` moved `steps` tiers up the ladder, stopping at the top. */
export function upgradeKind(kind: PackKind, steps: number): PackKind {
  const at = Math.min(PACK_KINDS.length - 1, Math.max(0, PACK_KINDS.indexOf(kind) + Math.trunc(steps)));
  return PACK_KINDS[at]!;
}

/** A pack's category: one collection id, or null for a Mixed pack (all collections). */
export const PackCategory = CollectionEnum.nullable();
export type PackCategory = z.infer<typeof PackCategory>;

/** The categories a pack can be made in today: the released collections, in book order. Mixed is `null`. */
export const PACK_CATEGORIES: readonly { id: CollectionId; name: string }[] = ACTIVE_COLLECTIONS;

/** What a category is called on a pack: "Flanges", or "Mixed" for null. */
export function packCategoryName(category: PackCategory | undefined): string {
  if (!category) return "Mixed";
  return ACTIVE_COLLECTIONS.find((c) => c.id === category)?.name ?? category;
}

/** "Flanges pack" for a category, the kind's own label ("Standard pack") for Mixed. */
export const packName = (kind: PackKind, category?: PackCategory): string =>
  category ? `${packCategoryName(category)} pack` : PACK_SPECS[kind].label;

/** "Flanges pack, L, 12 cards" / "God Pack, 10 cards". */
export function packSummary(kind: PackKind, category?: PackCategory): string {
  const spec = PACK_SPECS[kind];
  const size = spec.sizeLabel === "God" ? "" : `, ${spec.sizeLabel}`;
  return `${packName(kind, category)}${size}, ${spec.size} cards`;
}

/** Before the 2.48 rules every fifth peak level paid a premium pack on top of the level pack. */
export const PREMIUM_EVERY_LEVELS = 5;

/** A random float in [0, 1). */
export type Rng = () => number;

export type Catalog = {
  byRarity: ReadonlyMap<Rarity, readonly CardDef[]>;
  /** The same cards split by collection, for category packs. Absent on a hand-built catalog (category packs then roll Mixed). */
  byCategory?: ReadonlyMap<CollectionId, Catalog>;
};

function rarityMap(cards: readonly CardDef[]): Map<Rarity, CardDef[]> {
  const byRarity = new Map<Rarity, CardDef[]>(RARITIES.map((rarity) => [rarity, []]));
  for (const card of cards) byRarity.get(card.rarity)?.push(card);
  return byRarity;
}

export function makeCatalog(cards: readonly CardDef[]): Catalog {
  const byCollection = new Map<CollectionId, CardDef[]>();
  for (const card of cards) byCollection.set(card.collection, [...(byCollection.get(card.collection) ?? []), card]);
  return {
    byRarity: rarityMap(cards),
    byCategory: new Map([...byCollection].map(([id, list]) => [id, { byRarity: rarityMap(list) }])),
  };
}

/** The catalog a `category` pack draws from: that collection's cards, or everything when it has none (or is Mixed). */
export function packCatalogFor(catalog: Catalog, category: PackCategory | undefined): Catalog {
  if (!category) return catalog;
  const own = catalog.byCategory?.get(category);
  const has = own !== undefined && [...own.byRarity.values()].some((list) => list.length > 0);
  return has ? own : catalog;
}

export type Pull = { cardId: string; rarity: Rarity; finish: Finish };

/** `rates` with every rarity below `floor` zeroed. */
export function ratesFrom(rates: Record<Rarity, number>, floor: Rarity): Record<Rarity, number> {
  const at = RARITIES.indexOf(floor);
  return Object.fromEntries(RARITIES.map((r, i) => [r, i < at ? 0 : rates[r]])) as Record<Rarity, number>;
}

/** Rolls a rarity by weight. The weights need not sum to 100. */
export function rollRarity(rng: Rng, rates: Record<Rarity, number> = RARITY_RATES): Rarity {
  const total = RARITIES.reduce((sum, rarity) => sum + rates[rarity], 0);
  let at = rng() * total;
  for (const rarity of RARITIES) {
    at -= rates[rarity];
    if (at < 0) return rarity;
  }
  // Rounding left `at` at zero: the highest rarity with any weight.
  return [...RARITIES].reverse().find((rarity) => rates[rarity] > 0) ?? RARITIES[0]!;
}

/** Rolls a finish on its own, apart from the rarity. Mythic and above have one finish each (`FIXED_FINISH`). */
export function rollFinish(rng: Rng, rarity: Rarity, rates: FinishRates = FINISH_RATES): Finish {
  const fixed = FIXED_FINISH[rarity];
  if (fixed) return fixed;
  const at = rng() * 100;
  if (at < rates.special) return "special";
  if (at < rates.special + rates.holo) return "holo";
  if (at < rates.special + rates.holo + rates.foil) return "foil";
  return "standard";
}

/** The tiers above mythic. */
const ULTRA: readonly Rarity[] = ["exotic", "class2500"];

/**
 * A card of `rarity`; when the catalog has none of it, the nearest lower rarity that is still at
 * least `floor`, then the nearest higher, and only then one below the floor (a tiny category).
 * Exotic and Class 2500 are never a stand-in for a missing lower rarity: a category with nothing
 * legendary would otherwise turn every guaranteed legendary slot into one of them.
 */
function pickCard(rng: Rng, rarity: Rarity, catalog: Catalog, floor: Rarity): CardDef {
  const at = RARITIES.indexOf(rarity);
  const low = RARITIES.indexOf(floor);
  const lower = RARITIES.slice(0, at + 1).reverse();
  const order = [
    ...lower.filter((r) => RARITIES.indexOf(r) >= low),
    ...RARITIES.slice(at + 1).filter((r) => !ULTRA.includes(r)),
    ...lower.filter((r) => RARITIES.indexOf(r) < low),
    ...RARITIES.slice(at + 1).filter((r) => ULTRA.includes(r)),
  ];
  for (const candidate of order) {
    const pool = catalog.byRarity.get(candidate) ?? [];
    if (pool.length > 0) return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!;
  }
  throw new Error("the card catalog is empty");
}

/**
 * The cards of one pack of `kind`, lowest rarity first (the reveal order). Each card rolls its
 * rarity, card and finish on its own; the guaranteed slots roll from the odds above their floor.
 * `options.category` limits the draw to one collection (null/absent: Mixed). The size is the kind's.
 */
export function rollPackOf(
  kind: PackKind,
  rng: Rng,
  fullCatalog: Catalog,
  options: { category?: PackCategory } = {},
): Pull[] {
  const spec = PACK_SPECS[kind];
  const catalog = packCatalogFor(fullCatalog, options.category);
  const base = ratesFrom(spec.rates, spec.floor);
  const pulls: Pull[] = [];
  for (let slot = 0; slot < spec.size; slot += 1) {
    const guaranteed = spec.guaranteed !== null && slot >= spec.size - spec.guaranteed.slots;
    const rates = guaranteed ? ratesFrom(spec.rates, spec.guaranteed!.rarity) : base;
    const card = pickCard(rng, rollRarity(rng, rates), catalog, guaranteed ? spec.guaranteed!.rarity : spec.floor);
    pulls.push({ cardId: card.id, rarity: card.rarity, finish: rollFinish(rng, card.rarity, spec.finish) });
  }
  return pulls
    .map((pull, index) => ({ pull, index }))
    .sort((a, b) => RARITIES.indexOf(a.pull.rarity) - RARITIES.indexOf(b.pull.rarity) || a.index - b.index)
    .map(({ pull }) => pull);
}

// The daily free pack (`apps/server/src/modules/cards/daily.ts`)

/*
 * One free pack per office day (Asia/Jakarta, UTC+7 all year, no DST). No claim, no pack: days
 * missed are not paid later. A streak is the run of consecutive days claimed. With the streak bonus
 * on, every 7th day of a streak (7, 14, 21...) is one tier up and every 30th day (30, 60...) two
 * tiers up, from the admin's base tier, capped at the top tier.
 */

/** Jakarta is UTC+7 all year. */
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` of an instant in Asia/Jakarta. */
export const jakartaDay = (at: Date): string => new Date(at.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10);

/** The day before `day` (`YYYY-MM-DD`). */
export const dayBefore = (day: string): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/**
 * Whether a daily-pack streak that last claimed on `last` is still running when claiming on `day`: yes when every
 * day between them is a rest day (a Saturday, a Sunday, or one of `holidays`). Weekends and holidays freeze the
 * streak, so Friday then Monday is day two, not a reset. Claiming on a rest day is still allowed and counts.
 */
export function dailyStreakContinues(last: string, day: string, holidays: ReadonlySet<string> = new Set()): boolean {
  if (last >= day) return false;
  for (let between = dayAfter(last); between < day; between = dayAfter(between)) {
    const weekday = new Date(`${between}T00:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !holidays.has(between)) return false;
  }
  return true;
}

const dayAfter = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

/** The instant the next Jakarta day starts (00:00 UTC+7, which is 17:00 UTC the day before). */
export function nextJakartaMidnight(at: Date): Date {
  const start = Date.parse(`${jakartaDay(at)}T00:00:00Z`) - JAKARTA_OFFSET_MS;
  return new Date(start + DAY_MS);
}

/** Streak milestones, biggest first: every `every`th day of a streak is `steps` tiers up. */
export const DAILY_STREAK_BONUS = [
  { every: 30, steps: 2 },
  { every: 7, steps: 1 },
] as const;

/** Tiers a claim on day `streak` of a streak moves up (0 on an ordinary day). */
export function dailyBonusSteps(streak: number): number {
  if (streak < 1) return 0;
  return DAILY_STREAK_BONUS.find((bonus) => streak % bonus.every === 0)?.steps ?? 0;
}

/** The tier of a daily pack claimed on day `streak` of a streak. */
export const dailyTier = (base: PackKind, streak: number, bonus: boolean): PackKind =>
  bonus ? upgradeKind(base, dailyBonusSteps(streak)) : base;

/** The next bonus day after day `streak`: how many claims away, and how many tiers up. */
export function nextDailyBonus(streak: number): { in_days: number; steps: number } {
  for (let day = Math.max(0, streak) + 1; ; day += 1) {
    const steps = dailyBonusSteps(day);
    if (steps > 0) return { in_days: day - streak, steps };
  }
}

export const DailyPackSettings = z.object({
  enabled: z.boolean(),
  base_tier: PackKind,
  /** The collection the daily pack draws from; null (default) is Mixed. */
  base_category: PackCategory,
  streak_bonus: z.boolean(),
  /** One bell notification a day when the pack is claimable. Off by default. */
  notify: z.boolean(),
});
export type DailyPackSettings = z.infer<typeof DailyPackSettings>;

export const DEFAULT_DAILY_PACK_SETTINGS: DailyPackSettings = {
  enabled: true,
  base_tier: "standard",
  base_category: null,
  streak_bonus: true,
  notify: false,
};

/** `GET`/`PUT /api/collection/admin/daily-pack` (Plaza admin). PUT takes any subset. */
export const PutDailyPackSettings = DailyPackSettings.partial();
export type PutDailyPackSettings = z.infer<typeof PutDailyPackSettings>;

/** `GET /api/cards/daily`. */
export const DailyPackStatus = z.object({
  enabled: z.boolean(),
  /** True when a claim now would pay a pack. */
  claimable: z.boolean(),
  /** Today in Jakarta, `YYYY-MM-DD`. */
  day: z.string(),
  /** When the next day starts (and the next pack can be claimed). */
  next_reset_at: z.iso.datetime(),
  /** Days in a row claimed, today included once claimed; the run that is still alive otherwise. */
  streak: z.int().nonnegative(),
  /** The tier claimed today, or the tier a claim now would pay. */
  tier_today: PackKind,
  /** The category of the daily pack (null: Mixed). */
  category: PackCategory.default(null),
  /** Today's pack once claimed. */
  claimed: z.object({ pack_id: z.uuid(), tier: PackKind, opened: z.boolean() }).nullable(),
  /** The next streak bonus, null while the bonus is off. */
  next_bonus: z.object({ in_days: z.int().positive(), tier: PackKind }).nullable(),
});
export type DailyPackStatus = z.infer<typeof DailyPackStatus>;

/** `POST /api/cards/daily/claim`: 201 with a new pack, 200 with today's pack when already claimed. */
export const DailyPackClaim = z.object({
  pack_id: z.uuid(),
  tier: PackKind,
  category: PackCategory.default(null),
  day: z.string(),
  streak: z.int().positive(),
  /** False when today's pack was claimed before this call (a double click, another tab, a retry). */
  created: z.boolean(),
});
export type DailyPackClaim = z.infer<typeof DailyPackClaim>;
