import { RELEASED_SERIES } from "@plaza/contracts";
import { memo, useMemo, useState } from "react";
import type { Inspected } from "../../components/cards/card-inspector";
import { FINISH_ORDER, RARITY_INFO, RARITY_ORDER } from "../../components/cards/card-model";
import { ACTIVE_CARDS, COLLECTIONS, SERIES_TOTAL } from "../../components/cards/catalog";
import { SkinButton } from "../../components/cards/skin-button";
import type { CardsMe } from "../../lib/cards-api";
import { bookSlots } from "./book-slots";
import {
  activeFilterCount,
  CARD_PARAM_KEYS,
  CARD_SORT_LABEL,
  CARD_SORTS,
  cardFilterFromParams,
  cardFilterFromStored,
  cardFilterToSearch,
  countLine,
  DEFAULT_CARD_FILTER,
  filterSlots,
  isFiltering,
  type CardFilter,
  type FilterResult,
} from "./book-filter";
import { Chip, ChipGroup, EmptyFilter, FilterBar, SortSelect, type ChipOption } from "./filter-toolbar";
import { Pocket } from "./pocket";
import { useFilterState, type FilterCodec } from "./use-filter-state";
import "./book-filters.css";

const CARD_CODEC: FilterCodec<CardFilter> = {
  defaults: DEFAULT_CARD_FILTER,
  keys: CARD_PARAM_KEYS,
  fromParams: cardFilterFromParams,
  toSearch: cardFilterToSearch,
  fromStored: cardFilterFromStored,
  count: activeFilterCount,
};

const FINISH_SHORT: Record<(typeof FINISH_ORDER)[number], string> = {
  standard: "Standard",
  foil: "Foil",
  holo: "Holo",
  special: "Special",
  rainbow: "Rainbow",
};
const RARITY_OPTIONS: readonly ChipOption<(typeof RARITY_ORDER)[number]>[] = RARITY_ORDER.map((r) => ({
  value: r,
  label: RARITY_INFO[r].label,
  color: RARITY_INFO[r].color,
}));
const FINISH_OPTIONS: readonly ChipOption<(typeof FINISH_ORDER)[number]>[] = FINISH_ORDER.map((f) => ({
  value: f,
  label: FINISH_SHORT[f],
}));
const COLLECTION_OPTIONS: readonly ChipOption<string>[] = COLLECTIONS.map((c) => ({ value: c.id, label: c.name }));
const SERIES_OPTIONS: readonly ChipOption<string>[] = RELEASED_SERIES.map((s) => ({ value: s.id, label: s.name }));
const SORT_OPTIONS: readonly ChipOption<CardFilter["sort"]>[] = CARD_SORTS.map((s) => ({
  value: s,
  label: CARD_SORT_LABEL[s],
}));

/** The Cards tab's filter state and its result over every card of every released series. */
export function useCardFilter(me: CardsMe) {
  const state = useFilterState("cards", CARD_CODEC);
  const { applied } = state;
  // A finish filter needs the empty pockets of finishes the person lacks, or "Holo, not owned" could never match.
  const wantsEmpty = applied.finish.length > 0;
  const universe = useMemo(
    () => bookSlots(ACTIVE_CARDS, me.owned, { allFinishes: wantsEmpty }),
    [me.owned, wantsEmpty],
  );
  // "New this week" is judged against the moment the book opened; it does not need to tick.
  const [now] = useState(() => Date.now());
  const result = useMemo(
    () => filterSlots(universe, applied, { now, collections: COLLECTIONS }),
    [universe, applied, now],
  );
  return { ...state, result, grid: isFiltering(applied) };
}
export type CardFilterState = ReturnType<typeof useCardFilter>;

/** Search, owned, rarity, finish, collection, series, duplicates, new and sort for the card book. */
export function CardFilterBar({ state }: { state: CardFilterState }) {
  const { filter, patch, reset, active, result, pending } = state;
  return (
    <FilterBar
      label="Cards"
      text={filter.q}
      onText={(q) => patch({ q })}
      owned={filter.owned}
      onOwned={(owned) => patch({ owned })}
      active={active}
      onReset={reset}
      summary={pending ? "Searching..." : countLine(result)}
      sort={<SortSelect value={filter.sort} onChange={(sort) => patch({ sort })} options={SORT_OPTIONS} />}
      extra={
        <>
          <Chip pressed={filter.duplicates} onClick={() => patch({ duplicates: !filter.duplicates })}>
            Duplicates
          </Chip>
          <Chip pressed={filter.fresh} onClick={() => patch({ fresh: !filter.fresh })}>
            New this week
          </Chip>
        </>
      }
    >
      <ChipGroup
        label="Rarity"
        options={RARITY_OPTIONS}
        selected={filter.rarity}
        onChange={(rarity) => patch({ rarity })}
      />
      <ChipGroup
        label="Finish"
        options={FINISH_OPTIONS}
        selected={filter.finish}
        onChange={(finish) => patch({ finish })}
      />
      {SERIES_OPTIONS.length > 1 && (
        <ChipGroup
          label="Series"
          options={SERIES_OPTIONS}
          selected={filter.series}
          onChange={(series) => patch({ series })}
        />
      )}
      <ChipGroup
        label="Collection"
        options={COLLECTION_OPTIONS}
        selected={filter.collection}
        onChange={(collection) => patch({ collection })}
      />
    </FilterBar>
  );
}

const MemoPocket = memo(Pocket);
const PAGE = 36;

/**
 * The filtered view: a grid of pockets in place of the page spreads. Opening a card works as in the book. Only the
 * first `PAGE` pockets mount (600+ card faces at once would stall a phone); "Show more" adds the next batch, and the
 * pockets are memoised so typing in the search box never re-renders a card.
 */
export function FilteredGrid({
  result,
  onInspect,
  onClear,
}: {
  result: FilterResult;
  onInspect: (inspected: Inspected) => void;
  onClear: () => void;
}) {
  // The batch size belongs to one result list: a new filter result starts again at the first batch.
  const [grown, setGrown] = useState({ list: result.slots, limit: PAGE });
  const limit = grown.list === result.slots ? grown.limit : PAGE;
  if (result.slots.length === 0) return <EmptyFilter what="cards" onClear={onClear} />;
  const visible = result.slots.slice(0, limit);
  return (
    <div className="flex flex-col gap-3" data-testid="book-filtered">
      <div className="tcg-filtered">
        {visible.map((slot) => (
          <MemoPocket key={slot.key} slot={slot} total={SERIES_TOTAL} onInspect={onInspect} />
        ))}
      </div>
      {limit < result.slots.length && (
        <div className="flex justify-center">
          <SkinButton className="tcg-page-btn" onClick={() => setGrown({ list: result.slots, limit: limit + PAGE })}>
            Show more ({result.slots.length - limit} left)
          </SkinButton>
        </div>
      )}
    </div>
  );
}
