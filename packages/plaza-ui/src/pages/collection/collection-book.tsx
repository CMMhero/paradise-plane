import { useMutation, useQueryClient } from "@tanstack/react-query";
import { memo, useMemo, useState, type ReactNode } from "react";
import { CardInspector, type Inspected } from "../../components/cards/card-inspector";
import type { CollectionId } from "../../components/cards/card-model";
import { ACTIVE_CARDS, COLLECTIONS, SERIES_TOTAL } from "../../components/cards/catalog";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { SkinButton } from "../../components/cards/skin-button";
import { CARDS_ME_KEY, putCover, type CardsMe } from "../../lib/cards-api";
import { CardFilterBar, useCardFilter } from "./book-filters";
import { bookSlots, paginate, type BookSlot } from "./book-slots";
import { ShowOffButton } from "./collectible-detail";
import { CoverPicker } from "./cover-picker";
import { EmptyFilter } from "./filter-toolbar";
import { BookHead, FlipBook } from "./flip-book";
import { Pocket } from "./pocket";
import "./collection-book.css";

const MemoPocket = memo(Pocket);

/** One page of the card book: nine pockets, 3 × 3. */
function PocketPage({ slots, onInspect }: { slots: readonly BookSlot[]; onInspect: (inspected: Inspected) => void }) {
  return (
    <div className="cb-grid cb-grid-cards">
      {slots.map((slot) => (
        <MemoPocket key={slot.key} slot={slot} total={SERIES_TOTAL} onInspect={onInspect} />
      ))}
    </div>
  );
}

/**
 * The Cards bookmark: its tools above the book (`lead`, then the cover picker and the card filter) and the binder of
 * pockets, one collection at a time. A filter swaps the collection pages for the matching pockets of every
 * collection, still nine to a page, still turning like paper.
 */
export function CollectionBook({ me, lead }: { me: CardsMe; lead?: ReactNode }) {
  const queries = useQueryClient();
  const [collection, setCollection] = useState<CollectionId>(COLLECTIONS[0]!.id);
  const [allFinishes, setAllFinishes] = useState(false);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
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
  const shown = filters.grid ? filters.result.slots : slots;
  const pages = useMemo(
    () =>
      filters.grid && shown.length === 0
        ? [<EmptyFilter key="empty" what="cards" onClear={filters.reset} />]
        : paginate(shown).map((page, index) => <PocketPage key={index} slots={page} onInspect={setInspected} />),
    [filters.grid, filters.reset, shown],
  );
  const resetKey = filters.grid ? `filter:${JSON.stringify(filters.applied)}` : `${collection}:${allFinishes}`;

  const head = (
    <>
      <BookHead
        heading="Collection book"
        subtitle="Paradise Perkasa · Series 1: Stockyard"
        owned={me.totals.unique}
        total={ACTIVE_CARDS.length}
        extra={`${me.totals.slots} finish slots`}
        icon={<ParadiseMark />}
      />
      {!filters.grid && (
        <div className="cb-chips" role="tablist" aria-label="Collections">
          {COLLECTIONS.map((item) => {
            const count = me.totals.by_collection[item.id];
            return (
              <SkinButton
                key={item.id}
                role="tab"
                className="cb-chip"
                aria-selected={collection === item.id}
                onClick={() => setCollection(item.id)}
              >
                {item.name} {count ? `${count.owned}/${count.total}` : ""}
              </SkinButton>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <>
      <div className="cb-tools">
        {lead}
        <CoverPicker covers={me.covers} selected={me.cover} error={coverError} onPick={(id) => cover.mutate(id)} />
        <CardFilterBar state={filters} />
      </div>
      <FlipBook
        label="Cards"
        pages={pages}
        resetKey={resetKey}
        head={head}
        foot={
          filters.grid ? undefined : (
            <SkinButton className="cb-turn" aria-pressed={allFinishes} onClick={() => setAllFinishes((on) => !on)}>
              {allFinishes ? "Hide empty finishes" : "Show every finish"}
            </SkinButton>
          )
        }
      />
      <CardInspector
        inspected={inspected}
        onClose={() => setInspected(null)}
        footer={(card) => (
          <ShowOffButton
            item={{ kind: "card", ref: `${card.card.id}:${card.finish ?? "standard"}` }}
            className="border-white/20 bg-black/40 text-white hover:bg-white/10"
          />
        )}
      />
    </>
  );
}
