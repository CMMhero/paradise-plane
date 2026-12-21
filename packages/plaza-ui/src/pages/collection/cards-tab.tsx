import { useQuery } from "@tanstack/react-query";
import { PACK_SPECS, type CollectionMe } from "@plaza/contracts";
import { Link } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { SIM_TROPHIES, simulateCardsMe } from "../../lib/collection-sim-cards";
import { usePlazaLocation } from "../../plaza-context";
import { fetchTrophies } from "../leaderboard/api";
import { CollectionBook } from "./collection-book";
import { DailyPackCard } from "./daily-pack";
import { packTitle, PackMini } from "./pack-face";
import { packCounts } from "./collection-model";
import { SimSeriesPreview } from "./sim-series-preview";

/** Cards: the collection book with its cover, collections and trophy shelf, and the packs waiting by kind. */
export function CardsTab({
  packsByKind,
  simulated = false,
}: {
  packsByKind?: CollectionMe["cards"]["packs_by_kind"];
  /** God-mode "Unlock everything": a full book, every cover open, a full shelf and the unreleased series. */
  simulated?: boolean;
}) {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  const trophies = useQuery({ queryKey: ["cards", "trophies"], queryFn: () => fetchTrophies() });
  const waiting = me.data?.packs.length ?? 0;
  const byKind = packCounts(packsByKind ?? {});
  return (
    <div className="flex flex-col gap-4">
      <DailyPackCard />
      {waiting > 0 && (
        <div className="flex flex-wrap items-center gap-3" data-testid="packs-waiting">
          <Button asChild>
            <Link to={href("/collection/open")}>Open packs ({waiting})</Link>
          </Button>
          {byKind.map(({ kind, count }) => (
            <div key={kind} className="flex items-center gap-2" data-kind={kind} data-testid="pack-kind">
              <PackMini kind={kind} className="w-10" />
              <div className="flex flex-col text-13 leading-tight">
                <Badge variant="secondary">
                  {packTitle(kind)} x{count}
                </Badge>
                <span className="mt-1 text-secondary">{PACK_SPECS[kind].hint}</span>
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
      {me.data && (
        <CollectionBook
          me={simulated ? simulateCardsMe(me.data) : me.data}
          trophies={simulated ? SIM_TROPHIES : trophies.data?.trophies}
          simulated={simulated}
        />
      )}
      {simulated && <SimSeriesPreview />}
    </div>
  );
}
