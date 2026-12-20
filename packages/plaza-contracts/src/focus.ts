import { z } from "zod";
import { PuzzleDate } from "./games.ts";

/** Focus timer (module M5). Every route is under `/api/focus/` and needs a signed-in user. */

export const FOCUS_MINUTES = { min: 5, max: 120, default: 25 } as const;
export const BREAK_MINUTES = { min: 1, max: 30, default: 5 } as const;
export const LONG_BREAK_MINUTES = { min: 1, max: 60, default: 15 } as const;
/** Focus blocks per cycle: the break after every `rounds`-th completed block of the day is the long one. */
export const FOCUS_ROUNDS = { min: 2, max: 8, default: 4 } as const;

/**
 * A person's block lengths, kept on the server. A long break no longer than the short break means
 * there is no long break. `long_break_min` and `rounds` default for clients that send only the
 * first two.
 */
export const FocusSettings = z
  .object({
    focus_min: z.int().min(FOCUS_MINUTES.min).max(FOCUS_MINUTES.max),
    break_min: z.int().min(BREAK_MINUTES.min).max(BREAK_MINUTES.max),
    long_break_min: z.int().min(LONG_BREAK_MINUTES.min).max(LONG_BREAK_MINUTES.max).default(LONG_BREAK_MINUTES.default),
    rounds: z.int().min(FOCUS_ROUNDS.min).max(FOCUS_ROUNDS.max).default(FOCUS_ROUNDS.default),
  })
  .refine((settings) => settings.long_break_min >= settings.break_min, {
    path: ["long_break_min"],
    message: "The long break is at least as long as the short break.",
  });
export type FocusSettings = z.infer<typeof FocusSettings>;

export const hasLongBreak = (settings: FocusSettings) => settings.long_break_min > settings.break_min;

/** A named set of block lengths: one of `FOCUS_PRESETS`, or one a person saved in their browser. */
export const FocusPreset = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  description: z.string().max(120),
  settings: FocusSettings,
});
export type FocusPreset = z.infer<typeof FocusPreset>;

const preset = (
  id: string,
  name: string,
  description: string,
  [focus_min, break_min, long_break_min, rounds]: [number, number, number, number],
): FocusPreset => ({ id, name, description, settings: { focus_min, break_min, long_break_min, rounds } });

/** The built-in presets, shortest first. Every one fits the bounds above (a contracts test checks it). */
export const FOCUS_PRESETS: readonly FocusPreset[] = [
  preset("sprint", "Sprint", "Ten quick minutes to get a stuck task moving.", [10, 2, 5, 4]),
  preset("short", "Short", "Shorter blocks for a busy day full of interruptions.", [15, 3, 10, 4]),
  preset("classic", "Classic", "The original Pomodoro: 25 on, 5 off, a long rest after four.", [25, 5, 15, 4]),
  preset("study", "Study", "Half-hour blocks for reading and revision.", [30, 5, 20, 4]),
  preset("balanced", "45/15", "Longer focus with a proper break every time.", [45, 15, 30, 3]),
  preset("deep", "Deep work", "Long blocks for hard problems.", [50, 10, 30, 3]),
  preset("52-17", "52/17", "52 on, 17 off, the rhythm from a well-known time-tracking study.", [52, 17, 17, 4]),
  preset("ultra", "Ultra", "One natural 90-minute cycle, then a real rest.", [90, 20, 20, 4]),
];

/** The preset whose lengths match `settings`, if any. */
export const presetFor = (settings: FocusSettings, presets: readonly FocusPreset[] = FOCUS_PRESETS) =>
  presets.find(
    (candidate) =>
      candidate.settings.focus_min === settings.focus_min &&
      candidate.settings.break_min === settings.break_min &&
      candidate.settings.long_break_min === settings.long_break_min &&
      candidate.settings.rounds === settings.rounds,
  );

/**
 * Which round of the cycle the next (or running) focus block is, counting the day's completed
 * blocks the way the server picks the long break: the break after round `rounds` is long.
 */
export const roundOf = (completedToday: number, settings: FocusSettings) => (completedToday % settings.rounds) + 1;

