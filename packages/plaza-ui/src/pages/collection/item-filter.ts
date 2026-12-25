import type { Achievement } from "@plaza/contracts";
import { RARITY_INFO, RARITY_ORDER, type Rarity } from "../../components/cards/card-model";
import type { ViewItem } from "./collection-model";
import {
  asRecord,
  asString,
  asStringList,
  joinList,
  mergeParams,
  normalizeText,
  ownedFromParam,
  ownedToParam,
  parseList,
  type OwnedMode,
} from "./filter-state";

/** Filters for the non-card sections (lobby look, borders, name styles, card styles, backgrounds, achievements). */

export const ITEM_SORTS = ["default", "name", "rarity", "owned", "recent"] as const;
export type ItemSort = (typeof ITEM_SORTS)[number];
export const ITEM_SORT_LABEL: Record<ItemSort, string> = {
  default: "Default order",
  name: "Name A to Z",
  rarity: "Rarity, rarest first",
  owned: "Unlocked first",
  recent: "Recently unlocked",
};

export type ItemFilter = {
  q: string;
  owned: OwnedMode;
  rarity: Rarity[];
  /** Lobby look field, or achievement group. */
  category: string[];
  /** Achievements: the best tier earned as a step (`0` none, `1` SCH 40, `2` SCH 80, `3` SCH 160). */
  tier: string[];
  /** Awards: only what is pinned to the profile. */
  pinned: boolean;
  sort: ItemSort;
};

export const DEFAULT_ITEM_FILTER: ItemFilter = {
  q: "",
  owned: "all",
  rarity: [],
  category: [],
  tier: [],
  pinned: false,
  sort: "default",
};

/** What the filter needs to know about any item, whatever section it comes from. */
export type ItemMeta = {
  name: string;
  /** More searchable words: requirement, description, season labels. */
  text: string;
  rarity: Rarity | null;
  owned: boolean;
  category: string | null;
  tier: number | null;
  /** When the person got it (ms since epoch), for "Recently unlocked"; null or missing when not known. */
  unlockedAt?: number | null;
  /** Pinned to the profile (Awards only). */
  pinned?: boolean;
};

/** A badge tier as a filter step: SCH 40 is 1, SCH 80 is 2, SCH 160 is 3. */
export const TIER_STEP: Record<number, number> = { 40: 1, 80: 2, 160: 3 };

/** An ISO time as ms, or null (missing, null or unreadable). */
export const timeOf = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
};

/** The first tier an achievement was awarded, as ISO, or null. */
export const firstAwardOf = (a: Pick<Achievement, "tiers">): string | null => {
  let first: string | null = null;
  for (const t of a.tiers)
    if (t.awarded_at !== null && (first === null || (timeOf(t.awarded_at) ?? 0) < (timeOf(first) ?? 0)))
      first = t.awarded_at;
  return first;
};

export const viewItemMeta = (item: ViewItem): ItemMeta => ({
  name: item.name,
  text: [
    item.requirement,
    item.field ?? "",
    item.seasons.map((s) => s.label).join(" "),
    item.animated ? "animated" : "",
  ].join(" "),
  rarity: item.rarity,
  owned: item.owned,
  category: item.field ?? null,
  tier: null,
  unlockedAt: item.owned ? timeOf(item.unlocked_at) : null,
});

/**
 * The tier chip an achievement answers to: its best earned tier as a step (a one-off SCH 160 is 3), 0 when none is
 * earned. Tier numbers outside the schedule fall back to how many tiers are earned.
 */
const bestStep = (a: Pick<Achievement, "tiers">): number => {
  const held = a.tiers.filter((t) => t.awarded_at !== null);
  if (held.length === 0) return 0;
  const best = Math.max(...held.map((t) => t.tier));
  return TIER_STEP[best] ?? held.length;
};

export const achievementMeta =
  (held: (a: Achievement) => boolean) =>
  (a: Achievement): ItemMeta => ({
    name: a.name,
    text: `${a.description} ${a.unit} ${a.group}`,
    rarity: null,
    owned: held(a),
    category: a.group,
    tier: bestStep(a),
    unlockedAt: timeOf(firstAwardOf(a)),
  });

export function activeItemCount(filter: ItemFilter): number {
  return (
    (filter.q.trim() ? 1 : 0) +
    (filter.owned !== "all" ? 1 : 0) +
    (filter.rarity.length ? 1 : 0) +
    (filter.category.length ? 1 : 0) +
    (filter.tier.length ? 1 : 0) +
    (filter.pinned ? 1 : 0) +
    (filter.sort !== "default" ? 1 : 0)
  );
}

export type ItemResult<T> = { items: T[]; total: number; shown: number; owned: number };

