import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { fetchTrophies } from "../leaderboard/api";
import { CollectionBook } from "./collection-book";

/** Cards: the collection book with its cover, collections and trophy shelf. */
export function CardsPage() {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  const trophies = useQuery({ queryKey: ["cards", "trophies"], queryFn: () => fetchTrophies() });
  const waiting = me.data?.packs.length ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Cards"
        subtitle="Paradise TCG, Series 1. Every level-up drops a pack of five."
        actions={
          waiting > 0 ? (
            <Button asChild>
              <Link to={href("/cards/open")}>Open packs ({waiting})</Link>
            </Button>
          ) : undefined
        }
      />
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
