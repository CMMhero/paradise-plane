import type { ShowcaseItem } from "@plaza/contracts";
import { Sparkles } from "lucide-react";
import { Skeleton } from "../../components/ui/skeleton";
import { useCollectionMe } from "../../lib/collection-api";
import { cn } from "../../lib/utils";
import { showcaseFacts } from "./item-facts";
import { TipArea, tipKey } from "./item-tip";
import { PanelHeader } from "./panel-header";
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
  const collection = useCollectionMe().data;
  const factsOf = (item: ShowcaseItem) => showcaseFacts(collection, item);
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
          <TipArea
            factsOf={(key) => {
              const item = items.find((one) => `${one.kind}:${one.ref}` === key);
              return item ? factsOf(item) : null;
            }}
          >
            <ul className="flex flex-wrap items-start justify-center gap-5 py-2" data-testid="showcase-items">
              {items.map((item) => (
                <li
                  key={`${item.kind}:${item.ref}`}
                  {...tipKey(`${item.kind}:${item.ref}`)}
                  className="flex max-w-60 flex-col items-center gap-0.5"
                >
                  <ShowcaseItemView item={item} name={name} />
                  <p className="text-center text-12 text-secondary">{factsOf(item).how}</p>
                </li>
              ))}
            </ul>
          </TipArea>
        )}
      </div>
    </div>
  );
}
