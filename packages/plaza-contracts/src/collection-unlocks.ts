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
  | { kind: "pack"; pack: ItemPackKind; item: string };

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
  /** Pack item keys owned (`item_owned`), 2.44. */
  packItems?: ReadonlySet<string> | readonly string[];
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
};

const holds = (badges: UnlockContext["badges"] | UnlockContext["packItems"], code: string) =>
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
      return holds(ctx.packItems, r.item);
  }
}

/** Whether any rule of `rules` passes. An empty list is open (nothing to meet). */
export const rulesOpen = (rules: readonly UnlockRule[], ctx: UnlockContext): boolean =>
  rules.length === 0 || rules.some((r) => ruleOpen(r, ctx));

const TROPHY_NAME = { 1: "Season champion trophy", 2: "Season silver trophy", 3: "Season bronze trophy" } as const;

/** One rule in words: "Level 12", "Achievement: Beres", "Collect 20 cards", "Season trophy". */
export function ruleLabel(r: UnlockRule, achievementName: (code: string) => string = (code) => code): string {
  switch (r.kind) {
    case "always":
      return "Free";
    case "level":
      return `Level ${r.level}`;
    case "achievement":
      return `Achievement: ${achievementName(r.code)}`;
    case "cards_owned":
      return `Collect ${r.count} cards`;
    case "trophy":
      return r.place === 3 ? "Season trophy" : TROPHY_NAME[r.place];
    case "season_rank":
      return r.rank === 1 ? "Season #1" : `Season top ${r.rank}`;
    case "season":
      return `During the ${r.season} season`;
    case "pack":
      return `From the ${ITEM_PACK_NAMES[r.pack]}`;
  }
}

/** Any-of rules in words, joined with "or". */
export const rulesLabel = (rules: readonly UnlockRule[], achievementName?: (code: string) => string): string =>
  rules.length === 0 ? "Free" : rules.map((r) => ruleLabel(r, achievementName)).join(" or ");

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
};
