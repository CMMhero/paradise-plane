/**
 * Plain-language reminder times, in Indonesian and English, read as Asia/Jakarta office time.
 * Pure and clock-free (`now` is a parameter), so the web preview and the tests run the exact
 * code the server's contract documents.
 *
 * Understood: "besok 9", "tomorrow 9am", "jumat jam 14.30", "senin", "lusa", "today 3pm",
 * "9am", "jam 14.30", "14:30", "in 2 hours", "dalam 30 menit", "2 jam lagi", "sejam lagi".
 *
 * Rules that are easy to get wrong:
 * - A day without a time means 09:00.
 * - A bare hour with no am/pm or pagi/siang/sore/malam: 1 to 6 means the afternoon ("jumat jam 3"
 *   is 15:00), 7 to 23 is read as written.
 * - A time with no day means the next time that clock reads: later today, else tomorrow.
 * - A weekday means its next occurrence. Today's weekday is today only while the time is still
 *   ahead; otherwise it is next week. "next monday" and "senin depan" are never today.
 * - Explicit "today" with a time that has passed is refused (`past`), not moved to tomorrow.
 * - "minggu depan", "pekan depan" and "next week" are Monday of next week (09:00 unless a time is
 *   given). "akhir minggu", "akhir pekan" and "weekend" are Saturday: today if still ahead.
 * - A bare number ("PO 6") is never a time. It needs "jam", "at", a colon or am/pm.
 */

const JAKARTA_OFFSET_MS = 7 * 60 * 60_000;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MAX_AHEAD_MS = 366 * DAY_MS;
const DEFAULT_HOUR = 9;

export type WhenFailure = "unrecognised" | "past";
export type WhenParse = { ok: true; due: Date } | { ok: false; reason: WhenFailure };

const WEEKDAYS: Record<string, number> = {
  minggu: 0,
  sunday: 0,
  senin: 1,
  monday: 1,
  selasa: 2,
  tuesday: 2,
  rabu: 3,
  wednesday: 3,
  kamis: 4,
  thursday: 4,
  jumat: 5,
  friday: 5,
  sabtu: 6,
  saturday: 6,
};

const DAY_PHRASE = new RegExp(
  `(?:^|\\s)(hari ini|today|besok|tomorrow|lusa|minggu depan|pekan depan|next week|akhir minggu|akhir pekan|(?:this )?weekend|end of (?:the )?week|(?:(next|hari)\\s+)?(${Object.keys(WEEKDAYS).join("|")})(\\s+depan)?)(?=\\s|$)`,
);
const NEXT_WEEK = new Set(["minggu depan", "pekan depan", "next week"]);
const WEEKEND = new Set(["akhir minggu", "akhir pekan", "weekend", "this weekend", "end of week", "end of the week"]);
const TIME_PHRASE = /^(?:(jam|pukul|at|@)\s*)?(\d{1,2})(?:([:.])(\d{2}))?\s*(am|pm|pagi|siang|sore|malam)?$/;
const RELATIVE_UNITS: Record<string, number> = {
  minute: MINUTE_MS,
  minutes: MINUTE_MS,
  min: MINUTE_MS,
  mins: MINUTE_MS,
  m: MINUTE_MS,
  menit: MINUTE_MS,
  hour: 60 * MINUTE_MS,
  hours: 60 * MINUTE_MS,
  hr: 60 * MINUTE_MS,
  hrs: 60 * MINUTE_MS,
  h: 60 * MINUTE_MS,
  jam: 60 * MINUTE_MS,
  day: DAY_MS,
  days: DAY_MS,
  d: DAY_MS,
  hari: DAY_MS,
  week: 7 * DAY_MS,
  weeks: 7 * DAY_MS,
  w: 7 * DAY_MS,
  minggu: 7 * DAY_MS,
};
const UNIT = Object.keys(RELATIVE_UNITS).join("|");
const RELATIVE_COUNTED = new RegExp(
  `^(?:(?:in|dalam)\\s+(\\d{1,4})\\s*(${UNIT})(?:\\s+lagi)?|(\\d{1,4})\\s*(${UNIT})\\s+lagi)$`,
);
const RELATIVE_NAMED: Record<string, number> = {
  "an hour": 60 * MINUTE_MS,
  "in an hour": 60 * MINUTE_MS,
  "half an hour": 30 * MINUTE_MS,
  "in half an hour": 30 * MINUTE_MS,
  sejam: 60 * MINUTE_MS,
  "sejam lagi": 60 * MINUTE_MS,
  "setengah jam": 30 * MINUTE_MS,
  "setengah jam lagi": 30 * MINUTE_MS,
};

