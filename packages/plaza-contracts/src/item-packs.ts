import { z } from "zod";
import { PackBonus, VisitState } from "./coin-income.ts";
import {
  ITEM_PACK_KINDS,
  ITEM_PACK_NAMES,
  PACK_ITEMS,
  PACK_RARITIES,
  type ItemPackKind,
  type PackItemDef,
  type PackRarity,
} from "./item-pack-pool.ts";

/*
 * Item packs (2.44): the Wardrobe, Gadget and Style packs, next to the card packs. Pure, so the
 * server opens real packs with it (crypto rng) and the shop shows the same odds.
 *
 * - A pack holds `size` items, each rolled on its own: a rarity by `PACK_RATES`, then one item of
 *   that rarity from the pack's pool, every item of a rarity equally likely. A rarity the pool lacks
 *   falls to the nearest lower one, then the nearest higher.
 * - Duplicates happen and pay nothing back: the pity guarantee is the only cushion.
 * - Pity: if your last `PITY_PACKS - 1` opened packs of a kind held nothing rare or better, the
 *   next one's last slot is rare or better (rolled from the rare+ odds).
 * - Packs come from rewards (level-ups, achievements, the daily pack's streak days, season ends)
 *   and from the shop for coins. Coins come from work XP, daily games and work-day streaks, and since 2.47
 *   from daily visits, lobby time and packs (`coin-income.ts`); spending them never touches XP or level. The shop also sells single items (`shop.ts`, 2.46).
 *
 * Fitted to about 33 active people: a typical person earns 100 to 300 work XP a month, a heavy one up
 * to about 2,000. With one coin per 10 work XP and a 15-coin pack, a typical person buys one or two
 * packs a month and the rewards add one to three more; a heavy one opens about 15 to 18 a month,
 * which still leaves the legendaries of every set unlikely to be complete inside a few months
 * (`tests/item-packs.test.ts` simulates it).
 */

export const ItemPackKindSchema = z.enum(ITEM_PACK_KINDS);
export const PackRaritySchema = z.enum(PACK_RARITIES);

/** Chance per slot, in percent, by rarity. The same for every pack kind. */
export const PACK_RATES: Record<PackRarity, number> = {
  common: 52,
  uncommon: 28,
  rare: 13,
  epic: 5.5,
  legendary: 1.5,
};

/** A rare-or-better item is guaranteed within this many opened packs of one kind. */
export const PITY_PACKS = 10;

export type ItemPackSpec = {
  kind: ItemPackKind;
  name: string;
  /** Items in one pack. */
  size: number;
  /** Shop price in coins. */
  price: number;
  /** What it holds, one line. */
  blurb: string;
};

export const ITEM_PACK_SPECS: Record<ItemPackKind, ItemPackSpec> = {
  wardrobe: {
    kind: "wardrobe",
    name: ITEM_PACK_NAMES.wardrobe,
    size: 3,
    price: 15,
    blurb: "Hair, clothes, hats, glasses, face masks, faces and extras",
  },
  gadget: {
    kind: "gadget",
    name: ITEM_PACK_NAMES.gadget,
    size: 2,
    price: 15,
    blurb: "Inventory items and pets",
  },
  style: {
    kind: "style",
    name: ITEM_PACK_NAMES.style,
    size: 3,
    price: 15,
    blurb: "Borders, name styles, backgrounds, titles, auras, chat bubbles and arrivals",
  },
};

/** The items a kind can hold, in book order. */
export const packPool = (kind: ItemPackKind): readonly PackItemDef[] => PACK_ITEMS.filter((item) => item.pack === kind);

const rank = (rarity: PackRarity) => PACK_RARITIES.indexOf(rarity);

/** Rarities from `floor` up only. */
const ratesFrom = (floor: PackRarity): Record<PackRarity, number> =>
  Object.fromEntries(PACK_RARITIES.map((r) => [r, rank(r) < rank(floor) ? 0 : PACK_RATES[r]])) as Record<
    PackRarity,
    number
  >;

/** A random float in [0, 1). */
export type PackRng = () => number;

function rollRarity(rng: PackRng, rates: Record<PackRarity, number>): PackRarity {
  const total = PACK_RARITIES.reduce((sum, r) => sum + rates[r], 0);
  let at = rng() * total;
  for (const r of PACK_RARITIES) {
    at -= rates[r];
    if (at < 0) return r;
  }
  return [...PACK_RARITIES].reverse().find((r) => rates[r] > 0)!;
}

