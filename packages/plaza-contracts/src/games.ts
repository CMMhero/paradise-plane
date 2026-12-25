import { z } from "zod";
import { rackRunShape } from "./rack-run.ts";
import { SPEC_FIELDS } from "./spec-match.ts";

/** Daily games (module M4). Every route is under `/api/games/` and needs a signed-in user. */

export const GameId = z.enum([
  "kata-pipa",
  "sambung-pipa",
  "group-up",
  "spec-match",
  "fitting-fit",
  "rack-run",
  "whats-that-part",
  "pipe-sort",
]);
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

const SpecFieldName = z.enum(SPEC_FIELDS);

/** A choice for one piece. `note` is the same thing in other words, on the easier inquiries; `art` a card picture. */
export const SpecOption = z.object({
  value: z.string(),
  label: z.string(),
  note: z.string().nullable(),
  art: z.string().nullable(),
});
export type SpecOption = z.infer<typeof SpecOption>;

/**
 * One piece of the item line. `value` is the right choice once found, `tried` the wrong ones so far. `tell` explains
 * the inquiry's words in one line, after a wrong choice or once it is right.
 */
export const SpecPiece = z.object({
  field: SpecFieldName,
  options: z.array(SpecOption).min(2),
  tried: z.array(z.string()),
  value: z.string().nullable(),
  tell: z.string().nullable(),
});
export type SpecPiece = z.infer<typeof SpecPiece>;

/** An inquiry as it came in. A stretch of text names the pieces it gives when it may be pointed at. `line` is ours, once done. */
export const SpecInquiry = z.object({
  text: z.array(z.object({ t: z.string(), fields: z.array(SpecFieldName) })),
  /** Every piece of this item line, in the order they are asked; `pieces` holds the ones reached. */
  fields: z.array(SpecFieldName),
  pieces: z.array(SpecPiece).min(1),
  line: z.string().nullable(),
});
export type SpecInquiry = z.infer<typeof SpecInquiry>;

/** "Same thing?": two ways to write something. `right` and `tell` come with the answer. */
export const SpecSame = z.object({
  a: z.string(),
  b: z.string(),
  answer: z.boolean().nullable(),
  right: z.boolean().nullable(),
  tell: z.string().nullable(),
});
export type SpecSame = z.infer<typeof SpecSame>;

/** Kept at what tabs from before 2.48 accept; they show the clue, which asks for a reload. */
const OLD_SPEC_TRIES = 6;

/**
 * Spec Match today: customers' inquiries to put into our own words, one piece at a time, then the bonus questions.
 * `inquiries` and `same` hold what has been reached; the totals say how many there are. A slip is a wrong choice;
 * opening the lookup card is one, and a bonus round without a mistake takes one back.
 */
export const SpecMatchToday = z.object({
  game: z.literal("spec-match"),
  ...todayBase,
  inquiries: z.array(SpecInquiry).default([]),
  inquiry_total: z.int().nonnegative().default(0),
  same: z.array(SpecSame).default([]),
  same_total: z.int().nonnegative().default(0),
  slips: z.int().nonnegative().default(0),
  looked_up: z.boolean().default(false),
  /** Finished today by the rules from before 2.48: there is a result and nothing to look back at. */
  old_rules: z.boolean().default(false),
  max_tries: z.literal(OLD_SPEC_TRIES),
  clues: z.array(z.object({ field: SpecFieldName, text: z.string() })),
  hidden_clues: z.literal(0),
  guesses: z.array(z.never()),
  answer: z.null(),
});
export type SpecMatchToday = z.infer<typeof SpecMatchToday>;

export const SORT_MAX_MISTAKES = 3;

/**
 * Something to put in a bin (Fitting Fit, Pipe Sort). `placed` is the bin it was put in correctly.
 * `note` teaches one thing about it and comes with the right placement; `answer`, `tell` and `mixup`
 * stay null until the play ends. `again`: the person got it wrong on an earlier day, so it came back.
 */
const sortItem = {
  id: z.string(),
  label: z.string(),
  placed: z.string().nullable(),
  answer: z.string().nullable(),
  note: z.string().nullable(),
  tell: z.string().nullable().default(null),
  mixup: z.string().nullable().default(null),
  again: z.boolean().default(false),
};

/** What both sorting games share. `started_at` is the first placement; `seconds` the time from there to the end. */
const sortBase = {
  ...todayBase,
  scheme: z.object({ title: z.string(), prompt: z.string() }),
  bins: z.array(z.object({ key: z.string(), label: z.string() })),
  max_mistakes: z.literal(SORT_MAX_MISTAKES),
  mistakes: z.array(z.object({ item: z.string(), bin: z.string() })),
  started_at: z.iso.datetime().nullable(),
  seconds: z.int().nonnegative().nullable(),
  /** Two or three lines worth keeping from this way of sorting. Null until the play ends. */
  remember: z.array(z.string()).nullable().default(null),
};

/** Fitting Fit today. `art` is the card render of the part (`/public/cards/art/<file>`), when there is one. */
export const FittingFitToday = z.object({
  game: z.literal("fitting-fit"),
  ...sortBase,
  items: z.array(z.object({ ...sortItem, art: z.string().nullable().default(null) })),
});
export type FittingFitToday = z.infer<typeof FittingFitToday>;

