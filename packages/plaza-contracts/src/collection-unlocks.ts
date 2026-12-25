import { COLLECTIONS, type CollectionId } from "./cards.ts";
import { SERIES_2_COLLECTIONS } from "./cards-series2.ts";
import { SERIES_4_COLLECTIONS } from "./cards-series4.ts";
import { SERIES_5_COLLECTIONS } from "./cards-series5.ts";
import { SERIES_6_COLLECTIONS } from "./cards-series6.ts";
import { SERIES_7_COLLECTIONS } from "./cards-series7.ts";
import { ITEM_PACK_NAMES, packOf, type ItemPackKind } from "./item-pack-pool.ts";
import { SEASON_IDS, type SeasonId } from "./seasons.ts";

/**
 * The one unlock-rule registry. Every reward Plaza hands out for progress (lobby look parts,
 * avatar borders, name styles, profile card styles, profile backgrounds, book covers) names its
 * requirement as a list of these rules, and an item opens when ANY rule passes. The server builds
 * the context from the database (`modules/collection/context.ts`), the browser re-evaluates the
 * same rules in the Collection hub's simulation mode, so the two can never disagree.
 *
 * Levels are the person's PEAK level: the highest Plaza level reached in any calendar year. Level
 * XP resets each 1 January, unlocks never do.
 */

export type UnlockRule =
  /** Everyone, from day one. */
  | { kind: "always" }
  /** From this peak level. */
  | { kind: "level"; level: number }
  /** Whoever holds this achievement code, any tier. */
  | { kind: "achievement"; code: string }
  /** At least this many different cards in the book (any finish). */
  | { kind: "cards_owned"; count: number }
  /** A season trophy (top three of a quarter) at this place or better: 1 gold, 2 silver, 3 bronze. */
  | { kind: "trophy"; place: 1 | 2 | 3 }
  /** Finished a season at this rank or better (paid by the season-end rewards). */
  | { kind: "season_rank"; rank: number }
  /** Open to everyone while this lobby season is on (the seasonal lobby parts). */
  | { kind: "season"; season: SeasonId }
  /** Owned once drawn from an item pack (2.44, `item-packs.ts`): `item` is the pack item key. */
  | { kind: "pack"; pack: ItemPackKind; item: string }
  /** Bought in the shop for coins (2.46, `shop.ts`). Added by `waysOf`, never written in a table. */
  | { kind: "shop"; item: string; price: number }
  /** A best work-day streak of at least this many office days, ever (2.46). */
  | { kind: "streak"; days: number }
  /** Office days that counted, ever, in a row or not (2.46). */
  | { kind: "active_days"; days: number }
  /** Daily games won, ever (2.46). */
  | { kind: "games_won"; count: number }
  /** Daily games won with the top result, the one worth 6 XP (`PERFECT_SCORE`), 2.46. */
  | { kind: "perfect_games"; count: number }
  /** Item packs opened, ever (2.46). */
  | { kind: "packs_opened"; count: number }
  /** Coins spent in the shop, ever (2.46). */
  | { kind: "coins_spent"; count: number }
  /** At least this many different cards of one card collection; its whole size is "complete the set" (2.46). */
  | { kind: "cards_in"; collection: CollectionId; count: number }
  /** Every one of these, together: "level 12 and a 10-day streak" (2.46). */
  | { kind: "all"; rules: readonly UnlockRule[] };

export type UnlockKind = UnlockRule["kind"];

/**
 * Who is asking. Every field but `level` is optional so older callers (the lobby, which knows
 * level, seasons and badges) keep working; a missing field fails its rules.
 */
export type UnlockContext = {
  level: number;
  /** Lobby seasons on now. */
  seasons?: readonly SeasonId[];
  /** Achievement codes held, any tier. */
  badges?: ReadonlySet<string> | readonly string[];
  /** Different cards in the book. */
  cardsOwned?: number;
  /** Best season trophy place held (1 to 3), or null. */
  trophyPlace?: number | null;
  /** Best final season rank ever, or null. */
  seasonRank?: number | null;
  /** Item keys owned (`item_owned`): drawn from a pack (2.44) or bought in the shop (2.46). */
  packItems?: ReadonlySet<string> | readonly string[];
  /** 2.46: best work-day streak and counted office days, ever. */
  bestStreak?: number;
  activeDays?: number;
  gamesWon?: number;
  perfectGames?: number;
  packsOpened?: number;
  coinsSpent?: number;
  /** Different cards held per card collection. */
  cardsIn?: Readonly<Record<string, number>>;
};