const fail = (reason: WhenFailure): WhenParse => ({ ok: false, reason });
const unrecognised = fail("unrecognised");

type JakartaDay = { year: number; month: number; day: number; weekday: number };

function jakartaToday(now: Date): JakartaDay {
  const shifted = new Date(now.getTime() + JAKARTA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

/** The instant of `hour:minute` Jakarta time, `dayOffset` days after `today`. Hour 24 is the end of that day. */
function jakartaInstant(today: JakartaDay, dayOffset: number, hour: number, minute: number): Date {
  return new Date(Date.UTC(today.year, today.month, today.day + dayOffset, hour, minute) - JAKARTA_OFFSET_MS);
}

type Clock = { hour: number; minute: number };

/** `null` when `text` is not a time of day. `anchored` is false for a bare number ("9"), which cannot stand alone. */
function parseClock(text: string): (Clock & { anchored: boolean }) | null {
  const match = TIME_PHRASE.exec(text);
  if (!match) return null;
  const [, prefix, hourText, separator, minuteText, marker] = match;
  let hour = Number(hourText);
  const minute = minuteText === undefined ? 0 : Number(minuteText);
  if (minute > 59) return null;
  const anchored = prefix !== undefined || marker !== undefined || separator === ":";
  switch (marker) {
    case "am":
    case "pagi":
      if (hour < 1 || hour > 12) return null;
      hour = hour === 12 ? 0 : hour;
      break;
    case "pm":
      if (hour < 1 || hour > 12) return null;
      hour = hour < 12 ? hour + 12 : hour;
      break;
    case "siang":
      if (hour < 1 || hour > 12) return null;
      hour = hour <= 4 ? hour + 12 : hour;
      break;
    case "sore":
      if (hour < 1 || hour > 12) return null;
      hour = hour < 12 ? hour + 12 : hour;
      break;
    case "malam":
      if (hour < 1 || hour > 12) return null;
      hour = hour === 12 ? 24 : hour < 6 ? hour : hour + 12;
      break;
    default:
      if (hour > 23) return null;
      if (hour >= 1 && hour <= 6) hour += 12;
  }
  return { hour, minute, anchored };
}

function normalise(phrase: string): string {
  return phrase
    .toLowerCase()
    .replace(/[,!?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Read `phrase` as a whole time expression. Use `extractReminder` for free text with a time in it. */
export function parseWhen(phrase: string, now: Date): WhenParse {
  const text = normalise(phrase);
  if (!text) return unrecognised;

  const relative = RELATIVE_COUNTED.exec(text);
  const amount = relative?.[1] ?? relative?.[3];
  const unit = relative?.[2] ?? relative?.[4];
  const span =
    amount !== undefined && unit !== undefined ? Number(amount) * (RELATIVE_UNITS[unit] ?? 0) : RELATIVE_NAMED[text];
  if (span !== undefined) {
    if (span <= 0 || span > MAX_AHEAD_MS) return unrecognised;
    return { ok: true, due: new Date(now.getTime() + span) };
  }

  const today = jakartaToday(now);
  const dayMatch = DAY_PHRASE.exec(text);
  const rest = dayMatch ? normalise(text.replace(DAY_PHRASE, " ")) : text;
  const clockText = rest.replace(/^(?:on|pada|at)\s+(?=\d)/, "");
  const clock = clockText === "" ? null : (parseClock(rest) ?? parseClock(clockText));
  if (clockText !== "" && !clock) return unrecognised;
  if (!dayMatch && !clock?.anchored) return unrecognised;
  const { hour, minute } = clock ?? { hour: DEFAULT_HOUR, minute: 0 };

  if (!dayMatch) {
    const due = jakartaInstant(today, 0, hour, minute);
    return { ok: true, due: due.getTime() > now.getTime() ? due : jakartaInstant(today, 1, hour, minute) };
  }

  const word = dayMatch[1] ?? "";
  const weekday = dayMatch[3] === undefined ? undefined : WEEKDAYS[dayMatch[3]];
  let offset: number;
  if (weekday !== undefined) {
    const forceNext = dayMatch[2] === "next" || dayMatch[4] !== undefined;
    offset = (weekday - today.weekday + 7) % 7;
    if (offset === 0 && (forceNext || jakartaInstant(today, 0, hour, minute).getTime() <= now.getTime())) offset = 7;
  } else if (NEXT_WEEK.has(word)) {
    // Weeks run Monday to Sunday: "next week" is the coming Monday, never today.
    offset = (1 - today.weekday + 7) % 7 || 7;
  } else if (WEEKEND.has(word)) {
    offset = (6 - today.weekday + 7) % 7;
    if (offset === 0 && jakartaInstant(today, 0, hour, minute).getTime() <= now.getTime()) offset = 7;
  } else if (word === "besok" || word === "tomorrow") offset = 1;
  else if (word === "lusa") offset = 2;
  else offset = 0;

  const due = jakartaInstant(today, offset, hour, minute);
  if (due.getTime() <= now.getTime()) return fail("past");
  if (due.getTime() - now.getTime() > MAX_AHEAD_MS) return unrecognised;
  return { ok: true, due };
}

export type ExtractedReminder = { ok: true; title: string; due: Date } | { ok: false; reason: WhenFailure };

const LONGEST_PHRASE_WORDS = 6;
const LEADING_REQUEST = /^(?:(?:ingatkan|ingetin)(?:\s+(?:saya|aku|gue))?|remind me(?:\s+to)?)\s+/i;
// The title is words joined by single spaces, so one literal space is enough and stays linear.
const TRAILING_CONNECTIVE = / (?:on|at|by|in|dalam|pada|di|pukul|jam|nanti)$/i;

function tidyTitle(words: string[]): string {
  return words.join(" ").replace(LEADING_REQUEST, "").replace(TRAILING_CONNECTIVE, "").trim();
}

/**
 * Split "Follow up PO flens 6 inch besok 9" into a title and a time. The time is the longest run of
 * words at either end of the text that reads as a time (the end wins a tie). A longest match that
 * is a passed "today" comes back `past` rather than a shorter match moving it to tomorrow. Text
 * with no time comes back `unrecognised`, so the caller can save a plain note.
 */
export function extractReminder(text: string, now: Date): ExtractedReminder {
  const words = text.trim().split(/\s+/).filter(Boolean);
  for (let length = Math.min(words.length, LONGEST_PHRASE_WORDS); length >= 1; length--) {
    for (const side of ["end", "start"] as const) {
      const phrase = side === "end" ? words.slice(words.length - length) : words.slice(0, length);
      const parsed = parseWhen(phrase.join(" "), now);
      if (parsed.ok) {
        const remaining = side === "end" ? words.slice(0, words.length - length) : words.slice(length);
        return { ok: true, title: tidyTitle(remaining), due: parsed.due };
      }
      if (parsed.reason === "past") return parsed;
    }
  }
  return { ok: false, reason: "unrecognised" };
}
