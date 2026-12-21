import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { PackStage } from "./pack-opening";

/**
 * Opens packs one at a time, oldest first. The pack on the stage is pinned by id: opening it makes
 * the server drop it from `packs`, and the stage must stay on its summary until the person asks
 * for the next one.
 */
export function OpenPacksPage() {
  const { href } = usePlazaLocation();
  const me = useCardsMe({ poll: false });
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const packs = useMemo(() => me.data?.packs ?? [], [me.data]);

  // Pin the first pack as soon as it is known (set during render, guarded, so there is no frame without it).
  if (currentId === null && packs[0]) setCurrentId(packs[0].id);

  const onFinished = useCallback(() => setFinished(true), []);
  const nextPack = packs.find((pack) => pack.id !== currentId);
  const left = packs.filter((pack) => pack.id !== currentId).length;

  return (
    <div className="tcg-root flex flex-col gap-3">
      <PageHeader title="Open a pack" back={{ to: href("/cards"), label: "Cards" }} />
      {me.isPending && <Skeleton className="h-[620px] rounded-xl bg-layer-1" aria-label="Loading" />}
      {me.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load your packs.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void me.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {me.data && currentId === null && (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-14">No packs waiting. Every level-up drops one.</p>
          <Button asChild variant="outline">
            <Link to={href("/cards")}>Back to the collection</Link>
          </Button>
        </Card>
      )}
      {currentId !== null && <PackStage key={currentId} packId={currentId} onFinished={onFinished} />}
      {finished && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {nextPack && (
            <Button
              onClick={() => {
                setFinished(false);
                setCurrentId(nextPack.id);
              }}
            >
              Open another pack ({left} left)
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={href("/cards")}>See the collection</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
