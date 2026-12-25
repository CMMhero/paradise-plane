import { PART_ROUND_POINTS, PART_ROUNDS, type GameId } from "./games.ts";
import { GAME_LOSS_XP, GAME_WIN_XP_MAX } from "./xp.ts";

/**
 * How well a daily game was played, as level XP (2.46). A win pays 2 to 6, a finished play without a
 * win 1 (`GAME_LOSS_XP`), all of it, every day. One pure function per game, from numbers
 * the game already keeps, so the server pays with it and the pages explain it with the same table.
 * Every value from 2 to 6 can be reached in every game (`tests/game-performance.test.ts`).
 */
export type GamePay = { worth: number; why: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Guess games: two or fewer pay 6, then one less per extra guess, never under 2. */
const byGuesses = (guesses: number) => Math.max(2, Math.min(GAME_WIN_XP_MAX, 8 - guesses));

/** Kata Pipa, by guesses (1 to 6): 6, 6, 5, 4, 3, 2. */
export const kataPipaPay = (guesses: number): GamePay => ({
  worth: byGuesses(guesses),
  why: `Solved in ${guesses}`,
});

/** Spec Match, the most slips for 6, 5, 4 and 3 XP (2.48). More pay 2. */
export const SPEC_SLIPS = [1, 3, 6, 9] as const;
/**
 * Slips as the stored score, on the scale of the tries (1 to 6) the game was scored in before: 2 is worth 6 XP and
 * 6 is worth 2. So perfect games, badges and stats read old and new plays the same way.
 */
export const specMatchScore = (slips: number): number => {
  const step = SPEC_SLIPS.findIndex((most) => slips <= most);
  return 2 + (step === -1 ? SPEC_SLIPS.length : step);
};
/** Spec Match, by its score; `slips` is null for a play from before 2.48. */
export const specMatchPay = (score: number, slips: number | null = null): GamePay => ({
  worth: byGuesses(score),
  why: slips === null ? `Matched in ${score}` : slips === 0 ? "No slips" : plural(slips, "slip"),
});

/** Sambung Pipa, by turns over par: par 6, up to 2 over 5, up to 5 over 4, up to 10 over 3, else 2. */
export const sambungPipaPay = (over: number): GamePay => ({
  worth: over <= 0 ? 6 : over <= 2 ? 5 : over <= 5 ? 4 : over <= 10 ? 3 : 2,
  why: over <= 0 ? "No wasted turns" : `${plural(over, "turn")} over par`,
});

/** Group Up, by mistakes: 0 pays 6, 1 pays 5, 2 pays 4; 3 pays 3 when each was one word off, else 2. */
export const groupUpPay = (mistakes: number, oneAway: number): GamePay => {
  const close = mistakes === 3 && oneAway >= 3;
  return {
    worth: mistakes >= 3 ? (close ? 3 : 2) : 6 - mistakes,
    why: mistakes === 0 ? "No mistakes" : `${plural(mistakes, "mistake")}${close ? ", all one word off" : ""}`,
  };
};

/** Fitting Fit is quick at or under this many seconds from the first placement to the last. */
export const FITTING_FIT_QUICK_S = 90;
/** Pipe Sort is a little slower: the pipes arrive a few at a time. */
export const PIPE_SORT_QUICK_S = 100;

/** A sorting game, by mistakes, then time: 0 pays 6 when quick, else 5; 1 pays 4 when quick, else 3; 2 pays 2. */
const sortPay =
  (quickSeconds: number) =>
  (mistakes: number, seconds: number): GamePay => {
    const quick = seconds <= quickSeconds;
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    return {
      worth: mistakes >= 2 ? 2 : (mistakes === 0 ? 5 : 3) + (quick ? 1 : 0),
      why: `${mistakes === 0 ? "No mistakes" : plural(mistakes, "mistake")} in ${clock}`,
    };
  };
export const fittingFitPay = sortPay(FITTING_FIT_QUICK_S);
export const pipeSortPay = sortPay(PIPE_SORT_QUICK_S);

/** What's That Part?, by points of 20: 18 pays 6, then one less for every two points, down to 2 at 10. */
export const whatsThatPartPay = (points: number): GamePay => ({
  worth: Math.max(2, Math.min(GAME_WIN_XP_MAX, Math.floor(points / 2) - 3)),
  why: `${points} of ${PART_ROUNDS * PART_ROUND_POINTS} points`,
});

/** Rack Run, by mistakes, then par (2.48): 0 pays 6 at par, else 5; 1 pays 5 or 4; 2 pays 4 or 3; 3 or more pay 2. */
export const rackRunPay = (mistakes: number, seconds: number, par: number): GamePay => {
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return {
    worth: mistakes >= 3 ? 2 : 5 - mistakes + (rackRunOver(seconds, par) === 0 ? 1 : 0),
    why: `${mistakes === 0 ? "No mistakes" : plural(mistakes, "mistake")} in ${clock}`,
  };
};
/** Seconds over par. */
export const rackRunOver = (seconds: number, par: number) => Math.max(0, seconds - par);

export const LOSS_PAY: GamePay = { worth: GAME_LOSS_XP, why: "Finished without a win" };

/**
 * The stored `game_play.score` (lower is better) up to which a win is a perfect game, the one that is
 * worth 6: what the "perfect games" unlock rule counts.
 */
export const PERFECT_SCORE: Record<GameId, number> = {
  "kata-pipa": 2,
  "sambung-pipa": 0,
  "group-up": 0,
  "spec-match": 2,
  "fitting-fit": FITTING_FIT_QUICK_S,
  "rack-run": 0,
  // Stored as points short of 20.
  "whats-that-part": 2,
  "pipe-sort": PIPE_SORT_QUICK_S,
};

/** What makes each game pay 6 and what pays 2, one line for the game pages. */
export const GAME_PAY_RULE: Record<GameId, string> = {
  "kata-pipa": "6 XP in two guesses or fewer, one less per extra guess, 2 XP on the sixth.",
  "sambung-pipa": "6 XP at par, 5 up to 2 turns over, 4 up to 5, 3 up to 10, then 2.",
  "group-up": "6 XP with no mistakes, 5 with one, 4 with two, 2 or 3 with three.",
  "spec-match": `6 XP with ${SPEC_SLIPS[0]} slip at most, 5 up to ${SPEC_SLIPS[1]}, 4 up to ${SPEC_SLIPS[2]}, 3 up to ${SPEC_SLIPS[3]}, then 2. Opening the lookup card is one slip, a bonus round without a mistake takes one back.`,
  "fitting-fit": `6 XP with no mistakes in ${FITTING_FIT_QUICK_S} seconds, 5 if slower, 3 or 4 with one mistake, 2 with two.`,
  "rack-run":
    "6 XP with no mistakes at or under par, one less for each of the first two mistakes and one less if slower, else 2.",
  "whats-that-part": "6 XP from 18 points of 20, one less for every 2 points, 2 XP at 10.",
  "pipe-sort": `6 XP with no mistakes in ${PIPE_SORT_QUICK_S} seconds, 5 if slower, 3 or 4 with one mistake, 2 with two.`,
};
