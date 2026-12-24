import { SHOWCASE_MAX, type ShowcaseItem } from "@plaza/contracts";
import { Sparkles } from "lucide-react";
import { showcaseCard } from "../../components/cards/card-ref";
import { CardThumb } from "../../components/cards/card-thumb";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { cn } from "../../lib/utils";
import { PanelHeader } from "./panel-header";
import { ShowcaseArt } from "./showcase-art";
import { SHOWCASE_NOTE, useShowcase } from "./showcase-api";
import { ShowcaseItemView } from "./showcase-popover";

/**
 * Your showcase in the lobby, read only: the rarest things you own, up to `SHOWCASE_MAX`, the ones
 * floating beside your figure. The server picks them (apps/server showcase-rank.ts); there is
 * nothing to choose here. Opened by the V key, the Showcase menu entry, `/showcase` and the vitrine.
 */
export function ShowcasePanel({
  name,
  onClose,
  closeTitle,
  compact,
}: {
  name: string;
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  const mine = useShowcase();
  const items = mine.data?.items ?? [];
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="showcase-panel">
      <PanelHeader icon={<Sparkles />} heading="Showcase" onClose={onClose} closeTitle={closeTitle} compact={compact} />
      <div className={cn("min-h-0 flex-1 overflow-y-auto", compact ? "p-2" : "p-4")}>
        <p className="pb-3 text-13 text-secondary">{SHOWCASE_NOTE}</p>
        {mine.isPending ? (
          <div role="status" aria-label="Loading your showcase" className="flex flex-wrap justify-center gap-4">
            <Skeleton className="h-40 w-40 rounded-2xl" />
          </div>
        ) : mine.isError ? (
          <p role="alert" className="py-6 text-center text-14 text-secondary">
            Could not load your showcase. Close this and try again.
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-14 text-secondary">
            Nothing to show yet. Open packs, climb levels and win seasons: your rarest finds land here.
          </p>
        ) : (
          <ul className="flex flex-wrap items-start justify-center gap-5 py-2" data-testid="showcase-items">
            {items.map((item) => (
              <li key={`${item.kind}:${item.ref}`} className="flex justify-center">
                <ShowcaseItemView item={item} name={name} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The Look panel's showcase line: what shows beside you now, small, and a button into the full view. */
export function ShowcaseSection({ onOpen }: { onOpen: () => void }) {
  const mine = useShowcase();
  const items = mine.data?.items ?? [];
  return (
    <section aria-labelledby="showcase-heading" className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <h3 id="showcase-heading" className="text-14 font-medium">
            Showcase
          </h3>
          <span className="text-12 text-secondary">{SHOWCASE_NOTE}</span>
        </span>
        <Button variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11" onClick={onOpen}>
          View
        </Button>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Beside your figure now">
        {Array.from({ length: SHOWCASE_MAX }, (_, i) => {
          const item = items[i];
          return (
            <li
              key={i}
              data-slot-filled={item ? "true" : "false"}
              className={cn(
                "grid size-10 place-items-center rounded-full text-16",
                item ? "bg-surface-1" : "bg-layer-transparent-hover",
              )}
            >
              {item ? <ShowcaseDot item={item} /> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One filled slot in the summary row: a tiny card face for a card, the thing itself for the rest. */
function ShowcaseDot({ item }: { item: ShowcaseItem }) {
  const found = showcaseCard(item);
  return found ? (
    <span role="img" aria-label={item.label}>
      <CardThumb card={found.card} finish={found.finish} className="w-5" />
    </span>
  ) : (
    <span role="img" aria-label={item.label} className="grid place-items-center">
      <ShowcaseArt item={item} size={32} />
    </span>
  );
}