/*
 * THE THRESHOLDS. Fitted to the 2.39 curve (`xpForLevel(n) = 12 (n² - 1)`) and refit in 2.43 to a full
 * year of real XP: the median person ends a year near level 6, the 80th percentile near 15, the top
 * near 32. 2.44 kept these and moved the curve to `2 (n^2.5 - 1)`: on a real year the median active person
 * is near 14, the 80th percentile near 17, the top near 34 (docs/xp-curve.md). A newcomer opens the basics in the first days (levels 2 to 5), steady steps run through
 * 15, the showpieces wait at 22 to 35, and `ascendant` and `eternal` are multi-year goals. The values
 * up to `apex` are what 2.41.5 shipped and may only go down (`tests/unlock-no-raise.test.ts`).
 * Card counts are different cards held out of 412 in Series 1.
 */
export const UNLOCK_LEVELS = {
  starter: 2,
  early: 3,
  basic: 4,
  settled: 5,
  regular: 6,
  keen: 7,
  seasoned: 8,
  skilled: 9,
  veteran: 10,
  expert: 11,
  elite: 12,
  master: 14,
  champion: 16,
  legend: 18,
  mythic: 20,
  showpiece: 22,
  apex: 24,
  summit: 26,
  pinnacle: 28,
  zenith: 30,
  prestige: 35,
  ascendant: 40,
  eternal: 50,
} as const;

export const CARD_COUNTS = {
  starter: 10,
  binder: 25,
  shelf: 50,
  vault: 100,
  archive: 150,
  museum: 200,
} as const;

/**
 * What a finished quest of Pipo's opens (2.48). Kept as an achievement code so older browsers read the rule; the
 * server adds the codes of a person's finished quests to the badges they hold (`collection/context.ts`).
 */
export const questCode = (pet: string): string => `quest-${pet}`;
export const QUESTS_LABEL = "Pipo's quests";
export const isQuestCode = (code: string): boolean => code.startsWith("quest-");

/** Rule shorthands, so tables read like the requirement they state. */
export const rule = {
  always: (): UnlockRule => ({ kind: "always" }),
  level: (level: number): UnlockRule => ({ kind: "level", level }),
  achievement: (code: string): UnlockRule => ({ kind: "achievement", code }),
  cards: (count: number): UnlockRule => ({ kind: "cards_owned", count }),
  trophy: (place: 1 | 2 | 3): UnlockRule => ({ kind: "trophy", place }),
  seasonRank: (rank: number): UnlockRule => ({ kind: "season_rank", rank }),
  /** Pack-only: owned once drawn. `key` must be in `PACK_ITEMS` (`item-pack-pool.ts`). */
  pack: (key: string): UnlockRule => {
    const pack = packOf(key);
    if (pack === null) throw new Error(`not a pack item: ${key}`);
    return { kind: "pack", pack, item: key };
  },
  streak: (days: number): UnlockRule => ({ kind: "streak", days }),
  activeDays: (days: number): UnlockRule => ({ kind: "active_days", days }),
  gamesWon: (count: number): UnlockRule => ({ kind: "games_won", count }),
  perfectGames: (count: number): UnlockRule => ({ kind: "perfect_games", count }),
  packsOpened: (count: number): UnlockRule => ({ kind: "packs_opened", count }),
  coinsSpent: (count: number): UnlockRule => ({ kind: "coins_spent", count }),
  cardsIn: (collection: CollectionId, count: number): UnlockRule => ({ kind: "cards_in", collection, count }),
  /** Every rule given, together. */
  all: (...rules: UnlockRule[]): UnlockRule => ({ kind: "all", rules }),
};

