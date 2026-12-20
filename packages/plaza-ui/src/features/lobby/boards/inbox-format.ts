import type { HostInboxFilter, HostInboxItem } from "../../../host-lobby-tools";

/** The filters of the Inbox panel, in the order they are shown. */
export const INBOX_FILTERS: readonly { id: HostInboxFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "mentions", label: "Mentions" },
  { id: "assigned", label: "Assigned" },
];

/** Unread first, then newest first; the host's order is kept for equal times. Does not change `items`. */
export function sortInbox(items: readonly HostInboxItem[]): HostInboxItem[] {
  return items
    .map((item, index) => ({ item, index, at: Date.parse(item.at) || 0 }))
    .sort((a, b) => Number(a.item.read) - Number(b.item.read) || b.at - a.at || a.index - b.index)
    .map(({ item }) => item);
}

/** `99+` for a badge: nothing under 1, a number up to 99. */
export function badgeLabel(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  return count > 99 ? "99+" : String(Math.floor(count));
}

/** Initials for an avatar without a picture: `Ana Budi` gives `AB`. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words[0]!.charAt(0) + (words.length > 1 ? words[words.length - 1]!.charAt(0) : "")).toUpperCase();
}

/** When a snoozed item comes back: later today (3 hours on) or tomorrow 09:00 in the browser's time. */
export function snoozeUntil(choice: "later" | "tomorrow", now: number): string {
  if (choice === "later") return new Date(now + 3 * 3_600_000).toISOString();
  const day = new Date(now);
  day.setDate(day.getDate() + 1);
  day.setHours(9, 0, 0, 0);
  return day.toISOString();
}
