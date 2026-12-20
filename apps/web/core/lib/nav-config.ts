/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bilah bawah yang bisa diatur + menu favorit
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * Per-person navigation choices: which destinations sit in the mobile bottom bar (and in what
 * order) and which menus are starred as "favorite menus". Kept apart from the work-item
 * Favorites feature (projects, pages, views starred in the sidebar), which is server-side.
 *
 * Stored PER DEVICE in localStorage. Everything that touches storage goes through `loadNavConfig`
 * / `saveNavConfig`, so moving this to a server-side preference later only changes those two.
 * Not part of the Tampilan registry on purpose: that registry is mirrored into a Plaza contract.
 */

/** Destinations shown in the bar before the fixed "More" slot (5 slots in all). */
export const NAV_BAR_MAX_SLOTS = 4;

export const NAV_CONFIG_STORAGE_KEY = "paradise_nav_config";

/** Key of the work-item Favorites sheet: a bar destination, but not a page. */
export const STARRED_SHEET_KEY = "starred";

/** Plaza areas use `plaza:<path>` keys, e.g. `plaza:/games`. */
export const plazaNavKey = (path: string) => `plaza:${path}`;

export type TNavConfig = {
  /** Keys in bar order; `null` = the default bar. */
  bar: string[] | null;
  /** Starred menu keys, in the order they were starred. */
  favorites: string[];
};

export const DEFAULT_NAV_CONFIG: TNavConfig = { bar: null, favorites: [] };

/**
 * The default bar, one entry per slot. A slot with several candidates takes the first one the
 * person can open: approvers get Approvals, everyone else gets Notifications (the old fixed bar).
 */
const DEFAULT_BAR_SLOTS: readonly (readonly string[])[] = [
  ["home"],
  ["chat"],
  ["persetujuan", "inbox"],
  [STARRED_SHEET_KEY],
];

export const defaultBar = (available: readonly string[]): string[] => {
  const result: string[] = [];
  for (const slot of DEFAULT_BAR_SLOTS) {
    const pick = slot.find((key) => available.includes(key) && !result.includes(key));
    if (pick) result.push(pick);
  }
  return result.slice(0, NAV_BAR_MAX_SLOTS);
};

const uniqueStrings = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const item of value) if (typeof item === "string" && item && !out.includes(item)) out.push(item);
  return out;
};

/** Reads a stored value. Anything unreadable falls back to the default, never throws. */
export const parseNavConfig = (raw: string | null | undefined): TNavConfig => {
  if (!raw) return DEFAULT_NAV_CONFIG;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return DEFAULT_NAV_CONFIG;
    const record = parsed as Record<string, unknown>;
    const bar = record.bar === null ? null : (uniqueStrings(record.bar) ?? null);
    return { bar, favorites: uniqueStrings(record.favorites) ?? [] };
  } catch {
    return DEFAULT_NAV_CONFIG;
  }
};

type TStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const browserStorage = (): TStorageLike | undefined => {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    // Private mode / blocked site data can throw on access.
    return undefined;
  }
};

export const loadNavConfig = (storage: TStorageLike | undefined = browserStorage()): TNavConfig => {
  try {
    return parseNavConfig(storage?.getItem(NAV_CONFIG_STORAGE_KEY));
  } catch {
    return DEFAULT_NAV_CONFIG;
  }
};

export const saveNavConfig = (config: TNavConfig, storage: TStorageLike | undefined = browserStorage()) => {
  try {
    if (config.bar === null && config.favorites.length === 0) storage?.removeItem(NAV_CONFIG_STORAGE_KEY);
    else storage?.setItem(NAV_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Quota or private mode: the choice lasts for this session only.
  }
};

/** The bar as shown: stored order (or default), minus what the person cannot open, capped. */
export const effectiveBar = (config: TNavConfig, available: readonly string[]): string[] =>
  (config.bar ?? defaultBar(available)).filter((key) => available.includes(key)).slice(0, NAV_BAR_MAX_SLOTS);

/** Adds or removes a destination from the bar. Adding to a full bar is a no-op. */
export const toggleInBar = (config: TNavConfig, key: string, available: readonly string[]): TNavConfig => {
  const bar = effectiveBar(config, available);
  if (bar.includes(key)) return { ...config, bar: bar.filter((k) => k !== key) };
  if (!available.includes(key) || bar.length >= NAV_BAR_MAX_SLOTS) return config;
  return { ...config, bar: [...bar, key] };
};

export const moveInBar = (
  config: TNavConfig,
  key: string,
  direction: "up" | "down",
  available: readonly string[]
): TNavConfig => {
  const bar = effectiveBar(config, available);
  const from = bar.indexOf(key);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= bar.length) return config;
  const next = [...bar];
  [next[from], next[to]] = [next[to], next[from]];
  return { ...config, bar: next };
};

/** Back to the default bar. Favorite menus are a separate choice and stay. */
export const resetBar = (config: TNavConfig): TNavConfig => ({ ...config, bar: null });

export const isFavoriteMenu = (config: TNavConfig, key: string) => config.favorites.includes(key);

export const toggleFavoriteMenu = (config: TNavConfig, key: string): TNavConfig => ({
  ...config,
  favorites: config.favorites.includes(key) ? config.favorites.filter((k) => k !== key) : [...config.favorites, key],
});

/** Favorite menus the person can still open, in starring order. */
export const visibleFavorites = (config: TNavConfig, available: readonly string[]) =>
  config.favorites.filter((key) => available.includes(key));

/**
 * The editor's list: bar entries first (in bar order), then favorite menus, then the rest in
 * registry order, so starred menus are the first candidates for a free slot.
 */
export const editorOrder = (config: TNavConfig, available: readonly string[]): string[] => {
  const bar = effectiveBar(config, available);
  const favorites = visibleFavorites(config, available).filter((key) => !bar.includes(key));
  const rest = available.filter((key) => !bar.includes(key) && !favorites.includes(key));
  return [...bar, ...favorites, ...rest];
};