/** The pool's items of `rarity`, or the nearest lower rarity that has any, then the nearest higher. */
function poolOf(pool: readonly PackItemDef[], rarity: PackRarity): readonly PackItemDef[] {
  const at = rank(rarity);
  const order = [...PACK_RARITIES.slice(0, at + 1).reverse(), ...PACK_RARITIES.slice(at + 1)];
  for (const r of order) {
    const list = pool.filter((item) => item.rarity === r);
    if (list.length > 0) return list;
  }
  throw new Error("empty pack pool");
}

export type ItemPull = { key: string; rarity: PackRarity; pity: boolean };

/**
 * One pack's items, lowest rarity first (the reveal order). `pityDue` makes the last slot roll from
 * the rare+ odds; the result marks that slot `pity` only when it changed the outcome's floor.
 */
export function rollItemPack(kind: ItemPackKind, rng: PackRng, pityDue = false): ItemPull[] {
  const pool = packPool(kind);
  const { size } = ITEM_PACK_SPECS[kind];
  const pulls: ItemPull[] = [];
  for (let slot = 0; slot < size; slot += 1) {
    const pity = pityDue && slot === size - 1;
    const rarity = rollRarity(rng, pity ? ratesFrom("rare") : PACK_RATES);
    const list = poolOf(pool, rarity);
    const item = list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
    pulls.push({ key: item.key, rarity: item.rarity, pity });
  }
  // A pity slot only counts as pity when nothing else in the pack was rare+ already.
  const natural = pulls.some((p) => !p.pity && rank(p.rarity) >= rank("rare"));
  return pulls.map((p) => ({ ...p, pity: p.pity && !natural })).sort((a, b) => rank(a.rarity) - rank(b.rarity));
}

/** Whether a pack holds anything rare or better (what resets the pity count). */
export const hasRarePlus = (pulls: readonly { rarity: PackRarity }[]): boolean =>
  pulls.some((p) => rank(p.rarity) >= rank("rare"));

/**
 * Whether the next pack is a pity pack: `drySince` is how many packs of the kind opened in a row,
 * newest first, held nothing rare+.
 */
export const pityDue = (drySince: number): boolean => drySince >= PITY_PACKS - 1;

/** The odds the shop shows: per rarity, the chance per slot and per item of that rarity. */
export function packOdds(kind: ItemPackKind): {
  rarity: PackRarity;
  slot_pct: number;
  items: number;
  item_pct: number;
}[] {
  const pool = packPool(kind);
  return PACK_RARITIES.map((rarity) => {
    const items = pool.filter((item) => item.rarity === rarity).length;
    const slot = PACK_RATES[rarity];
    return { rarity, slot_pct: slot, items, item_pct: items === 0 ? 0 : slot / items };
  });
}

/** Chance (0..1) that one pack of `kind` holds at least one copy of an item of `rarity`. */
export function chanceInPack(kind: ItemPackKind, rarity: PackRarity): number {
  const odds = packOdds(kind).find((o) => o.rarity === rarity)!;
  const per = odds.item_pct / 100;
  return 1 - (1 - per) ** ITEM_PACK_SPECS[kind].size;
}

// Coins

/**
 * XP per coin, from `COIN_START_DAY` on (by the ledger's office day): work XP and, since 2.46, daily game
 * XP at the same rate. The balance is the floor of their running total divided by this, never a floor
 * per row, so small rows add up.
 */
export const WORK_XP_PER_COIN = 10;
/** The rates of the 2.48 rules, for all XP that earns coins: work pays a coin sooner, daily games later. */
export const COIN_WORK_XP = 6;
export const COIN_GAME_XP = 40;
export const coinRates = (balanced: boolean): { work: number; games: number } =>
  balanced ? { work: COIN_WORK_XP, games: COIN_GAME_XP } : { work: WORK_XP_PER_COIN, games: WORK_XP_PER_COIN };
/** The first office day whose work XP earns coins. Earlier work XP of that year makes the starting balance. */
export const COIN_START_DAY = "2026-12-24";
/** The starting balance: this share of the year's work XP before `COIN_START_DAY`, capped. */
export const STARTING_COINS_SHARE = 0.02;
export const STARTING_COINS_CAP = 60;

/** The one-time starting balance from the work XP earned in the start year before the start day. */
export const startingCoins = (workXpBeforeStart: number): number =>
  Math.min(STARTING_COINS_CAP, Math.floor(Math.max(0, workXpBeforeStart) * STARTING_COINS_SHARE));

