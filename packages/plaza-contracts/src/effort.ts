import { z } from "zod";

/*
 * Rewards for steady work (2.48), beside what every item already pays: the first items of a week, weeks in a row,
 * a month's goal and the high levels. Pure rules and REST shapes; the server pays them (`modules/packs/effort.ts`).
 *
 * Only the person's own finished items count, with what they really paid after every correction. Duplicates, own
 * rework and items that paid 0 add nothing, held hours count once they are released, and approvals, comments, games,
 * packs and achievements never count. So there is nothing to repeat for more, and the sizes stay well under what the work itself
 * pays (`tests/effort.test.ts`).
 *
 * They cover all history, not only new work: `scripts/balance.ts` switches the 2.48 rules on for everybody at once, and
 * pays what the old weeks and months are owed. Until then a server keeps the 2.47 rules (`modules/packs/balance.ts`).
 */

// The first items of an office week

/** Level XP the first, second and third finished item of an office week add. Never season or board XP. */
export const WEEK_ITEM_XP = [10, 5, 5] as const;
/** Coins for the first one. */
export const WEEK_FIRST_COINS = 2;
/** An item has to pay at least this much XP to count, so three empty tasks are not worth writing. */
export const WEEK_ITEM_MIN_XP = 3;

// Weeks in a row

/** Own item XP that makes an office week count. */
export const WORK_WEEK_MIN_XP = 10;
/** Coins at the 4th and 8th work week in a row, then again every 4 weeks. */
export const WORK_WEEK_COINS = { four: 5, eight: 10, more: 5 } as const;
export type WorkWeekStep = keyof typeof WORK_WEEK_COINS;

/** What the `n`th week in a row pays, or null. */
export const workWeekStep = (n: number): WorkWeekStep | null =>
  n <= 0 || n % 4 !== 0 ? null : n === 4 ? "four" : n === 8 ? "eight" : "more";

/** Weeks to the next step from `run` weeks in a row, and its coins. */
export function nextWorkWeek(run: number): { weeks: number; coins: number } {
  const at = (Math.floor(Math.max(0, run) / 4) + 1) * 4;
  return { weeks: at - Math.max(0, run), coins: WORK_WEEK_COINS[workWeekStep(at)!] };
}

export type WorkWeek = { monday: string; xp: number; /** No office day for this person in it. */ off: boolean };

/**
 * The run of work weeks up to now and every step reached, in order. A week off changes nothing, and the running week
 * counts once it has its XP but never breaks the run.
 */
export function foldWorkWeeks(
  weeks: readonly WorkWeek[],
  current: string,
): { run: number; steps: { step: WorkWeekStep; monday: string }[] } {
  let run = 0;
  const steps: { step: WorkWeekStep; monday: string }[] = [];
  for (const week of weeks) {
    if (week.xp >= WORK_WEEK_MIN_XP) {
      run += 1;
      const step = workWeekStep(run);
      if (step) steps.push({ step, monday: week.monday });
    } else if (!week.off && week.monday < current) run = 0;
  }
  return { run, steps };
}

// The month

/** A calendar month's goal in own item XP: each step pays its coins once. */
export const MONTH_GOALS = [
  { xp: 25, coins: 3 },
  { xp: 100, coins: 6 },
  { xp: 300, coins: 12 },
  { xp: 600, coins: 20 },
] as const;

/** How many steps `xp` reached. */
export const monthSteps = (xp: number): number => MONTH_GOALS.filter((goal) => xp >= goal.xp).length;

// High levels

/** Coins for reaching these levels, once a calendar year (levels start again each 1 January). */
export const LEVEL_COINS: Readonly<Record<number, number>> = { 20: 15, 25: 20, 30: 30, 35: 40, 40: 50 };

/** XP of one of the first items of a week, for the XP history. */
export const WeekItemXp = z.object({ xp: z.int().positive(), n: z.int().min(1).max(3), at: z.iso.datetime() });
export type WeekItemXp = z.infer<typeof WeekItemXp>;

/** Where the person stands with the rewards, on `GET /api/xp/me`. */
export const EffortState = z.object({
  /** Counted items this office week; the first three pay. */
  week_items: z.int().nonnegative(),
  /** This week already counts for weeks in a row. */
  week_counts: z.boolean(),
  /** Work weeks in a row. */
  weeks: z.int().nonnegative(),
  /** `YYYY-MM` and this month's own item XP. */
  month: z.string(),
  month_xp: z.int().nonnegative(),
  /** Coins from all of these so far. */
  coins: z.int().nonnegative(),
  /** The newest week bonuses. */
  recent: z.array(WeekItemXp),
});
export type EffortState = z.infer<typeof EffortState>;
