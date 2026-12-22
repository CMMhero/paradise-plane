import type { PackCategory, PackKind } from "@plaza/contracts";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { useCardsMe } from "../../lib/cards-api";
import { usePlazaLocation } from "../../plaza-context";
import { PackStage } from "./pack-opening";

type Pinned = { id: string; kind: PackKind; category: PackCategory; note: string | null };
const pin = ({ id, kind, category, note }: Pinned): Pinned => ({ id, kind, category, note });

/**
 * Opens packs one at a time, oldest first. The pack on the stage is pinned by id: opening it makes
 * the server drop it from `packs`, and the stage must stay on its summary until the person asks
 * for the next one.
 */
export function OpenPacksPage() {
  const { href } = usePlazaLocation();
  const me = useCardsMe({ poll: false });
  // The pack on the stage, pinned with its kind and note: opening it drops it from `packs`.
  const [current, setCurrent] = useState<Pinned | null>(null);
  const [finished, setFinished] = useState(false);
  const packs = useMemo(() => me.data?.packs ?? [], [me.data]);

  // Pin the first pack as soon as it is known (set during render, guarded, so there is no frame without it).
  if (current === null && packs[0]) setCurrent(pin(packs[0]));

  const onFinished = useCallback(() => setFinished(true), []);
  const nextPack = packs.find((pack) => pack.id !== current?.id);
  const left = packs.filter((pack) => pack.id !== current?.id).length;

  return (
    <div className="tcg-root flex flex-col gap-3">
      <PageHeader title="Open a pack" back={{ to: href("/collection"), label: "Collection" }} />
      {me.isPending && <Skeleton className="h-[620px] rounded-xl bg-layer-1" aria-label="Loading" />}
      {me.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load your packs.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void me.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {me.data && current === null && (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-14">No packs waiting. Every level-up drops one.</p>
          <Button asChild variant="outline">
            <Link to={href("/collection")}>Back to the collection</Link>
          </Button>
        </Card>
      )}
      {current && (
        <PackStage
          key={current.id}
          packId={current.id}
          kind={current.kind}
          category={current.category}
          note={current.note}
          onFinished={onFinished}
        />
      )}
      {finished && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {nextPack && (
            <Button
              onClick={() => {
                setFinished(false);
                setCurrent(pin(nextPack));
              }}
            >
              Open another pack ({left} left)
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={href("/collection")}>See the collection</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
