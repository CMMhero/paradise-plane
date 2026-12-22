import { TIER_LABEL } from "@plaza/contracts";
import { useMemo } from "react";
import { RARITY_INFO, RARITY_ORDER } from "../../components/cards/card-model";
import { ChipGroup, FilterBar, SortSelect, type ChipOption } from "./filter-toolbar";
import {
  activeItemCount,
  DEFAULT_ITEM_FILTER,
  filterItems,
  ITEM_PARAM_KEYS,
  ITEM_SORT_LABEL,
  ITEM_SORTS,
  itemFilterFromParams,
  itemFilterFromStored,
  itemFilterToSearch,
  type ItemFilter,
  type ItemMeta,
} from "./item-filter";
import { fieldTitle } from "./style-labels";
import { useFilterState, type FilterCodec } from "./use-filter-state";

const ITEM_CODEC: FilterCodec<ItemFilter> = {
  defaults: DEFAULT_ITEM_FILTER,
  keys: ITEM_PARAM_KEYS,
  fromParams: itemFilterFromParams,
  toSearch: itemFilterToSearch,
  fromStored: itemFilterFromStored,
  count: activeItemCount,
};

const RARITY_OPTIONS: readonly ChipOption<(typeof RARITY_ORDER)[number]>[] = RARITY_ORDER.map((r) => ({
  value: r,
  label: RARITY_INFO[r].label,
  color: RARITY_INFO[r].color,
}));
const SORT_OPTIONS: readonly ChipOption<ItemFilter["sort"]>[] = ITEM_SORTS.map((s) => ({
  value: s,
  label: ITEM_SORT_LABEL[s],
}));
/** Tier chips name the pipe schedules, as the tiers themselves do (a step is the best tier earned). */
export const TIER_OPTIONS: readonly ChipOption<string>[] = [
  { value: "0", label: "Not started" },
  { value: "1", label: TIER_LABEL(40) },
  { value: "2", label: TIER_LABEL(80) },
  { value: "3", label: TIER_LABEL(160) },
];

type ItemFilterOptions<T> = {
  /** Storage key and the toolbar's name: `profile`, `character`, `awards`. */
  section: string;
  label: string;
  items: readonly T[];
  metaOf: (item: T) => ItemMeta;
  tiers?: boolean;
  categoryLabel?: string;
  /** Names a category chip; defaults to the field title. */
  categoryName?: (value: string) => string;
  /** Awards: a "Pinned (n/max)" chip that keeps only what `metaOf` marks pinned. */
  pins?: { count: number; max: number };
};

/**
 * A section's search + filter toolbar and its result: `bar` is the toolbar, `shown` the items already filtered and
 * sorted, `empty` true when a filter leaves nothing of a non-empty list, `key` changes with every applied filter (a
 * book opens at its first page again). Rarity chips appear when the items have a rarity, a category row when they
 * have categories, and tier chips for achievements.
 */
export function useItemFilter<T>({
  section,
  label,
  items,
  metaOf,
  tiers = false,
  categoryLabel = "Category",
  categoryName = fieldTitle,
  pins,
}: ItemFilterOptions<T>) {
  const { filter, applied, patch, reset, active, pending } = useFilterState(section, ITEM_CODEC);
  const result = useMemo(() => filterItems(items, metaOf, applied), [items, metaOf, applied]);
  const { hasRarity, categories } = useMemo(() => {
    const seen = new Set<string>();
    let rarity = false;
    for (const item of items) {
      const meta = metaOf(item);
      if (meta.rarity) rarity = true;
      if (meta.category) seen.add(meta.category);
    }
    return {
      hasRarity: rarity,
      categories: [...seen].map((value) => ({ value, label: categoryName(value) })) as ChipOption<string>[],
    };
  }, [items, metaOf, categoryName]);
  const bar = (
    <FilterBar
      label={label}
      text={filter.q}
      onText={(q) => patch({ q })}
      owned={filter.owned}
      onOwned={(owned) => patch({ owned })}
      active={active}
      onReset={reset}
      summary={
        pending
          ? "Searching..."
          : `Showing ${result.shown} of ${result.total}, ${result.owned} ${tiers ? "earned" : "owned"}`
      }
      sort={<SortSelect value={filter.sort} onChange={(sort) => patch({ sort })} options={SORT_OPTIONS} />}
    >
      {hasRarity && (
        <ChipGroup
          label="Rarity"
          options={RARITY_OPTIONS}
          selected={filter.rarity}
          onChange={(rarity) => patch({ rarity })}
        />
      )}
      {tiers && (
        <ChipGroup label="Tier" options={TIER_OPTIONS} selected={filter.tier} onChange={(tier) => patch({ tier })} />
      )}
      {pins && (
        <ChipGroup
          label="Profile"
          options={[{ value: "pinned", label: `Pinned (${pins.count}/${pins.max})` }]}
          selected={filter.pinned ? ["pinned"] : []}
          onChange={(next) => patch({ pinned: next.length > 0 })}
        />
      )}
      {categories.length > 1 && (
        <ChipGroup
          label={categoryLabel}
          options={categories}
          selected={filter.category}
          onChange={(category) => patch({ category })}
        />
      )}
    </FilterBar>
  );
  return {
    bar,
    shown: result.items,
    empty: result.shown === 0 && result.total > 0,
    filtering: active > 0,
    reset,
    key: JSON.stringify(applied),
  };
}
