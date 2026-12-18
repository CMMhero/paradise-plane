import { z } from "zod";

/** Daily games (module M4). Every route is under `/api/games/` and needs a signed-in user. */

export const GameId = z.enum(["kata-pipa", "sambung-pipa"]);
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

export const GameToday = z.discriminatedUnion("game", [KataPipaToday, SambungPipaToday]);
export type GameToday = z.infer<typeof GameToday>;

/** A game streak counts days won in a row. It is separate from the work streak and never earns XP. */
export const GameStats = z.object({
  played: z.int().nonnegative(),
  won: z.int().nonnegative(),
  current_streak: z.int().nonnegative(),
  max_streak: z.int().nonnegative(),
  distribution: z.array(z.object({ label: z.string(), count: z.int().nonnegative() })),
});
export type GameStats = z.infer<typeof GameStats>;

export const GameCard = z.object({ today: GameToday, stats: GameStats });
export type GameCard = z.infer<typeof GameCard>;

/** `GET /api/games` */
export const GamesResponse = z.object({ games: z.array(GameCard) });
export type GamesResponse = z.infer<typeof GamesResponse>;

export const KataPipaMove = z.object({ guess: z.string().regex(/^[A-Za-z]{5}$/) });
export type KataPipaMove = z.infer<typeof KataPipaMove>;

/** The whole sequence of taps, sent once the water reaches the valve. The server replays it. */
export const SambungPipaMove = z.object({ taps: z.array(z.int().nonnegative()).min(1).max(2000) });
export type SambungPipaMove = z.infer<typeof SambungPipaMove>;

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
