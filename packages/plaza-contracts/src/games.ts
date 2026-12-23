import { z } from "zod";
import { SpecGuess, SpecMarks } from "./spec-match.ts";

/** Daily games (module M4). Every route is under `/api/games/` and needs a signed-in user. */

export const GameId = z.enum(["kata-pipa", "sambung-pipa", "group-up", "spec-match", "fitting-fit"]);
export type GameId = z.infer<typeof GameId>;

/** A calendar day in Asia/Jakarta, `YYYY-MM-DD`. Puzzles and plays are keyed on it. */
export const PuzzleDate = z.iso.date().brand<"PuzzleDate">();
export type PuzzleDate = z.infer<typeof PuzzleDate>;

/** `new`: not started today. Sambung Pipa has no loss: you stop when the water reaches the valve. */
export const PlayStatus = z.enum(["new", "playing", "won", "lost"]);
export type PlayStatus = z.infer<typeof PlayStatus>;

export const LetterMark = z.enum(["hit", "near", "miss"]);
export type LetterMark = z.infer<typeof LetterMark>;

export const ScoredGuess = z.object({ word: z.string(), marks: z.array(LetterMark) });
export type ScoredGuess = z.infer<typeof ScoredGuess>;

const todayBase = {
  date: PuzzleDate,
  /** Puzzle number, counted from the first puzzle day. Shown as `#18` and in the share text. */
  number: z.int().positive(),
  status: PlayStatus,
  /** Result text for chat, without spoilers. Present once the game is over. */
  share: z.string().nullable(),
  /** The `GameStats.distribution` label today's win counts toward, so stats can highlight it. */
  won_label: z.string().nullable(),
};

/** Kata Pipa today. `answer` stays null until the game is over; the server scores every guess. */
export const KataPipaToday = z.object({
  game: z.literal("kata-pipa"),
  ...todayBase,
  word_length: z.literal(5),
  max_guesses: z.literal(6),
  guesses: z.array(ScoredGuess),
  answer: z.string().nullable(),
});
export type KataPipaToday = z.infer<typeof KataPipaToday>;

/** Sambung Pipa today. `tiles` are the starting rotations (see `pipes.ts`); `taps` is the winning sequence once solved. */
export const SambungPipaToday = z.object({
  game: z.literal("sambung-pipa"),
  ...todayBase,
  size: z.int().min(5).max(7),
  tank_row: z.int().nonnegative(),
  valve_row: z.int().nonnegative(),
  tiles: z.array(z.int().min(0).max(15)),
  /** Turns on the intended route. Another route can beat it. */
  par: z.int().positive(),
  taps: z.array(z.int().nonnegative()).nullable(),
});
export type SambungPipaToday = z.infer<typeof SambungPipaToday>;

/** A Group Up group. `level` 0 is the easiest (yellow), 3 the hardest (purple). */
export const GroupUpGroup = z.object({
  category: z.string(),
  level: z.int().min(0).max(3),
  words: z.array(z.string()).length(4),
});
export type GroupUpGroup = z.infer<typeof GroupUpGroup>;

/** `one_away`: three of the four belong to one group. */
export const GroupUpResult = z.enum(["correct", "one_away", "wrong"]);
export type GroupUpResult = z.infer<typeof GroupUpResult>;

export const GROUP_UP_MAX_MISTAKES = 4;

/**
 * Group Up today. `words` are the terms still in play, in the day's order. `solved` lists the
 * groups found, in the order found. `groups` (all four, easiest first) stays null until the end.
 * A guess shows only its result while playing: per-word colours would give the groups away.
 */
export const GroupUpToday = z.object({
  game: z.literal("group-up"),
  ...todayBase,
  theme: z.enum(["industry", "general"]),
  max_mistakes: z.literal(GROUP_UP_MAX_MISTAKES),
  words: z.array(z.string()),
  solved: z.array(GroupUpGroup),
  guesses: z.array(z.object({ words: z.array(z.string()).length(4), result: GroupUpResult })),
  mistakes: z.int().nonnegative(),
  groups: z.array(GroupUpGroup).nullable(),
});
export type GroupUpToday = z.infer<typeof GroupUpToday>;

export const SPEC_MATCH_MAX_TRIES = 6;

/**
 * Spec Match today. `clues` holds the lines unlocked so far (three at the start, one more after
 * each of the first two guesses); `hidden_clues` counts the rest. `answer` stays null until the end.
 */
export const SpecMatchToday = z.object({
  game: z.literal("spec-match"),
  ...todayBase,
  max_tries: z.literal(SPEC_MATCH_MAX_TRIES),
  clues: z.array(z.object({ field: z.enum(["item", "size", "rating", "material", "end"]), text: z.string() })),
  hidden_clues: z.int().nonnegative(),
  guesses: z.array(z.object({ spec: SpecGuess, marks: SpecMarks })),
  answer: SpecGuess.nullable(),
});
export type SpecMatchToday = z.infer<typeof SpecMatchToday>;

export const FITTING_FIT_MAX_MISTAKES = 3;