/** Rack Run today: the shift's loads on today's floor (`rack-run.ts`). */
export const RackRunToday = z.object({ game: z.literal("rack-run"), ...todayBase, ...rackRunShape });
export type RackRunToday = z.infer<typeof RackRunToday>;
/**
 * How a pipe is drawn, in millimetres. The rule of the day decides what is on it: on a wall day the
 * tag gives the measured wall, on a seam day no stencil gives the seam away.
 */
export const PipeLook = z.object({
  od: z.number().positive(),
  wall: z.number().positive(),
  finish: z.enum(["black", "bright"]),
  seam: z.enum(["none", "erw", "lsaw", "spiral"]),
  end: z.enum(["plain", "bevel", "thread", "groove"]),
  /** Grade colour bands, nearest the end first. */
  bands: z.array(z.enum(["green", "red", "brown", "white", "purple", "silver", "orange"])),
  stencil: z.string().nullable(),
  /** What the caliper or the tally reads. */
  tag: z.string().nullable(),
});
export type PipeLook = z.infer<typeof PipeLook>;

/** Pipe Sort today: twelve pipes for the cradles of the day's rule. `chart` is the table to look things up in. */
export const PipeSortToday = z.object({
  game: z.literal("pipe-sort"),
  ...sortBase,
  /** `end`: looking into the pipe, for size and wall. `side`: lying on the rack, for stencil, seam, bands and ends. */
  pose: z.enum(["end", "side"]),
  items: z.array(z.object({ ...sortItem, look: PipeLook })),
  chart: z.object({ columns: z.array(z.string()), rows: z.array(z.array(z.string())) }),
});
export type PipeSortToday = z.infer<typeof PipeSortToday>;

export const PART_ROUNDS = 5;
/** A round starts at 4 points. A hint costs 1, a wrong name 2; nothing left ends the round. */
export const PART_ROUND_POINTS = 4;
export const PART_HINT_COST = 1;
export const PART_MISS_COST = 2;
/** Points of 20 that count as a win. */
export const PART_WIN_POINTS = 10;

/**
 * One picture round. The picture comes from `GET /api/games/whats-that-part/picture/<date>/<round>`,
 * which serves only the rounds reached so far. `look` counts the hints and wrong names, 0 to 2, and
 * says how much to reveal. `lesson` (the answer and what to learn) stays null until the round is over.
 */
export const PartRound = z.object({
  round: z.int().min(1).max(PART_ROUNDS),
  cover: z.enum(["crop", "shadow", "blur"]),
  look: z.int().min(0).max(2),
  /** Where a crop looks, as a share of the part's own box. */
  focus: z.object({ x: z.number(), y: z.number() }),
  options: z.array(z.string()).length(4),
  tried: z.array(z.string()),
  hints: z.int().nonnegative(),
  points: z.int().nonnegative(),
  over: z.boolean(),
  again: z.boolean(),
  lesson: z.object({ name: z.string(), use: z.string(), tell: z.string(), mixup: z.string() }).nullable(),
});
export type PartRound = z.infer<typeof PartRound>;

/** What's That Part? today. `rounds` holds the rounds played and the one being played, never a later one. */
export const WhatsThatPartToday = z.object({
  game: z.literal("whats-that-part"),
  ...todayBase,
  rounds: z.array(PartRound).min(1),
  points: z.int().nonnegative(),
});
export type WhatsThatPartToday = z.infer<typeof WhatsThatPartToday>;

export const GameToday = z.discriminatedUnion("game", [
  KataPipaToday,
  SambungPipaToday,
  GroupUpToday,
  SpecMatchToday,
  FittingFitToday,
  RackRunToday,
  WhatsThatPartToday,
  PipeSortToday,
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
   * Level XP today's play paid: set once today's game is finished, null before that. Never season XP. Less than
   * `pay.worth` only on a play from before 2.47, when game XP had a daily and a weekly limit.
   */
  xp: z.int().nonnegative().nullish(),
  /** Why (2.46): what the play was worth and the reason in words, "Solved in 3". Null until it ends. */
  pay: z.object({ worth: z.int().nonnegative(), why: z.string() }).nullish(),
  /**
   * What was left under the limits 2.46 had. Always null since 2.47: there is no limit. Kept because a browser tab from
   * before the update reads it, and shows no limit when it is null.
   */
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

/** A piece of the inquiry on the desk, the lookup card opened, or an answer in the bonus round. */
export const SpecMatchMove = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("pick"),
    inquiry: z.int().nonnegative(),
    field: SpecFieldName,
    value: z.string().min(1).max(40),
  }),
  z.object({ type: z.literal("lookup") }),
  z.object({ type: z.literal("same"), question: z.int().nonnegative(), same: z.boolean() }),
]);
export type SpecMatchMove = z.infer<typeof SpecMatchMove>;

export const FittingFitMove = z.object({ item: z.string().min(1).max(60), bin: z.string().min(1).max(60) });
export type FittingFitMove = z.infer<typeof FittingFitMove>;

/** Pipe Sort is played with the same move: an item and the bin it goes in. */
export const PipeSortMove = FittingFitMove;
export type PipeSortMove = FittingFitMove;

/** A name for the picture of `round`, or a hint. The round guards against a second tap landing on the next picture. */
export const WhatsThatPartMove = z.object({
  round: z.int().min(1).max(PART_ROUNDS),
  pick: z.string().min(1).max(60).nullable(),
});
export type WhatsThatPartMove = z.infer<typeof WhatsThatPartMove>;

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
  "too_soon",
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
