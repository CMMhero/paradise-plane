import { z } from "zod";
import { FINISH_RATES, RARITIES, RARITY_RATES, type CardDef, type Finish, type Rarity } from "./cards.ts";

/*
 * Pack kinds (tiers) and the roll. Pure, so the server opens real packs with it (crypto rng) and
 * the Collection hub's simulation opens pretend ones with the same odds (Math.random), nothing saved.
 *
 * Five tiers, lowest first. The ids are stored on `card_pack.kind`, so they never change; the
 * ladder order is `PACK_KINDS`. Each tier is strictly better than the one below: more (or as many)
 * cards, a higher share of rare, epic and legendary cards, and higher finish odds
 * (`tests/pack-tiers.test.ts` checks it by simulation).
 *
 * - standard (Bronze): every level-up, the season participation pack, the daily free pack. The
 *   original 5-card odds, bit-identical for a seed.
 * - premium (Silver): every fifth level (5, 10, 15...), season ranks 2 to 10. Six cards, the last
 *   one at least rare.
 * - deluxe (Gold): six cards, no commons, the last one at least epic.
 * - elite (Platinum): seven cards, no commons, the last one at least legendary.
 * - god (God): never rolled by play. Season champion, Player of the Year, admin gifts. Eight cards,
 *   all epic or better, two legendary or better.
 */

export const PACK_KINDS = ["standard", "premium", "deluxe", "elite", "god"] as const;
export const PackKind = z.enum(PACK_KINDS);
export type PackKind = z.infer<typeof PackKind>;

export type FinishRates = { special: number; holo: number; foil: number };

export type PackSpec = {
  label: string;
  /** The pack's material, shown as its tier name (Bronze to God). */
  tier: string;
  size: number;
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
  standard: {
    label: "Standard pack",
    tier: "Bronze",
    size: 5,
    rates: RARITY_RATES,
    finish: FINISH_RATES,
    floor: "common",
    guaranteed: null,
    hint: "5 cards, any rarity",
  },
  premium: {
    label: "Premium pack",
    tier: "Silver",
    size: 6,
    rates: { common: 38, uncommon: 30, rare: 18, epic: 9, legendary: 3.8, mythic: 1.2 },
    finish: { special: 1.5, holo: 12, foil: 15 },
    floor: "common",
    guaranteed: { slots: 1, rarity: "rare" },
    hint: "Guaranteed rare+",
  },
  deluxe: {
    label: "Deluxe pack",
    tier: "Gold",
    size: 6,
    rates: { common: 0, uncommon: 40, rare: 32, epic: 17, legendary: 8, mythic: 3 },
    finish: { special: 3, holo: 16, foil: 18 },
    floor: "uncommon",
    guaranteed: { slots: 1, rarity: "epic" },
    hint: "No commons, guaranteed epic+",
  },
  elite: {
    label: "Elite pack",
    tier: "Platinum",
    size: 7,
    rates: { common: 0, uncommon: 15, rare: 40, epic: 27, legendary: 13, mythic: 5 },
    finish: { special: 5, holo: 22, foil: 24 },
    floor: "uncommon",
    guaranteed: { slots: 1, rarity: "legendary" },
    hint: "Guaranteed legendary+",
  },
  god: {
    label: "God Pack",
    tier: "God",
    size: 8,
    rates: { common: 0, uncommon: 0, rare: 0, epic: 55, legendary: 33, mythic: 12 },
    finish: { special: 10, holo: 30, foil: 30 },
    floor: "epic",
    guaranteed: { slots: 2, rarity: "legendary" },
    hint: "All epic+, 2 legendary+",
  },
};

/** 1 (standard) to 5 (god). */
export const packTier = (kind: PackKind): number => PACK_KINDS.indexOf(kind) + 1;

/** `kind` moved `steps` tiers up the ladder, stopping at the top. */
export function upgradeKind(kind: PackKind, steps: number): PackKind {
  const at = Math.min(PACK_KINDS.length - 1, Math.max(0, PACK_KINDS.indexOf(kind) + Math.trunc(steps)));
  return PACK_KINDS[at]!;
}

/** Every fifth level pays a premium pack on top of the level pack. */
export const PREMIUM_EVERY_LEVELS = 5;

/** A random float in [0, 1). */
export type Rng = () => number;

export type Catalog = { byRarity: ReadonlyMap<Rarity, readonly CardDef[]> };

export function makeCatalog(cards: readonly CardDef[]): Catalog {
  const byRarity = new Map<Rarity, CardDef[]>(RARITIES.map((rarity) => [rarity, []]));
  for (const card of cards) byRarity.get(card.rarity)?.push(card);
  return { byRarity };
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

/** Rolls a finish on its own, apart from the rarity. A mythic is always rainbow, and nothing else is. */
export function rollFinish(rng: Rng, rarity: Rarity, rates: FinishRates = FINISH_RATES): Finish {
  if (rarity === "mythic") return "rainbow";
  const at = rng() * 100;
  if (at < rates.special) return "special";
  if (at < rates.special + rates.holo) return "holo";
  if (at < rates.special + rates.holo + rates.foil) return "foil";
  return "standard";
}

/** A card of `rarity`; when the catalog has none of it, the nearest lower rarity, then the nearest higher. */
function pickCard(rng: Rng, rarity: Rarity, catalog: Catalog): CardDef {
  const at = RARITIES.indexOf(rarity);
  const order = [...RARITIES.slice(0, at + 1).reverse(), ...RARITIES.slice(at + 1)];
  for (const candidate of order) {
    const pool = catalog.byRarity.get(candidate) ?? [];
    if (pool.length > 0) return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!;
  }
  throw new Error("the card catalog is empty");
}

/**
 * The cards of one pack of `kind`, lowest rarity first (the reveal order). Each card rolls its
 * rarity, card and finish on its own; the guaranteed slots roll from the odds above their floor.
 */
export function rollPackOf(kind: PackKind, rng: Rng, catalog: Catalog): Pull[] {
  const spec = PACK_SPECS[kind];
  const base = ratesFrom(spec.rates, spec.floor);
  const pulls: Pull[] = [];
  for (let slot = 0; slot < spec.size; slot += 1) {
    const guaranteed = spec.guaranteed !== null && slot >= spec.size - spec.guaranteed.slots;
    const rates = guaranteed ? ratesFrom(spec.rates, spec.guaranteed!.rarity) : base;
    const card = pickCard(rng, rollRarity(rng, rates), catalog);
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
  streak_bonus: z.boolean(),
  /** One bell notification a day when the pack is claimable. Off by default. */
  notify: z.boolean(),
});
export type DailyPackSettings = z.infer<typeof DailyPackSettings>;

export const DEFAULT_DAILY_PACK_SETTINGS: DailyPackSettings = {
  enabled: true,
  base_tier: "standard",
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
  day: z.string(),
  streak: z.int().positive(),
  /** False when today's pack was claimed before this call (a double click, another tab, a retry). */
  created: z.boolean(),
});
export type DailyPackClaim = z.infer<typeof DailyPackClaim>;