/**
 * Fitting Fit today. `placed` is the bin an item was put in correctly; `answer` and `note` are
 * null for every item until the play ends. `started_at` is the first placement; `seconds` the
 * time from there to the end.
 */
export const FittingFitToday = z.object({
  game: z.literal("fitting-fit"),
  ...todayBase,
  scheme: z.object({ title: z.string(), prompt: z.string() }),
  bins: z.array(z.object({ key: z.string(), label: z.string() })),
  items: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      placed: z.string().nullable(),
      answer: z.string().nullable(),
      note: z.string().nullable(),
    }),
  ),
  max_mistakes: z.literal(FITTING_FIT_MAX_MISTAKES),
  mistakes: z.array(z.object({ item: z.string(), bin: z.string() })),
  started_at: z.iso.datetime().nullable(),
  seconds: z.int().nonnegative().nullable(),
});
export type FittingFitToday = z.infer<typeof FittingFitToday>;

export const GameToday = z.discriminatedUnion("game", [
  KataPipaToday,
  SambungPipaToday,
  GroupUpToday,
  SpecMatchToday,
  FittingFitToday,
]);
export type GameToday = z.infer<typeof GameToday>;

/** A game streak counts days won in a row. It is separate from the work streak and never earns work XP. */
export const GameStats = z.object({
  played: z.int().nonnegative(),
  won: z.int().nonnegative(),
  current_streak: z.int().nonnegative(),
  max_streak: z.int().nonnegative(),
  distribution: z.array(z.object({ label: z.string(), count: z.int().nonnegative() })),
});
export type GameStats = z.infer<typeof GameStats>;

export const GameCard = z.object({
  today: GameToday,
  stats: GameStats,
  /**
   * Level XP today's play paid (see `gameXpFor`): set once today's game is finished, 0 when the
   * day's or week's game XP was already used up, null before that. Never season XP.
   */
  xp: z.int().nonnegative().nullish(),
  /** Why (2.46): what the play was worth before the caps and the reason in words, "Solved in 3". Null until it ends. */
  pay: z.object({ worth: z.int().nonnegative(), why: z.string() }).nullish(),
  /** Game XP still open to the person today and this office week, over all games (2.46). */
  xp_left: z.object({ today: z.int().nonnegative(), week: z.int().nonnegative() }).nullish(),
});
export type GameCard = z.infer<typeof GameCard>;

/** `GET /api/games` */
export const GamesResponse = z.object({ games: z.array(GameCard) });
export type GamesResponse = z.infer<typeof GamesResponse>;

export const KataPipaMove = z.object({ guess: z.string().regex(/^[A-Za-z]{5}$/) });
export type KataPipaMove = z.infer<typeof KataPipaMove>;

/** The whole sequence of taps, sent once the water reaches the valve. The server replays it. */
export const SambungPipaMove = z.object({ taps: z.array(z.int().nonnegative()).min(1).max(2000) });
export type SambungPipaMove = z.infer<typeof SambungPipaMove>;

export const GroupUpMove = z.object({ words: z.array(z.string().min(1).max(40)).length(4) });
export type GroupUpMove = z.infer<typeof GroupUpMove>;

export const SpecMatchMove = SpecGuess;
export type SpecMatchMove = SpecGuess;

export const FittingFitMove = z.object({ item: z.string().min(1).max(60), bin: z.string().min(1).max(60) });
export type FittingFitMove = z.infer<typeof FittingFitMove>;

/**
 * `POST /api/games/<game>/moves`, answered with a `GameCard`. `date` is the day the browser is
 * playing, so a move sent after midnight is refused instead of landing on the next puzzle.
 */
export const MoveRequest = <M extends z.ZodType>(move: M) => z.object({ date: PuzzleDate, move });

export const GameErrorCode = z.enum([
  "unknown_game",
  "bad_move",
  "day_changed",
  "finished",
  "not_a_word",
  "not_connected",
  "already_guessed",
  "not_a_spec",
]);
export type GameErrorCode = z.infer<typeof GameErrorCode>;
export const GameError = z.object({ error: GameErrorCode });
export type GameError = z.infer<typeof GameError>;

export const KataPipaWord = z
  .string()
  .regex(/^[A-Za-z]{5}$/)
  .transform((word) => word.toUpperCase());

/** `GET` and `PUT /api/games/kata-pipa/answers`, admins only. `custom` is false while the built-in list is in use. */
export const KataPipaAnswers = z.object({ words: z.array(z.string()), custom: z.boolean() });
export type KataPipaAnswers = z.infer<typeof KataPipaAnswers>;

export const KATA_PIPA_MIN_ANSWERS = 30;
export const PutKataPipaAnswers = z.object({
  words: z
    .array(KataPipaWord)
    .max(5000)
    .transform((words) => [...new Set(words)].sort())
    .refine((words) => words.length >= KATA_PIPA_MIN_ANSWERS, {
      message: `at least ${KATA_PIPA_MIN_ANSWERS} different words`,
    }),
});
