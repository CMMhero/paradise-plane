import { useQuery } from "@tanstack/react-query";
import { PACK_SPECS, type CollectionMe } from "@plaza/contracts";
import { Link } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { fetchTrophies } from "../leaderboard/api";
import { CollectionBook } from "./collection-book";
import { DailyPackCard } from "./daily-pack";
import { packSizeLine, packTitle, PackMini } from "./pack-face";
import { packCounts, packGroups } from "./collection-model";

/** Cards: the collection book with its cover, collections and trophy shelf, and the packs waiting by kind. */
export function CardsTab({ packsByKind }: { packsByKind?: CollectionMe["cards"]["packs_by_kind"] }) {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  const trophies = useQuery({ queryKey: ["cards", "trophies"], queryFn: () => fetchTrophies() });
  const waiting = me.data?.packs.length ?? 0;
  // The person's own list knows each pack's category; the hub counts are the fallback while it loads.
  const byKind = me.data ? packGroups(me.data.packs) : packCounts(packsByKind ?? {});
  return (
    <div className="flex flex-col gap-4">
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
      {me.isPending && <Skeleton className="h-96 rounded-xl bg-layer-1" aria-label="Loading" />}
      {me.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load your cards.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void me.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {me.data && <CollectionBook me={me.data} trophies={trophies.data?.trophies} />}
    </div>
  );
}
