/*
 * Shared plumbing for the Collection filters: text normalising, URL query params and localStorage.
 * Pure helpers with no React, so the round trip is unit tested (filter-state.test.ts).
 */

/** Lower-case and strip diacritics, so "Café" finds "cafe" and the other way round. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** `["a","b"]` <-> `a,b`. Empty segments are dropped, and only values in `allowed` survive when it is given. */
export function parseList<T extends string>(value: string | null | undefined, allowed?: readonly T[]): T[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const part of value.split(",")) {
    const item = part.trim();
    if (!item || seen.has(item) || (allowed && !allowed.includes(item as T))) continue;
    seen.add(item);
    out.push(item as T);
  }
  return out;
}
export const joinList = (values: readonly string[]): string | undefined =>
  values.length ? values.join(",") : undefined;

/** `owned=1` owned only, `owned=0` not owned only, absent or anything else: all. */
export type OwnedMode = "all" | "owned" | "missing";
export const ownedFromParam = (value: string | null): OwnedMode =>
  value === "1" ? "owned" : value === "0" ? "missing" : "all";
export const ownedToParam = (mode: OwnedMode): string | undefined =>
  mode === "owned" ? "1" : mode === "missing" ? "0" : undefined;

/** Writes `entries` onto a copy of `current`: keys in `managed` are dropped first, then set when a value is given. */
export function mergeParams(
  current: URLSearchParams,
  managed: readonly string[],
  entries: Record<string, string | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const key of managed) next.delete(key);
  for (const [key, value] of Object.entries(entries)) if (value !== undefined && value !== "") next.set(key, value);
  return next;
}

/** True when any of `keys` is present, so a shared link wins over what was stored. */
export const hasAnyParam = (params: URLSearchParams, keys: readonly string[]): boolean =>
  keys.some((key) => params.has(key));

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The browser's localStorage, or null where it is missing or throws (private window, blocked site data). */
export function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const storageKey = (section: string) => `plaza.collection.filter.${section}`;

export function readStored(storage: StorageLike | null, section: string): unknown {
  try {
    const raw = storage?.getItem(storageKey(section));
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

export function writeStored(storage: StorageLike | null, section: string, value: object | null): void {
  try {
    if (value === null) storage?.removeItem(storageKey(section));
    else storage?.setItem(storageKey(section), JSON.stringify(value));
  } catch {
    // Storage is a convenience; a full or blocked store changes nothing on screen.
  }
}

/** Reads a JSON value into a typed object field by field, so a stale or hand-edited entry cannot break the page. */
export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
export const asString = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);
export const asStringList = <T extends string>(value: unknown, allowed?: readonly T[]): T[] =>
  Array.isArray(value)
    ? value.filter((item): item is T => typeof item === "string" && (!allowed || allowed.includes(item as T)))
    : [];

/** Every query key any section's filter uses; the hub clears them when you switch tabs. */
export const ALL_FILTER_KEYS = [
  "q",
  "owned",
  "rarity",
  "finish",
  "col",
  "series",
  "dup",
  "new",
  "sort",
  "cat",
  "tier",
] as const;
