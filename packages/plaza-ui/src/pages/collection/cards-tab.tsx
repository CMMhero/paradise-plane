import { ParadiseMark } from "../../components/cards/paradise-mark";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { CollectionBook } from "./collection-book";
import { FilterBarPlaceholder } from "./filter-toolbar";
import { BookHead, FlipBook } from "./flip-book";

/**
 * Cards: the card filter over the collection book. The packs (daily and waiting) live above every bookmark, in the
 * hub. While the cards load (or fail) the same toolbar height and the same book open, with the state on its page,
 * so neither the bookmarks nor anything under them moves when the cards arrive.
 */
export function CardsTab() {
  const me = useCardsMe();
  if (me.data) return <CollectionBook me={me.data} />;
  return (
    <>
      <div className="cb-tools">
        <FilterBarPlaceholder label="Cards" />
      </div>
      <FlipBook
        label="Cards"
        head={
          <BookHead
            heading="Collection book"
            subtitle="Paradise Perkasa · Series 1: Stockyard"
            icon={<ParadiseMark />}
          />
        }
        pages={[
          me.isError ? (
            <div key="error" className="flex flex-col items-start gap-3">
              <p className="text-13 text-danger-primary">Could not load your cards.</p>
              <Button variant="outline" size="sm" onClick={() => void me.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <Skeleton key="loading" className="h-full rounded-xl bg-black/5" aria-label="Loading" />
          ),
        ]}
      />
    </>
  );
}