/** Every this many counted office days in a row in one streak... */
export const STREAK_COIN_EVERY = 5;
/** ...pays this many coins, once, never taken back (2.46). */
export const STREAK_COINS = 2;

export type CoinParts = {
  /** Work XP from the start day on. */
  workXp: number;
  /** Daily game XP from the start day on. */
  gameXp?: number;
  /** The 2.48 rates (`COIN_WORK_XP`, `COIN_GAME_XP`); false until they are switched on. */
  balanced?: boolean;
  /** Work XP of the start year before the start day. */
  workXpBeforeStart: number;
  /** Coins paid for streaks (`coin_grant`). */
  streak?: number;
  /** Coins paid for daily visits and for time in the lobby (`coin_grant`), and found in packs (`pack_bonus`). 2.47. */
  login?: number;
  lobby?: number;
  packs?: number;
  /** Coins paid for steady work: first item of a week, weeks in a row, month goals, high levels (`effort.ts`). */
  effort?: number;
  /** Coins that keep a balance where it was when the rules changed (`balance:` and `undo:` grants). */
  kept?: number;
  /** Coins spent in the shop, on packs and items. */
  spent: number;
};

export type CoinSources = {
  work: number;
  games: number;
  streak: number;
  login: number;
  lobby: number;
  packs: number;
  effort: number;
};

/**
 * Coins in hand. Derived, never stored: it can go below zero only if XP was taken back after a spend.
 * `sources` splits `earned`; the coin work and game XP make together is counted as a game coin. XP found in
 * packs is left out on purpose: packs bought with coins must not mint coins through XP.
 */
export function coinBalance(parts: CoinParts): {
  earned: number;
  starting: number;
  spent: number;
  balance: number;
  sources: CoinSources;
} {
  // In 120ths of a coin, which every rate divides: work and games add up before the floor, whatever each pays.
  const rates = coinRates(parts.balanced ?? false);
  const workUnits = Math.max(0, parts.workXp) * (120 / rates.work);
  const gameUnits = Math.max(0, parts.gameXp ?? 0) * (120 / rates.games);
  const work = Math.floor(workUnits / 120);
  const games = Math.floor((workUnits + gameUnits) / 120) - work;
  const streak = Math.max(0, parts.streak ?? 0);
  const login = Math.max(0, parts.login ?? 0);
  const lobby = Math.max(0, parts.lobby ?? 0);
  const packs = Math.max(0, parts.packs ?? 0);
  const effort = Math.max(0, parts.effort ?? 0);
  const earned = work + games + streak + login + lobby + packs + effort;
  const starting = startingCoins(parts.workXpBeforeStart) + Math.max(0, parts.kept ?? 0);
  return {
    earned,
    starting,
    spent: parts.spent,
    balance: earned + starting - parts.spent,
    sources: { work, games, streak, login, lobby, packs, effort },
  };
}

// Reward packs

/**
 * The item pack a reward pays: random per person and reward, and always the same for both, so a retry cannot change it. (Before 2.48
 * the person was no part of it, and everybody got the same kind for the same badge.)
 */
export const rewardKindOf = (sub: string, key: string): ItemPackKind => rewardKind(`${sub}|${key}`);

/** `n` different kinds for one reward, in a random order per person. */
export const rewardKindsOf = (sub: string, key: string, n: number): ItemPackKind[] => {
  const first = ITEM_PACK_KINDS.indexOf(rewardKindOf(sub, key));
  const step = rewardKindOf(sub, `${key}|2`) === ITEM_PACK_KINDS[0] ? 1 : 2;
  return [0, 1, 2].map((i) => ITEM_PACK_KINDS[(first + i * step) % 3]!).slice(0, n);
};

export function rewardKind(seed: string): ItemPackKind {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
  // Mixed once more: the plain sum of a long seed leans on its last character.
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return ITEM_PACK_KINDS[((h ^ (h >>> 12)) >>> 0) % ITEM_PACK_KINDS.length]!;
}

/** The daily pack pays an item pack on every `dailyItemEvery`th day of a streak: a claim is a click, so a month of them. */
export const DAILY_ITEM_EVERY = 30;
export const dailyItemEvery = (balanced: boolean): number => (balanced ? DAILY_ITEM_EVERY : 7);

