import { z } from "zod";
import { PuzzleDate } from "./games.ts";

/** Focus timer (module M5). Every route is under `/api/focus/` and needs a signed-in user. */

export const FOCUS_MINUTES = { min: 15, max: 60, default: 25 } as const;
export const BREAK_MINUTES = { min: 3, max: 15, default: 5 } as const;

export const FocusSettings = z.object({
  focus_min: z.int().min(FOCUS_MINUTES.min).max(FOCUS_MINUTES.max),
  break_min: z.int().min(BREAK_MINUTES.min).max(BREAK_MINUTES.max),
});
export type FocusSettings = z.infer<typeof FocusSettings>;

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
  /** Whose timer this is. Hosts use it to scope per-person settings such as saved sound volumes. */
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
