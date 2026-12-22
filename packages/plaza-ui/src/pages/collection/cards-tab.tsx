import { PACK_SPECS, type CollectionMe } from "@plaza/contracts";
import { Link } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { CollectionBook } from "./collection-book";
import { DailyPackCard } from "./daily-pack";
import { FlipBook } from "./flip-book";
import { packSizeLine, packTitle, PackMini } from "./pack-face";
import { packCounts, packGroups } from "./collection-model";

/**
 * Cards: the daily pack, the packs waiting by kind, then the collection book with its cover and filter. While the
 * cards load (or fail) the book still opens, with the state on its page, so the bookmarks never move.
 */
export function CardsTab({ packsByKind }: { packsByKind?: CollectionMe["cards"]["packs_by_kind"] }) {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  const waiting = me.data?.packs.length ?? 0;
  // The person's own list knows each pack's category; the hub counts are the fallback while it loads.
  const byKind = me.data ? packGroups(me.data.packs) : packCounts(packsByKind ?? {});
  const lead = (
    <>
      <DailyPackCard />
      {waiting > 0 && (
        <div className="flex flex-wrap items-center gap-3" data-testid="packs-waiting">
          <Button asChild>
            <Link to={href("/collection/open")}>Open packs ({waiting})</Link>
          </Button>
          {byKind.map(({ kind, count, category = null }) => (
            <div
              key={`${category ?? "mixed"}:${kind}`}
              className="flex items-center gap-2"
              data-kind={kind}
              data-category={category ?? "mixed"}
              data-testid="pack-kind"
            >
              <PackMini kind={kind} category={category} className="w-10" />
              <div className="flex flex-col text-13 leading-tight">
                <Badge variant="secondary">
                  {packTitle(kind, category)} x{count}
                </Badge>
                <span className="mt-1 text-secondary">
                  {packSizeLine(kind)}, {PACK_SPECS[kind].hint}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-13 text-secondary">Paradise TCG, Series 1. Every level-up drops a pack of five.</p>
    </>
  );
  if (me.data) return <CollectionBook me={me.data} lead={lead} />;
  return (
    <>
      <div className="cb-tools">{lead}</div>
      <FlipBook
        label="Cards"
        pages={[
          me.isError ? (
            <div key="error" className="flex flex-col items-start gap-3">
              <p className="text-13 text-danger-primary">Could not load your cards.</p>
              <Button variant="outline" size="sm" onClick={() => void me.refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <Skeleton key="loading" className="h-96 rounded-xl bg-black/5" aria-label="Loading" />
          ),
        ]}
      />
    </>
  );
}
