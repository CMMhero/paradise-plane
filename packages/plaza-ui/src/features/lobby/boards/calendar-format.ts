import { easterSunday, IDULADHA, IDULFITRI, IMLEK, RAMADAN_START, SEASONS, WAISAK } from "@plaza/contracts";

/**
 * The lobby calendar's pure parts: the month grid, week numbers, public holidays and special days,
 * due dates grouped by day, and the keyboard moves. The panel (calendar-panel.tsx) only draws this.
 *
 * Every date is a plain `YYYY-MM-DD` string and every calculation runs on whole days counted in
 * UTC, so a daylight-saving change on the device can never shift a day. The only clock read is
 * `localYmd`, which turns a `Date` into the device's own calendar day. Weeks start on Monday, as
 * in Indonesia, and week numbers are ISO 8601.
 */

export type Ymd = string;

const DAY_MS = 86_400_000;
const pad = (n: number, width = 2) => String(n).padStart(width, "0");

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
/** Monday first. */
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAY_SHORT = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

/** Days since 1970-01-01 for a `YYYY-MM-DD`. */
export function dayNumber(ymd: Ymd): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function ymdOf(day: number): Ymd {
  const date = new Date(day * DAY_MS);
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export const makeYmd = (year: number, month: number, day: number): Ymd =>
  ymdOf(Math.floor(Date.UTC(year, month, day) / DAY_MS));

/** True for a real calendar day written `YYYY-MM-DD` (no `2026-02-30`). */
export function isYmd(value: unknown): value is Ymd {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return ymdOf(dayNumber(value)) === value;
}

/** The first ten characters of a date or timestamp, when they are a real day. */
export function dayOf(value: string | null | undefined): Ymd | null {
  const head = value?.slice(0, 10);
  return isYmd(head) ? head : null;
}

/** The calendar day on the device (not the office's zone): what "today" means to the person looking. */
export const localYmd = (date: Date): Ymd =>
  `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const addDays = (ymd: Ymd, days: number): Ymd => ymdOf(dayNumber(ymd) + days);

export const yearOf = (ymd: Ymd) => Number(ymd.slice(0, 4));
/** 0 for January. */
export const monthOf = (ymd: Ymd) => Number(ymd.slice(5, 7)) - 1;

/** Moves by whole months, keeping the day of the month or the last day of a shorter one (31 Jan + 1 = 28 Feb). */
export function addMonths(ymd: Ymd, months: number): Ymd {
  const index = yearOf(ymd) * 12 + monthOf(ymd) + months;
  const year = Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12;
  const last = daysInMonth(year, month);
  return makeYmd(year, month, Math.min(Number(ymd.slice(8, 10)), last));
}

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** 0 for Monday to 6 for Sunday. 1970-01-01 was a Thursday. */
export const weekdayIndex = (ymd: Ymd): number => (((dayNumber(ymd) + 3) % 7) + 7) % 7;

/** The Monday of `ymd`'s week. */
export const weekStart = (ymd: Ymd): Ymd => addDays(ymd, -weekdayIndex(ymd));

/** ISO 8601 week number: the week with the year's first Thursday is week 1. */
export function isoWeek(ymd: Ymd): { week: number; year: number } {
  const thursday = dayNumber(ymd) - weekdayIndex(ymd) + 3;
  const year = yearOf(ymdOf(thursday));
  const week = Math.floor((thursday - dayNumber(makeYmd(year, 0, 1))) / 7) + 1;
  return { week, year };
}

export type MonthCell = {
  ymd: Ymd;
  /** Day of the month, 1 to 31. */
  day: number;
  /** In the month being shown (the rest is the neighbouring months' days that fill the weeks). */
  inMonth: boolean;
  /** Saturday or Sunday. */
  weekend: boolean;
};
export type MonthWeek = { week: number; days: readonly MonthCell[] };

/**
 * The weeks of a month, Monday first, always six of them so the grid keeps its height from month to
 * month. Days of the neighbouring months fill the first and last weeks.
 */
export function monthMatrix(year: number, month: number): MonthWeek[] {
  const first = makeYmd(year, month, 1);
  const start = dayNumber(first) - weekdayIndex(first);
  const weeks: MonthWeek[] = [];
  for (let row = 0; row < 6; row++) {
    const days: MonthCell[] = [];
    for (let col = 0; col < 7; col++) {
      const ymd = ymdOf(start + row * 7 + col);
      days.push({
        ymd,
        day: Number(ymd.slice(8, 10)),
        inMonth: monthOf(ymd) === month && yearOf(ymd) === year,
        weekend: col >= 5,
      });
    }
    weeks.push({ week: isoWeek(days[0]!.ymd).week, days });
  }
  return weeks;
}

export const monthTitle = (year: number, month: number) => `${MONTH_NAMES[month]} ${year}`;

/** "Monday, 20 December 2026". */
export function dayTitle(ymd: Ymd): string {
  return `${WEEKDAY_NAMES[weekdayIndex(ymd)]}, ${Number(ymd.slice(8, 10))} ${MONTH_NAMES[monthOf(ymd)]} ${yearOf(ymd)}`;
}

export type SpecialKind = "holiday" | "special";
export type SpecialDay = { ymd: Ymd; name: string; emoji: string; kind: SpecialKind };

/**
 * Public holidays and special days of `year`, from the same tables the lobby's seasons use
 * (packages/contracts/src/seasons.ts): the moving dates (Idulfitri, Iduladha, Imlek, Waisak, 1 Ramadan)
 * come from those tables and Easter from the computus. Isra Miraj, Maulid Nabi and 1 Muharram are
 * not in the tables, so they are not listed, and neither are cuti bersama. Sorted by day.
 */
export function specialDaysOfYear(year: number): readonly SpecialDay[] {
  const cached = YEAR_CACHE.get(year);
  if (cached) return cached;
  const list: SpecialDay[] = [];
  const add = (ymd: Ymd, name: string, emoji: string, kind: SpecialKind) => list.push({ ymd, name, emoji, kind });
  const fixed = (month: number, day: number) => makeYmd(year, month - 1, day);

  add(fixed(1, 1), "Tahun Baru Masehi", SEASONS["new-year"].emoji, "holiday");
  add(fixed(2, 14), "Valentine", SEASONS.valentine.emoji, "special");
  add(fixed(4, 21), SEASONS.kartini.name, SEASONS.kartini.emoji, "special");
  add(fixed(5, 1), "Hari Buruh", "🛠️", "holiday");
  add(fixed(6, 1), "Hari Lahir Pancasila", "🦅", "holiday");
  add(fixed(8, 17), "HUT RI", SEASONS.merdeka.emoji, "holiday");
  add(fixed(10, 31), SEASONS.halloween.name, SEASONS.halloween.emoji, "special");
  add(fixed(12, 25), SEASONS.christmas.name, SEASONS.christmas.emoji, "holiday");
  add(fixed(12, 31), "Malam Tahun Baru", SEASONS["new-year"].emoji, "special");

  const easter = easterSunday(year);
  add(addDays(easter, -2), "Wafat Yesus Kristus", "✝️", "holiday");
  add(easter, SEASONS.easter.name, SEASONS.easter.emoji, "holiday");
  add(addDays(easter, 39), "Kenaikan Yesus Kristus", "🕊️", "holiday");

  const inYear = (table: readonly Ymd[]) => table.filter((ymd) => yearOf(ymd) === year);
  for (const ymd of inYear(IDULFITRI)) {
    add(ymd, `${SEASONS.lebaran.name} (1 Syawal)`, SEASONS.lebaran.emoji, "holiday");
    add(addDays(ymd, 1), `${SEASONS.lebaran.name} (2 Syawal)`, SEASONS.lebaran.emoji, "holiday");
  }
  for (const ymd of inYear(IDULADHA)) add(ymd, SEASONS.iduladha.name, SEASONS.iduladha.emoji, "holiday");
  for (const ymd of inYear(IMLEK)) add(ymd, `Tahun Baru ${SEASONS.imlek.name}`, SEASONS.imlek.emoji, "holiday");
  for (const ymd of inYear(WAISAK)) add(ymd, `Hari Raya ${SEASONS.waisak.name}`, SEASONS.waisak.emoji, "holiday");
  for (const ymd of inYear(RAMADAN_START)) add(ymd, "Awal Ramadan", SEASONS.ramadan.emoji, "special");

  list.sort((a, b) => (a.ymd < b.ymd ? -1 : a.ymd > b.ymd ? 1 : a.kind === b.kind ? 0 : a.kind === "holiday" ? -1 : 1));
  YEAR_CACHE.set(year, list);
  return list;
}
const YEAR_CACHE = new Map<number, readonly SpecialDay[]>();

/** The holidays and special days that fall on `ymd`, holidays first. */
export function specialDaysOn(ymd: Ymd): readonly SpecialDay[] {
  return specialDaysOfYear(yearOf(ymd)).filter((day) => day.ymd === ymd);
}

/** The special days in the weeks a month's grid shows (the neighbouring years too, in January and December). */
export function specialDaysByDay(weeks: readonly MonthWeek[]): Map<Ymd, SpecialDay[]> {
  const years = new Set(weeks.flatMap((week) => week.days.map((cell) => yearOf(cell.ymd))));
  const shown = new Set(weeks.flatMap((week) => week.days.map((cell) => cell.ymd)));
  const byDay = new Map<Ymd, SpecialDay[]>();
  for (const year of years)
    for (const day of specialDaysOfYear(year)) {
      if (!shown.has(day.ymd)) continue;
      const list = byDay.get(day.ymd) ?? [];
      list.push(day);
      byDay.set(day.ymd, list);
    }
  return byDay;
}

/** The next holiday on or after `from`, for the panel's footer; null past the tables. */
export function nextHoliday(from: Ymd): SpecialDay | null {
  for (let year = yearOf(from); year <= yearOf(from) + 1; year++) {
    const found = specialDaysOfYear(year).find((day) => day.kind === "holiday" && day.ymd >= from);
    if (found) return found;
  }
  return null;
}

export type DueItem = { id: string; targetDate: string | null };

/** Work with a due date, grouped by day. Items with no (or a malformed) date are left out. */
export function groupDue<T extends DueItem>(items: readonly T[]): Map<Ymd, T[]> {
  const byDay = new Map<Ymd, T[]>();
  for (const item of items) {
    const day = dayOf(item.targetDate);
    if (!day) continue;
    const list = byDay.get(day) ?? [];
    list.push(item);
    byDay.set(day, list);
  }
  return byDay;
}

/** Your work and your department's together; an item in both lists shows once. */
export function mergeWork<T extends DueItem>(mine: readonly T[], department: readonly T[]): T[] {
  const seen = new Set(mine.map((item) => item.id));
  return [...mine, ...department.filter((item) => !seen.has(item.id))];
}

/** What a key does in the month grid: the day it moves to, or null when the grid ignores the key. */
export function moveDay(ymd: Ymd, key: string, shift = false): Ymd | null {
  switch (key) {
    case "ArrowLeft":
      return addDays(ymd, -1);
    case "ArrowRight":
      return addDays(ymd, 1);
    case "ArrowUp":
      return addDays(ymd, -7);
    case "ArrowDown":
      return addDays(ymd, 7);
    case "PageUp":
      return addMonths(ymd, shift ? -12 : -1);
    case "PageDown":
      return addMonths(ymd, shift ? 12 : 1);
    case "Home":
      return weekStart(ymd);
    case "End":
      return addDays(weekStart(ymd), 6);
    default:
      return null;
  }
}

/** "Friday, 25 December 2026, Natal, 2 work items due, today" for a screen reader. */
export function dayLabel(ymd: Ymd, specials: readonly string[], due: number, isToday: boolean): string {
  const parts = [dayTitle(ymd), ...specials];
  if (due > 0) parts.push(`${due} work ${due === 1 ? "item" : "items"} due`);
  if (isToday) parts.push("today");
  return parts.join(", ");
}

/** "Next holiday: Natal, in 5 days." */
export function nextHolidayLine(name: string, ymd: Ymd, today: Ymd): string {
  const days = dayNumber(ymd) - dayNumber(today);
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `Next holiday: ${name}, ${when}.`;
}
