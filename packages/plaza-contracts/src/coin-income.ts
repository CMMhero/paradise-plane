import { z } from "zod";
import type { PackKind } from "./card-packs.ts";

/*
 * Small extra income (2.47): the daily visit, active time in the lobby and the bonus a pack may hold.
 * Pure rules and REST shapes; the server pays them (`modules/packs`: visits.ts, bonus.ts). The numbers are
 * sized together: about half of what a normal active person already earned in a week
 * (`tests/coin-income.test.ts` works it out, docs/item-packs.md shows the table).
 */

/**
 * What being here pays. Since the 2.48 rules (`balanced`) coins come from work, so a visit and the lobby are a small extra with a cap,
 * and the work-day streak pays none: a click or a game a day keeps it, and weeks in a row (`effort.ts`) pay for real work.
 */
export type PresenceRules = {
  /** Coins of each stamp on the visit card. */
  card: readonly number[];
  lobbyMinutes: number;
  lobbyDaily: number;
};
export const presenceRules = (balanced: boolean): PresenceRules =>
  balanced
    ? { card: [0, 0, 0, 0, 0, 0, 1], lobbyMinutes: 60, lobbyDaily: 1 }
    : { card: LOGIN_COINS, lobbyMinutes: LOBBY_COIN_MINUTES, lobbyDaily: LOBBY_COINS_DAILY };

// The daily visit

/**
 * What each visit of a seven-visit card pays. One visit counts per Jakarta day, and the card counts visits,
 * not days in a row, so a weekend, a holiday or a day off never breaks it. A coin every day would alone be
 * more than half of a normal week's coins, so the days between only stamp the card.
 */
export const LOGIN_COINS = [1, 0, 0, 1, 0, 0, 2] as const;
export const LOGIN_CARD_DAYS = LOGIN_COINS.length;

/** Where the `visits`th visit ever sits on its card, 1 to 7; 0 before the first. */
export const loginStamp = (visits: number): number => (visits <= 0 ? 0 : ((visits - 1) % LOGIN_CARD_DAYS) + 1);

/** The coins of the `visits`th visit ever. */
export const loginCoins = (visits: number, card: readonly number[] = LOGIN_COINS): number =>
  card[loginStamp(visits) - 1] ?? 0;

/** The next visit that pays after `stamp`: how many visits away, and how much. */
export function nextLoginCoins(
  stamp: number,
  card: readonly number[] = LOGIN_COINS,
): { visits: number; coins: number } {
  for (let visits = 1; visits <= LOGIN_CARD_DAYS; visits += 1) {
    const coins = card[(stamp + visits - 1) % LOGIN_CARD_DAYS]!;
    if (coins > 0) return { visits, coins };
  }
  return { visits: LOGIN_CARD_DAYS, coins: 0 };
}

// Time in the lobby

/** Active minutes in the lobby on one Jakarta day that make a coin. */
export const LOBBY_COIN_MINUTES = 20;
export const LOBBY_COINS_DAILY = 2;
/** Someone who did nothing in the room for this long is not counted: walking, chatting, sitting down and using things are something. */
export const LOBBY_ACTIVE_MS = 3 * 60_000;

/** The coins `seconds` of active lobby time on one day make. */
export const lobbyCoins = (seconds: number, { lobbyMinutes, lobbyDaily } = presenceRules(false)): number =>
  Math.min(lobbyDaily, Math.floor(Math.max(0, seconds) / (lobbyMinutes * 60)));

// The bonus in a pack

/**
 * XP found in packs pays at most this much in an office week (Monday to Sunday). Its own limit: daily games never use
 * it up, and pack XP never takes anything from a game.
 */
export const PACK_XP_WEEKLY_CAP = 40;

/** A chance in percent, and the least and most it pays; every whole amount between is equally likely. */
export type BonusChance = { pct: number; min: number; max: number };
export type PackBonusOdds = { coins: BonusChance; xp: BonusChance };