/**
 * The achievements that pay item packs since the 2.48 rules, by what they take: weeks of finished work, a whole SAP Lab, or months of
 * daily games. Every other one (a click, luck, time in the lobby, a look) pays its level XP and no pack. For the ones with
 * `items`, at least as many of the person's own items as the tier asks for must have paid `WEEK_ITEM_MIN_XP` each, so duplicates,
 * own rework and crumbs of a split job bring none.
 */
export const ACHIEVEMENT_PACKS: Readonly<Record<string, { silver: number; gold: number; items?: true }>> = {
  beres: { silver: 1, gold: 2, items: true },
  "tepat-waktu": { silver: 1, gold: 2, items: true },
  "angkat-berat": { silver: 1, gold: 2, items: true },
  "tepat-beruntun": { silver: 0, gold: 1, items: true },
  "lintas-departemen": { silver: 0, gold: 1, items: true },
  "sap-ahli": { silver: 0, gold: 1 },
  "juara-harian": { silver: 0, gold: 1 },
};

/** Why a pack was paid, stored on `item_pack.source`. */
export const ITEM_PACK_SOURCES = ["shop", "level", "achievement", "daily", "season", "admin"] as const;
export const ItemPackSource = z.enum(ITEM_PACK_SOURCES);
export type ItemPackSource = z.infer<typeof ItemPackSource>;

// REST

export const ItemPackView = z.object({
  id: z.uuid(),
  kind: ItemPackKindSchema,
  source: ItemPackSource,
  note: z.string().nullable(),
  granted_at: z.iso.datetime(),
});
export type ItemPackView = z.infer<typeof ItemPackView>;

export const OpenedItem = z.object({
  slot: z.int().nonnegative(),
  key: z.string(),
  rarity: PackRaritySchema,
  /** First copy: now owned. */
  is_new: z.boolean(),
  /** The pity guarantee made this slot rare+. */
  pity: z.boolean(),
});
export type OpenedItem = z.infer<typeof OpenedItem>;

/** `POST /api/packs/items/:id/open`. Opening an opened pack returns the same items. */
export const OpenedItemPack = z.object({
  pack_id: z.uuid(),
  kind: ItemPackKindSchema,
  items: z.array(OpenedItem),
  /** Coins in hand after opening. */
  coins: z.int(),
  /** Coins and XP the pack held besides its items (2.47). */
  bonus: PackBonus.default({ xp: 0, coins: 0 }),
});
export type OpenedItemPack = z.infer<typeof OpenedItemPack>;

export const CoinView = z.object({
  balance: z.int(),
  earned: z.int().nonnegative(),
  starting: z.int().nonnegative(),
  spent: z.int().nonnegative(),
  /** Where `earned` came from (2.46). */
  sources: z
    .object({
      work: z.int().nonnegative(),
      games: z.int().nonnegative(),
      streak: z.int().nonnegative(),
      /** Added in 2.47; absent from an older server. */
      login: z.int().nonnegative().optional(),
      lobby: z.int().nonnegative().optional(),
      packs: z.int().nonnegative().optional(),
      /** Added in 2.48. */
      effort: z.int().nonnegative().optional(),
    })
    .default({ work: 0, games: 0, streak: 0 }),
  /** XP per coin (2.48). Absent from an older server: `WORK_XP_PER_COIN` for both. */
  rates: z.object({ work: z.int().positive(), games: z.int().positive() }).optional(),
});
export type CoinView = z.infer<typeof CoinView>;

/** `GET /api/packs/me`: coins, unopened item packs, what is owned, and the pity count per kind. */
export const ItemPacksMe = z.object({
  coins: CoinView,
  packs: z.array(ItemPackView),
  owned: z.array(z.object({ key: z.string(), first_at: z.iso.datetime() })),
  /** Packs of each kind opened in a row without a rare+ item (pity at `PITY_PACKS - 1`). */
  dry: z.record(ItemPackKindSchema, z.int().nonnegative()),
  /** The visit card and today's lobby time (2.47). */
  visit: VisitState.optional(),
});
export type ItemPacksMe = z.infer<typeof ItemPacksMe>;

/**
 * `POST /api/packs/shop`: buy one pack. `request_id` makes a retry or a double click buy once (the
 * second call returns the first pack with `created: false`). 409 `{error: "coins"}` when short.
 */
export const BuyItemPack = z.object({ kind: ItemPackKindSchema, request_id: z.uuid() });
export type BuyItemPack = z.infer<typeof BuyItemPack>;

export const BoughtItemPack = z.object({ pack: ItemPackView, coins: z.int(), created: z.boolean() });
export type BoughtItemPack = z.infer<typeof BoughtItemPack>;
