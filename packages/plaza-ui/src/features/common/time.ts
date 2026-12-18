const TZ = "Asia/Jakarta";
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
const dayKey = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });
const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });

/** `HH:mm` in Jakarta. */
export const clockText = (date: Date) => clock.format(date);

/** "Today 14:30", "Tomorrow 09:00", "Mon 21 Dec 08:00", all in Asia/Jakarta. */
export function describeDue(due: Date, now: Date): string {
  const days = Math.round((Date.parse(dayKey.format(due)) - Date.parse(dayKey.format(now))) / 86_400_000);
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : dayLabel.format(due);
  return `${day} ${clockText(due)}`;
}

/** `25:00` style countdown. */
export function mmss(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

const fullDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: TZ,
});

/** "Sat 19 Dec", in Asia/Jakarta. Always names the weekday, so "besok" is unmistakable. */
export const fullDate = (date: Date) => fullDay.format(date);

/** "Sat 19 Dec 09:00" for a reminder preview, shown in bold. */
export const fullDue = (due: Date) => `${fullDate(due)} ${clockText(due)}`;

/** "today", "tomorrow" or null, for the word shown next to the full date. */
export function relativeDay(due: Date, now: Date): "today" | "tomorrow" | null {
  const days = Math.round((Date.parse(dayKey.format(due)) - Date.parse(dayKey.format(now))) / 86_400_000);
  return days === 0 ? "today" : days === 1 ? "tomorrow" : null;
}