const holds = (badges: UnlockContext["badges"], code: string) =>
  badges === undefined
    ? false
    : Array.isArray(badges)
      ? badges.includes(code)
      : (badges as ReadonlySet<string>).has(code);

/** Whether one rule passes for `ctx`. */
export function ruleOpen(r: UnlockRule, ctx: UnlockContext): boolean {
  switch (r.kind) {
    case "always":
      return true;
    case "level":
      return ctx.level >= r.level;
    case "achievement":
      return holds(ctx.badges, r.code);
    case "cards_owned":
      return (ctx.cardsOwned ?? 0) >= r.count;
    case "trophy":
      return ctx.trophyPlace != null && ctx.trophyPlace <= r.place;
    case "season_rank":
      return ctx.seasonRank != null && ctx.seasonRank <= r.rank;
    case "season":
      return (ctx.seasons ?? []).includes(r.season);
    case "pack":
    case "shop":
      return holds(ctx.packItems, r.item);
    case "all":
      return r.rules.length > 0 && r.rules.every((sub) => ruleOpen(sub, ctx));
    default: {
      const { have, need } = ruleProgress(r, ctx);
      return have >= need;
    }
  }
}

/** The rules that count something up, with how far `ctx` is. */
type CountedRule = Extract<
  UnlockRule,
  { kind: "streak" | "active_days" | "games_won" | "perfect_games" | "packs_opened" | "coins_spent" | "cards_in" }
>;

export function ruleProgress(r: CountedRule, ctx: UnlockContext): { have: number; need: number } {
  switch (r.kind) {
    case "streak":
      return { have: ctx.bestStreak ?? 0, need: r.days };
    case "active_days":
      return { have: ctx.activeDays ?? 0, need: r.days };
    case "games_won":
      return { have: ctx.gamesWon ?? 0, need: r.count };
    case "perfect_games":
      return { have: ctx.perfectGames ?? 0, need: r.count };
    case "packs_opened":
      return { have: ctx.packsOpened ?? 0, need: r.count };
    case "coins_spent":
      return { have: ctx.coinsSpent ?? 0, need: r.count };
    case "cards_in":
      return { have: ctx.cardsIn?.[r.collection] ?? 0, need: r.count };
  }
}

/** Rules that stay open once they are: without the shop, and without a season that ends. */
export const lastingRules = (rules: readonly UnlockRule[]): UnlockRule[] =>
  rules.filter((r) => r.kind !== "shop" && r.kind !== "season");

/** Whether any rule of `rules` passes. An empty list is open (nothing to meet). */
export const rulesOpen = (rules: readonly UnlockRule[], ctx: UnlockContext): boolean =>
  rules.length === 0 || rules.some((r) => ruleOpen(r, ctx));

const TROPHY_NAME = { 1: "Season champion trophy", 2: "Season silver trophy", 3: "Season bronze trophy" } as const;

const COLLECTION_NAME = new Map<string, string>(
  [
    ...COLLECTIONS,
    ...SERIES_2_COLLECTIONS,
    ...SERIES_4_COLLECTIONS,
    ...SERIES_5_COLLECTIONS,
    ...SERIES_6_COLLECTIONS,
    ...SERIES_7_COLLECTIONS,
  ].map((c) => [c.id, c.name]),
);

/** "7/10" with a context (never past the need), "10" without one. */
const counted = (r: CountedRule, ctx: UnlockContext | undefined): string => {
  if (!ctx) return String(r.kind === "streak" || r.kind === "active_days" ? r.days : r.count);
  const { have, need } = ruleProgress(r, ctx);
  return `${Math.min(have, need)}/${need}`;
};

/**
 * One rule in words: "Level 12", "Achievement: Beres", "Streak 10 days", "20 coins". With `ctx` the
 * counting rules say how far the person is: "Streak 7/10 days".
 */
