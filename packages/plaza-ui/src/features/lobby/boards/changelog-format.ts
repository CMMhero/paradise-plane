import type { HostChangeType, HostRelease } from "../../../host-lobby-tools";

/**
 * The pure parts of the "What's new" screen and panel: which lines a release shows first, how its
 * lines group by type, and the "new" mark that stays until the person has seen the current version.
 * The painter (board-draw.ts) and the panel (changelog-panel.tsx) both read these.
 */

/** The order lines are grouped in: what is new first. */
export const CHANGE_ORDER: readonly HostChangeType[] = ["Added", "Changed", "Fixed"];

export const CHANGE_LABEL: Record<HostChangeType, string> = { Added: "New", Changed: "Changed", Fixed: "Fixed" };

/** A release's lines grouped by type in `CHANGE_ORDER`, empty groups left out. */
export function groupEntries(release: HostRelease): { type: HostChangeType; lines: string[] }[] {
  return CHANGE_ORDER.map((type) => ({
    type,
    lines: release.entries.filter((entry) => entry.type === type).map((entry) => entry.text),
  })).filter((group) => group.lines.length > 0);
}

/** The first `count` lines of a release, new things before changes before fixes. */
export function topLines(release: HostRelease, count: number): string[] {
  return groupEntries(release)
    .flatMap((group) => group.lines)
    .slice(0, Math.max(0, count));
}

/** The release's day as "24 Dec", for the small wall screen; empty when the date cannot be read. */
export function releaseDay(release: HostRelease): string {
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(release.date);
  if (!date) return "";
  const when = new Date(Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])));
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(when);
}

/** `2.46.0` with its date, "2.46.0 · 24 Dec 2026", or just the version when the date is unknown. */
export function releaseTitle(release: HostRelease): string {
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(release.date);
  if (!date) return release.date ? `${release.version} · ${release.date}` : release.version;
  const when = new Date(Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])));
  const label = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${release.version} · ${label.format(when)}`;
}

/** How many more releases one "Older releases" press asks for. */
export const RELEASES_PAGE = 5;

/** The newest release is unseen: there is one, and it is not the version the person last saw. */
export const isUnseen = (latest: string | null | undefined, seen: string | null): boolean =>
  !!latest && latest !== seen;

/**
 * How many of the listed releases (newest first) are newer than the one last seen: those before it
 * in the list. A person who never opened the notes, or whose last version is not in the list,
 * gets one: the current release, not the whole history.
 */
export function unseenCount(versions: readonly string[], seen: string | null): number {
  if (versions.length === 0) return 0;
  const at = seen === null ? -1 : versions.indexOf(seen);
  return at < 0 ? 1 : at;
}

/** Where the last seen version is kept, per person (the board feed's account). */
export const seenKey = (account: string) => `plaza:changelog-seen:${account}`;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const browserStorage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

/**
 * The last version this person opened the notes for, kept in this browser only. Reads and writes
 * never throw (private windows, blocked storage): then the mark stays until the tab closes.
 */
export function createSeenStore(storage: Storage | null = browserStorage()) {
  /** What was read or written, misses included: the painter asks every frame, storage only once. */
  const known = new Map<string, string | null>();
  const listeners = new Set<() => void>();
  const read = (account: string | null): string | null => {
    if (!account) return null;
    if (!known.has(account)) {
      let value: string | null = null;
      try {
        value = storage?.getItem(seenKey(account)) ?? null;
      } catch {
        // Blocked storage: nothing was seen yet.
      }
      known.set(account, value);
    }
    return known.get(account) ?? null;
  };
  return {
    read,
    mark(account: string | null, version: string) {
      if (!account || read(account) === version) return;
      known.set(account, version);
      try {
        storage?.setItem(seenKey(account), version);
      } catch {
        // Kept in memory for this tab.
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const changelogSeen = createSeenStore();
