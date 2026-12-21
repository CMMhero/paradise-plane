import type { SeasonTrophy } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { CardInspector, type Inspected } from "../../components/cards/card-inspector";
import type { CollectionId } from "../../components/cards/card-model";
import { ACTIVE_CARDS, COLLECTIONS, SERIES_TOTAL } from "../../components/cards/catalog";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { SkinButton } from "../../components/cards/skin-button";
import { CARDS_ME_KEY, putCover, type CardsMe, type CoverId } from "../../lib/cards-api";
import { cn } from "../../lib/utils";
import { CardFilterBar, FilteredGrid, useCardFilter } from "./book-filters";
import { bookSlots, paginate, type BookSlot } from "./book-slots";
import { CoverPicker } from "./cover-picker";
import { Pocket } from "./pocket";
import { TrophyShelf } from "./trophy-shelf";
import "./collection-book.css";

/** The Space-look binder: a cover (picked, with locks), collection tabs, two pages of 3 × 3 pockets, and the trophy shelf. */
export function CollectionBook({
  me,
  trophies,
  simulated = false,
}: {
  me: CardsMe;
  trophies: readonly SeasonTrophy[] | undefined;
  /** God-mode simulation: a cover pick stays in the browser, nothing is written. */
  simulated?: boolean;
}) {
  const queries = useQueryClient();
  const [collection, setCollection] = useState<CollectionId>(COLLECTIONS[0]!.id);
  const [spread, setSpread] = useState(0);
  const [allFinishes, setAllFinishes] = useState(false);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [simCover, setSimCover] = useState<CoverId | null>(null);
  const shownCover = simulated ? (simCover ?? me.cover) : me.cover;
  const filters = useCardFilter(me);

  const cover = useMutation({
    mutationFn: putCover,
    onMutate: async (next) => {
      setCoverError(null);
      await queries.cancelQueries({ queryKey: CARDS_ME_KEY });
      const before = queries.getQueryData<CardsMe>(CARDS_ME_KEY);
      if (before) queries.setQueryData<CardsMe>(CARDS_ME_KEY, { ...before, cover: next });
      return { before };
    },
    onError: (error, _next, context) => {
      if (context?.before) queries.setQueryData(CARDS_ME_KEY, context.before);
      setCoverError(error.message === "locked" ? "That cover is still locked." : "Could not change the cover.");
    },
    onSettled: () => void queries.invalidateQueries({ queryKey: CARDS_ME_KEY }),
  });

  const cards = useMemo(() => ACTIVE_CARDS.filter((card) => card.collection === collection), [collection]);
  const slots = useMemo(() => bookSlots(cards, me.owned, { allFinishes }), [cards, me.owned, allFinishes]);
  const pages = useMemo(() => paginate(slots), [slots]);
  // Phones show one page at a time, so every page stays reachable; wider screens show the open spread.
  const perView = useNarrow() ? 1 : 2;
  const spreads = Math.max(1, Math.ceil(pages.length / perView));
  const current = Math.min(spread, spreads - 1);
  const left = pages[current * perView] ?? [];
  const right = perView === 2 ? (pages[current * 2 + 1] ?? []) : null;
  const percent = Math.round((me.totals.unique / ACTIVE_CARDS.length) * 100);

  const pageOf = (items: readonly BookSlot[], page: number) => (
    <div className="tcg-page" data-testid={`book-page-${page}`}>
      {items.map((slot) => (
        <Pocket key={slot.key} slot={slot} total={SERIES_TOTAL} onInspect={setInspected} />
      ))}
      {items.length > 0 && <span className="tcg-page-no">{page}</span>}
    </div>
  );

  return (
    <div className="tcg-root flex flex-col gap-4">
      <CoverPicker
        covers={me.covers}
        selected={shownCover}
        error={coverError}
        onPick={(id) => (simulated ? setSimCover(id) : cover.mutate(id))}
      />

      <CardFilterBar state={filters} />

      <div className={cn("tcg-book tcg-nosel", `tcg-${shownCover}`)} data-cover={shownCover}>
        <div className="tcg-book-head">
          <div className="tcg-book-brand">
            <span className="tcg-mk">
              <ParadiseMark />
            </span>
            <div className="tcg-book-title">
              Collection book<small>Paradise Perkasa · Series 1: Stockyard</small>
            </div>
          </div>
          <div className="tcg-book-prog" data-testid="book-progress">
            {me.totals.unique} / {ACTIVE_CARDS.length} collected
            <span className="tcg-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${percent}%` }} />
            </span>
            <span className="tcg-prog-sub">{me.totals.slots} finish slots</span>
          </div>
        </div>

        {filters.grid ? (
          <FilteredGrid result={filters.result} onInspect={setInspected} onClear={filters.reset} />
        ) : (
          <>
            <div className="tcg-tabs" role="tablist" aria-label="Collections">
              {COLLECTIONS.map((item) => {
                const count = me.totals.by_collection[item.id];
                return (
                  <SkinButton
                    key={item.id}
                    role="tab"
                    className="tcg-tab"
                    aria-selected={collection === item.id}
                    onClick={() => {
                      setCollection(item.id);
                      setSpread(0);
                    }}
                  >
                    {item.name} {count ? `${count.owned}/${count.total}` : ""}
                  </SkinButton>
                );
              })}
            </div>

            <div className="tcg-spread">
              {pageOf(left, current * perView + 1)}
              {right && pageOf(right, current * 2 + 2)}
            </div>

            <div className="tcg-pager">
              <SkinButton className="tcg-page-btn" disabled={current <= 0} onClick={() => setSpread(current - 1)}>
                ← Previous
              </SkinButton>
              <span>
                {perView === 2
                  ? `Pages ${current * 2 + 1}–${Math.min(current * 2 + 2, pages.length)} of ${pages.length}`
                  : `Page ${current + 1} of ${pages.length}`}
              </span>
              <SkinButton
                className="tcg-page-btn"
                disabled={current >= spreads - 1}
                onClick={() => setSpread(current + 1)}
              >
                Next →
              </SkinButton>
              <SkinButton
                className="tcg-page-btn"
                aria-pressed={allFinishes}
                onClick={() => setAllFinishes((on) => !on)}
              >
                {allFinishes ? "Hide empty finishes" : "Show every finish"}
              </SkinButton>
            </div>
          </>
        )}

        <TrophyShelf trophies={trophies} />
      </div>
      <CardInspector inspected={inspected} onClose={() => setInspected(null)} />
    </div>
  );
}

const NARROW = "(max-width: 820px)";

/** True on phone-width screens (the book's one-page layout). */
function useNarrow(): boolean {
  const query = useMemo(
    () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(NARROW) : null),
    [],
  );
  const [narrow, setNarrow] = useState(() => query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [query]);
  return narrow;
}
