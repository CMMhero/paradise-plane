import { z } from "zod";

/** Work-day streak, heatmap and the office calendar (module M2). Routes live under `/api/streaks/`. */

const isoDate = z.iso.date();

/**
 * What a day is for the streak. `office` days (Monday to Friday, not a holiday, not on approved
 * leave) can count or be missed; every other kind is a rest day that never breaks the streak.
 */
export const DayKind = z.enum(["office", "weekend", "holiday", "leave"]);
export type DayKind = z.infer<typeof DayKind>;

/**
 * - `counted`: an office day with finished or moved-and-commented work.
 * - `frozen`: a missed office day a freeze covered.
 * - `missed`: a missed office day that broke the streak (or had no streak to break).
 * - `pending`: today, an office day, nothing yet.
 * - `rest`: weekend, holiday or leave. `active` says whether work happened anyway (a bonus day).
 * - `future`: after today.
 */
export const DayStatus = z.enum(["counted", "frozen", "missed", "pending", "rest", "future"]);
export type DayStatus = z.infer<typeof DayStatus>;

export const StreakDay = z.object({
  date: isoDate,
  kind: DayKind,
  status: DayStatus,
  /** Work counted for this day, whatever its kind. True on a rest day means a bonus day. */
  active: z.boolean(),
  /** The holiday's name on a holiday. */
  label: z.string().nullable(),
});
export type StreakDay = z.infer<typeof StreakDay>;

/** Freezes a person can hold at once. */
export const MAX_FREEZES = 2;

/** `GET /api/streaks/me`. */
export const StreakMe = z.object({
  /** Office days counted in a row, today included once it counts. */
  current: z.int().nonnegative(),
  best: z.int().nonnegative(),
  freezes: z.int().min(0).max(MAX_FREEZES),
  /** Today in Asia/Jakarta. */
  today: isoDate,
  /** This week, Monday to Sunday. */
  week: z.array(StreakDay).length(7),
});
export type StreakMe = z.infer<typeof StreakMe>;

export const HeatmapDay = z.object({
  date: isoDate,
  kind: DayKind,
  /** Work items finished that day (ledger day). */
  count: z.int().nonnegative(),
  /** Items moved forward and commented on that day (the other way a day counts), one per item. */
  advanced: z.int().nonnegative(),
});
export type HeatmapDay = z.infer<typeof HeatmapDay>;

export const HEATMAP_WEEKS = 26;

/** `GET /api/streaks/me/heatmap`: 26 whole weeks, Monday first, ending with the current week. */
export const Heatmap = z.object({
  today: isoDate,
  days: z.array(HeatmapDay).length(HEATMAP_WEEKS * 7),
});
export type Heatmap = z.infer<typeof Heatmap>;

/** `national` and `cuti_bersama` come from the SKB 3 Menteri; `office` is a company-only day off. */
export const HolidayKind = z.enum(["national", "cuti_bersama", "office"]);
export type HolidayKind = z.infer<typeof HolidayKind>;

export const Holiday = z.object({
  date: isoDate,
  name: z.string().trim().min(1).max(120),
  kind: HolidayKind,
});
export type Holiday = z.infer<typeof Holiday>;

/** `GET /api/streaks/holidays`. `POST` takes one `Holiday` and replaces the day's entry. */
export const HolidayList = z.array(Holiday);

export const LeaveInput = z
  .object({
    user_sub: z.string().min(1),
    start: isoDate,
    end: isoDate,
    note: z.string().trim().max(200).default(""),
  })
  .refine((leave) => leave.end >= leave.start, { message: "end is before start", path: ["end"] });
export type LeaveInput = z.infer<typeof LeaveInput>;

export const Leave = z.object({
  id: z.int(),
  user_sub: z.string(),
  name: z.string(),
  start: isoDate,
  end: isoDate,
  note: z.string(),
});
export type Leave = z.infer<typeof Leave>;

/** `GET /api/streaks/leave` (admins): every approved leave, and the people leave can be entered for. */
export const LeaveBook = z.object({
  leave: z.array(Leave),
  people: z.array(z.object({ sub: z.string(), name: z.string() })),
});
export type LeaveBook = z.infer<typeof LeaveBook>;