/** Filters and sorts `items`, keeping the original order for ties (so "default" is the section's own order). */
export function filterItems<T>(items: readonly T[], metaOf: (item: T) => ItemMeta, filter: ItemFilter): ItemResult<T> {
  const tokens = normalizeText(filter.q).split(" ").filter(Boolean);
  const rarity = new Set<string>(filter.rarity);
  const category = new Set(filter.category);
  const tier = new Set(filter.tier);
  const rows = items.map((item, index) => ({ item, index, meta: metaOf(item) }));
  const kept = rows.filter(({ meta }) => {
    if (filter.owned === "owned" && !meta.owned) return false;
    if (filter.owned === "missing" && meta.owned) return false;
    if (rarity.size && !(meta.rarity && rarity.has(meta.rarity))) return false;
    if (category.size && !(meta.category && category.has(meta.category))) return false;
    if (tier.size && !(meta.tier !== null && tier.has(String(meta.tier)))) return false;
    if (filter.pinned && !meta.pinned) return false;
    if (tokens.length) {
      const text = normalizeText(`${meta.name} ${meta.text} ${meta.rarity ? RARITY_INFO[meta.rarity].label : ""}`);
      for (const token of tokens) if (!text.includes(token)) return false;
    }
    return true;
  });
  const rank = (r: Rarity | null) => (r ? RARITY_ORDER.indexOf(r) : -1);
  const compare: Record<ItemSort, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    default: (a, b) => a.index - b.index,
    name: (a, b) => a.meta.name.localeCompare(b.meta.name, "en", { sensitivity: "base" }) || a.index - b.index,
    rarity: (a, b) => rank(b.meta.rarity) - rank(a.meta.rarity) || a.index - b.index,
    owned: (a, b) => Number(b.meta.owned) - Number(a.meta.owned) || a.index - b.index,
    // Newest first; owned without a date next, then the rest, each in the section's own order.
    recent: (a, b) =>
      (b.meta.unlockedAt ?? -Infinity) - (a.meta.unlockedAt ?? -Infinity) ||
      Number(b.meta.owned) - Number(a.meta.owned) ||
      a.index - b.index,
  };
  kept.sort(compare[filter.sort]);
  return {
    items: kept.map((row) => row.item),
    total: items.length,
    shown: kept.length,
    owned: rows.reduce((n, row) => n + (row.meta.owned ? 1 : 0), 0),
  };
}

/** `category` is read (an old long name for `cat`) and cleared on the next write, never written. */
export const ITEM_PARAM_KEYS = ["q", "owned", "rarity", "cat", "category", "tier", "pinned", "sort"] as const;

export const itemFilterToParams = (f: ItemFilter): Record<string, string | undefined> => ({
  q: f.q.trim() || undefined,
  owned: ownedToParam(f.owned),
  rarity: joinList(f.rarity),
  cat: joinList(f.category),
  category: undefined,
  tier: joinList(f.tier),
  pinned: f.pinned ? "1" : undefined,
  sort: f.sort === "default" ? undefined : f.sort,
});

export const itemFilterToSearch = (f: ItemFilter, current = new URLSearchParams()): URLSearchParams =>
  mergeParams(current, ITEM_PARAM_KEYS, itemFilterToParams(f));

/**
 * Category values that no longer exist. Awards had a "badges" kind until badges and achievements became one list
 * (2.41.2): an old link or saved filter with it lands on the earned achievements instead of an empty book.
 */
const LEGACY_CATEGORIES = new Set(["badges"]);

/** Drops retired categories; a filter that asked for badges asks for what is earned instead. */
export function migrateItemFilter(filter: ItemFilter): ItemFilter {
  if (!filter.category.some((value) => LEGACY_CATEGORIES.has(value))) return filter;
  return {
    ...filter,
    category: filter.category.filter((value) => !LEGACY_CATEGORIES.has(value)),
    owned: filter.owned === "all" ? "owned" : filter.owned,
  };
}

export function itemFilterFromParams(params: URLSearchParams): ItemFilter {
  const sort = params.get("sort") as ItemSort | null;
  return migrateItemFilter({
    q: params.get("q")?.slice(0, 80) ?? "",
    owned: ownedFromParam(params.get("owned")),
    rarity: parseList(params.get("rarity"), RARITY_ORDER),
    // `category` is the long name some old links used for `cat`.
    category: parseList(params.get("cat") ?? params.get("category")),
    tier: parseList(params.get("tier"), ["0", "1", "2", "3"] as const),
    pinned: params.get("pinned") === "1",
    sort: sort && ITEM_SORTS.includes(sort) ? sort : "default",
  });
}

export function itemFilterFromStored(value: unknown): ItemFilter {
  const raw = asRecord(value);
  const sort = asString(raw.sort) as ItemSort;
  return migrateItemFilter({
    q: asString(raw.q).slice(0, 80),
    // Never remembered: the page opens on everything, locked items too. A link may still ask for one or the other.
    owned: "all",
    rarity: asStringList(raw.rarity, RARITY_ORDER),
    category: asStringList(raw.category),
    tier: asStringList(raw.tier, ["0", "1", "2", "3"] as const),
    pinned: raw.pinned === true,
    sort: ITEM_SORTS.includes(sort) ? sort : "default",
  });
}
