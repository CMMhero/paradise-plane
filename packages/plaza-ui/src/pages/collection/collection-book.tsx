import { memo, useMemo, useState } from "react";
import { CardInspector, type Inspected } from "../../components/cards/card-inspector";
import type { CollectionId } from "../../components/cards/card-model";
import { ACTIVE_CARDS, COLLECTIONS, SERIES_TOTAL } from "../../components/cards/catalog";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import { SkinButton } from "../../components/cards/skin-button";
import type { CardsMe } from "../../lib/cards-api";
import { CardFilterBar, useCardFilter } from "./book-filters";
import { bookSlots, paginate, type BookSlot } from "./book-slots";
import { ChipStrip } from "./chip-strip";
import { ShowOffButton } from "./collectible-detail";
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
 * The Cards bookmark: the card filter above the book and the binder of pockets, one collection at a time (the
 * collection chips and the finish switch sit in the book's strip). A filter swaps the collection pages for the
 * matching pockets of every collection, still nine to a page, still turning like paper. The cover is picked from the
 * pager (`CoverButton`, given by the hub), since it dresses every bookmark.
 */
export function CollectionBook({ me }: { me: CardsMe }) {
  const [collection, setCollection] = useState<CollectionId>(COLLECTIONS[0]!.id);
  const [allFinishes, setAllFinishes] = useState(false);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const filters = useCardFilter(me);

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

  // One line under the title: the collections and the finish switch, or what a filter is showing instead.
  const strip = filters.grid ? (
    <span className="cb-strip-note">Matching cards from every collection</span>
  ) : (
    <ChipStrip active={collection}>
      <div className="contents" role="tablist" aria-label="Collections">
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
      <SkinButton className="cb-chip" aria-pressed={allFinishes} onClick={() => setAllFinishes((on) => !on)}>
        {allFinishes ? "Hide empty finishes" : "Show every finish"}
      </SkinButton>
    </ChipStrip>
  );

  return (
    <>
      <div className="cb-tools">
        <CardFilterBar state={filters} />
      </div>
      <FlipBook
        label="Cards"
        pages={pages}
        resetKey={resetKey}
        head={
          <BookHead
            heading="Collection book"
            subtitle="Paradise Perkasa · Series 1: Stockyard"
            owned={me.totals.unique}
            total={ACTIVE_CARDS.length}
            extra={`${me.totals.slots} finish slots`}
            icon={<ParadiseMark />}
          />
        }
        strip={strip}
      />
      <CardInspector
        inspected={inspected}
        onClose={() => setInspected(null)}
        footer={(card) => (
          <ShowOffButton
            item={{ kind: "card", ref: `${card.card.id}:${card.finish ?? "standard"}` }}
            className="border-transparent bg-black/40 text-white hover:bg-white/10"
          />
        )}
      />
    </>
  );
}