/** What a card pack may hold besides its cards, by tier. Better packs hit more often and pay more. */
export const CARD_PACK_BONUS: Record<PackKind, PackBonusOdds> = {
  mini: { coins: { pct: 6, min: 1, max: 1 }, xp: { pct: 4, min: 1, max: 2 } },
  standard: { coins: { pct: 10, min: 1, max: 1 }, xp: { pct: 8, min: 2, max: 3 } },
  premium: { coins: { pct: 20, min: 1, max: 2 }, xp: { pct: 15, min: 2, max: 5 } },
  deluxe: { coins: { pct: 35, min: 2, max: 4 }, xp: { pct: 25, min: 4, max: 8 } },
  elite: { coins: { pct: 50, min: 3, max: 7 }, xp: { pct: 35, min: 6, max: 10 } },
  god: { coins: { pct: 100, min: 10, max: 10 }, xp: { pct: 60, min: 10, max: 15 } },
};

/** The same for an item pack of any kind. Far under its price of 15, so buying packs for coins never pays. */
export const ITEM_PACK_BONUS: PackBonusOdds = {
  coins: { pct: 12, min: 1, max: 3 },
  xp: { pct: 8, min: 2, max: 4 },
};

/** What a pack held besides its cards or items. The XP counts for the level only, and has its own weekly limit. */
export const PackBonus = z.object({ xp: z.int().nonnegative(), coins: z.int().nonnegative() });
export type PackBonus = z.infer<typeof PackBonus>;
export const NO_PACK_BONUS: PackBonus = { xp: 0, coins: 0 };

const rollChance = ({ pct, min, max }: BonusChance, rng: () => number): number => {
  if (rng() * 100 >= pct) return 0;
  return Math.min(max, min + Math.floor(rng() * (max - min + 1)));
};

/** One pack's bonus: coins and XP roll on their own. The caller holds the XP against `PACK_XP_WEEKLY_CAP`. */
export const rollPackBonus = (odds: PackBonusOdds, rng: () => number): PackBonus => ({
  coins: rollChance(odds.coins, rng),
  xp: rollChance(odds.xp, rng),
});

/** The average a chance pays per pack. */
export const meanBonus = ({ pct, min, max }: BonusChance): number => ((pct / 100) * (min + max)) / 2;

const range = ({ min, max }: BonusChance) => (min === max ? `${min}` : `${min} to ${max}`);

/** "10% chance of 1 coin, 8% of 2 to 3 XP", for the odds. */
export const packBonusText = ({ coins, xp }: PackBonusOdds): string =>
  `${coins.pct}% chance of ${range(coins)} ${coins.max === 1 ? "coin" : "coins"}, ${xp.pct}% of ${range(xp)} XP`;

// REST

/** The visit card and today's lobby time. On `GET /api/packs/me` (which pays no visit) and in the visit's answer. */
export const VisitState = z.object({
  /** Today in Jakarta, `YYYY-MM-DD`. */
  day: z.string(),
  /** Today's visit is on the card. */
  visited: z.boolean(),
  /** Stamps on the current card, 0 (never visited) to 7. */
  stamp: z.int().min(0).max(LOGIN_CARD_DAYS),
  /** Coins today's visit paid. */
  coins: z.int().nonnegative(),
  /** Whole active minutes in the lobby today, and the coins they made. */
  lobby_minutes: z.int().nonnegative(),
  lobby_coins: z.int().nonnegative(),
  /** What visits and lobby time pay (2.48). Absent from an older server. */
  rules: z
    .object({ card: z.array(z.int().nonnegative()), lobbyMinutes: z.int().positive(), lobbyDaily: z.int().positive() })
    .optional(),
});
export type VisitState = z.infer<typeof VisitState>;

/** `POST /api/packs/visit`. `created` only for the one call that put today on the card, so one tab celebrates. */
export const PlazaVisit = z.object({ created: z.boolean(), visit: VisitState });
export type PlazaVisit = z.infer<typeof PlazaVisit>;
