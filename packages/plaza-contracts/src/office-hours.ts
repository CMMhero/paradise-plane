/**
 * Office hours: the one place that knows when the office closes. Asia/Jakarta (WIB, UTC+7, no
 * daylight saving), Monday to Thursday 17:30, Friday 18:00, closed at the weekend.
 */

const WIB_OFFSET_MS = 7 * 3_600_000;
const MINUTE_MS = 60_000;

/** Closing time as `HH:MM` for the Jakarta weekday (0 = Sunday). `null` when the office is shut. */
const CLOSE_BY_WEEKDAY: readonly (string | null)[] = [null, "17:30", "17:30", "17:30", "17:30", "18:00", null];

/** The Jakarta wall clock of an instant, read from a UTC-shifted date. */
function wib(date: Date) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    weekday: shifted.getUTCDay(),
    minuteOfDay: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    /** Milliseconds since Jakarta midnight, to take the seconds into account. */
    msOfDay: shifted.getTime() % 86_400_000,
  };
}

/** `HH:MM` the office closes on the Jakarta day of `date`; `null` on Saturday and Sunday. */
export function officeClose(date: Date): string | null {
  return CLOSE_BY_WEEKDAY[wib(date).weekday] ?? null;
}

const toMinutes = (clock: string) => {
  const [h, m] = clock.split(":").map(Number);
  return h! * 60 + m!;
};

export type CutoffState =
  | { state: "open"; minutesLeft: number; closeAt: string }
  | { state: "closed"; closeAt: string }
  | { state: "weekend" };

/**
 * Where "now" stands against a daily cut-off. `until` is a fixed `HH:MM` or `"office"`, which
 * follows `officeClose`. Rounds up, so the last partial minute still shows `00:01`, not "Done".
 */
export function cutoffState(until: string, now: Date): CutoffState {
  const closeAt = until === "office" ? officeClose(now) : until;
  if (closeAt === null) return { state: "weekend" };
  const left = (toMinutes(closeAt) * MINUTE_MS - wib(now).msOfDay) / MINUTE_MS;
  return left > 0 ? { state: "open", minutesLeft: Math.ceil(left), closeAt } : { state: "closed", closeAt };
}