export function ruleLabel(
  r: UnlockRule,
  achievementName: (code: string) => string = (code) => code,
  ctx?: UnlockContext,
): string {
  switch (r.kind) {
    case "always":
      return "Free";
    case "level":
      return `Level ${r.level}`;
    case "achievement":
      return isQuestCode(r.code) ? QUESTS_LABEL : `Achievement: ${achievementName(r.code)}`;
    case "cards_owned":
      return ctx?.cardsOwned === undefined
        ? `Collect ${r.count} cards`
        : `Collect ${Math.min(ctx.cardsOwned, r.count)}/${r.count} cards`;
    case "trophy":
      return r.place === 3 ? "Season trophy" : TROPHY_NAME[r.place];
    case "season_rank":
      return r.rank === 1 ? "Season #1" : `Season top ${r.rank}`;
    case "season":
      return `During the ${r.season} season`;
    case "pack":
      return `The ${ITEM_PACK_NAMES[r.pack]}`;
    case "shop":
      return `${r.price} coins`;
    case "streak":
      return `Streak ${counted(r, ctx)} days`;
    case "active_days":
      return `Active ${counted(r, ctx)} office days`;
    case "games_won":
      return `Win ${counted(r, ctx)} daily games`;
    case "perfect_games":
      return `Perfect daily games ${counted(r, ctx)}`;
    case "packs_opened":
      return `Open ${counted(r, ctx)} item packs`;
    case "coins_spent":
      return `Spend ${counted(r, ctx)} coins`;
    case "cards_in":
      return `Collect ${counted(r, ctx)} ${COLLECTION_NAME.get(r.collection) ?? r.collection} cards`;
    case "all":
      return r.rules
        .map((sub, i) => {
          const label = ruleLabel(sub, achievementName, ctx);
          const done = ctx && ruleOpen(sub, ctx) ? " (done)" : "";
          return (i === 0 ? label : lowerFirst(label)) + done;
        })
        .join(" and ");
  }
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** Coins and packs come last: what you earn first, what you pay for after. */
const LABEL_ORDER: Partial<Record<UnlockKind, number>> = { shop: 1, pack: 2 };

/**
 * Any-of rules in words: "Level 14", "Streak 7/10 days, or 50 coins, or the Wardrobe pack". With `ctx`
 * the counting rules carry the person's progress.
 */
export const rulesLabel = (
  rules: readonly UnlockRule[],
  achievementName?: (code: string) => string,
  ctx?: UnlockContext,
): string =>
  rules.length === 0
    ? "Free"
    : [...rules]
        .sort((a, b) => (LABEL_ORDER[a.kind] ?? 0) - (LABEL_ORDER[b.kind] ?? 0))
        .map((r, i) => (i === 0 ? ruleLabel(r, achievementName, ctx) : lowerFirst(ruleLabel(r, achievementName, ctx))))
        .join(", or ");

/** What the shop asks for the item these rules open, or null when it is not sold. */
export const rulesPrice = (rules: readonly UnlockRule[]): number | null =>
  rules.find((r) => r.kind === "shop")?.price ?? null;

/** The lowest level any rule names, or null when no level rule opens it. */
export const rulesLevel = (rules: readonly UnlockRule[]): number | null => {
  const levels = rules.flatMap((r) => (r.kind === "level" ? [r.level] : r.kind === "always" ? [1] : []));
  return levels.length === 0 ? null : Math.min(...levels);
};

/** The simulation context: everything open. God-mode preview uses it when "unlock all" is on. */
export const EVERYTHING_CONTEXT: UnlockContext = {
  level: 999,
  seasons: SEASON_IDS,
  badges: { has: () => true } as unknown as ReadonlySet<string>,
  cardsOwned: Number.MAX_SAFE_INTEGER,
  trophyPlace: 1,
  seasonRank: 1,
  packItems: { has: () => true } as unknown as ReadonlySet<string>,
  bestStreak: Number.MAX_SAFE_INTEGER,
  activeDays: Number.MAX_SAFE_INTEGER,
  gamesWon: Number.MAX_SAFE_INTEGER,
  perfectGames: Number.MAX_SAFE_INTEGER,
  packsOpened: Number.MAX_SAFE_INTEGER,
  coinsSpent: Number.MAX_SAFE_INTEGER,
  cardsIn: new Proxy({}, { get: () => Number.MAX_SAFE_INTEGER }),
};