/** The Space work item a block is for. Shown in the timer and written to its Space work log. */
export const FocusItem = z.object({ id: z.string(), ref: z.string(), name: z.string() });
export type FocusItem = z.infer<typeof FocusItem>;

export const TimerPhase = z.enum(["focus", "break"]);
export type TimerPhase = z.infer<typeof TimerPhase>;

/**
 * The one timer a person has, kept on the server so reloads and other devices see the same
 * clock. `ends_at` is set while running and null while paused. Count down to `ends_at` using
 * `server_time` of the response to correct for a wrong device clock.
 */
export const FocusTimer = z.object({
  phase: TimerPhase,
  status: z.enum(["running", "paused"]),
  planned_s: z.int().positive(),
  remaining_s: z.int().nonnegative(),
  ends_at: z.iso.datetime().nullable(),
  started_at: z.iso.datetime(),
  item: FocusItem.nullable(),
});
export type FocusTimer = z.infer<typeof FocusTimer>;

/**
 * `none`: no work item. `pending`: waiting to be written to Space (retried automatically).
 * `unconfirmed`: nobody was watching the timer, so nothing is written until the person says
 * they did the work. `discarded`: the person said they did not. `failed`: Space refused it for good.
 */
export const WorklogStatus = z.enum(["none", "pending", "logged", "failed", "unconfirmed", "discarded"]);
export type WorklogStatus = z.infer<typeof WorklogStatus>;

export const FocusBlock = z.object({
  started_at: z.iso.datetime(),
  minutes: z.int().positive(),
  /** True when the block ran to its planned length. Only these count toward the day's blocks. */
  completed: z.boolean(),
  item: FocusItem.nullable(),
  worklog: WorklogStatus,
});
export type FocusBlock = z.infer<typeof FocusBlock>;

/** A block that ran with nobody watching. The person confirms or discards it before any time is logged. */
export const UnconfirmedBlock = z.object({
  id: z.int(),
  started_at: z.iso.datetime(),
  minutes: z.int().positive(),
  item: FocusItem,
});
export type UnconfirmedBlock = z.infer<typeof UnconfirmedBlock>;

/** `GET /api/focus/me` */
export const FocusMe = z.object({
  /** Whose timer this is. Hosts use it to scope per-person client settings. */
  sub: z.string(),
  timer: FocusTimer.nullable(),
  settings: FocusSettings,
  today: z.object({
    date: PuzzleDate,
    /** Completed focus blocks today (Asia/Jakarta). Focus earns no XP; this is only a count. */
    blocks: z.int().nonnegative(),
    minutes: z.int().nonnegative(),
    items: z.array(FocusBlock),
  }),
  /** Blocks waiting for "Did you work on this?". Newest first, at most 10. */
  unconfirmed: z.array(UnconfirmedBlock),
  server_time: z.iso.datetime(),
});
export type FocusMe = z.infer<typeof FocusMe>;

/** `POST /api/focus/start`. `issue_id` must be one of the person's open Space items, or omitted. */
export const FocusStart = z.object({ issue_id: z.string().min(1).nullable().optional() });
export type FocusStart = z.infer<typeof FocusStart>;

export const FocusItemList = z.array(
  FocusItem.extend({ project_name: z.string(), priority: z.string(), target_date: z.string().nullable() }),
);
export type FocusItemList = z.infer<typeof FocusItemList>;

export const FocusErrorCode = z.enum([
  "already_active",
  "no_timer",
  "not_found",
  "not_focus",
  "item_not_open",
  "space_unavailable",
  "bad_request",
]);
export type FocusErrorCode = z.infer<typeof FocusErrorCode>;
export const FocusError = z.object({ error: FocusErrorCode });
export type FocusError = z.infer<typeof FocusError>;

/**
 * `GET /api/focus/status/:sub`, for other modules (lobby, standby). Says nothing about which
 * item. `fokus` is a running focus block; a paused block is `idle`.
 */
export const FocusStatus = z.object({
  sub: z.string(),
  status: z.enum(["fokus", "istirahat", "idle"]),
  ends_at: z.iso.datetime().nullable(),
});
export type FocusStatus = z.infer<typeof FocusStatus>;
