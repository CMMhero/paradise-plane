import type { OrderStatus } from "@plaza/contracts";

/** The office clock is Asia/Jakarta (WIB, UTC+7, no daylight saving). */
const OFFSET_MS = 7 * 3_600_000;
const INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** The value a `<input type="datetime-local">` shows for `date` in Jakarta time, whatever the browser's zone. */
export const toJakartaInput = (date: Date): string => new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 16);

/** ISO string with `+07:00` for an input value read as Jakarta time. Null when it is not a real date and time. */
export function fromJakartaInput(value: string): string | null {
  const match = INPUT.exec(value);
  if (!match) return null;
  const iso = `${value}:00+07:00`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  // Date rolls 31 Feb over to March; a round trip catches it.
  return toJakartaInput(date) === value ? iso : null;
}

/** The input value `minutes` after `base`, in Jakarta time. */
export const addMinutesInput = (base: Date, minutes: number): string =>
  toJakartaInput(new Date(base.getTime() + minutes * 60_000));

/** "12 min left", "1 h 05 min left", "2 d 3 h left". At or past the cutoff: "Cutoff passed". */
export function describeCountdown(msLeft: number): string {
  if (msLeft <= 0) return "Cutoff passed";
  const minutes = Math.floor(msLeft / 60_000);
  if (minutes < 1) return "Less than a minute left";
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours} h left` : `${hours} h ${String(rest).padStart(2, "0")} min left`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0 ? `${days} d left` : `${days} d ${restHours} h left`;
}

export type EffectiveStatus = OrderStatus;

/** A cutoff in the past counts as closed even before the server's sweep marks it. */
export function effectiveStatus(status: OrderStatus, cutoffAt: string, now: Date): EffectiveStatus {
  return status === "open" && Date.parse(cutoffAt) <= now.getTime() ? "closed" : status;
}
