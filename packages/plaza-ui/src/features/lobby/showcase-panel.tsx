import { Sparkles } from "lucide-react";
import { cn } from "../../lib/utils";
import { OwnShowcaseTiles } from "../../pages/collection/showcase-strip";
import { PanelHeader } from "./panel-header";
import { SHOWCASE_NOTE, useShowcase } from "./showcase-api";
import { ShowcaseLoading } from "./showcase-popover";

/**
 * Your showcase in the lobby, read only: the rarest things you own, up to `SHOWCASE_MAX`, the ones
 * floating beside your figure. The server picks them (apps/server showcase-rank.ts); there is
 * nothing to choose here. Opened by the V key, the Showcase menu entry, `/showcase` and the vitrine.
 */
export function ShowcasePanel({
  sub = null,
  name,
  onClose,
  closeTitle,
  compact,
}: {
  /** You, for the styles you wear. */
  sub?: string | null;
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
          <ShowcaseLoading label="Loading your showcase" />
        ) : mine.isError ? (
          <p role="alert" className="py-6 text-center text-14 text-secondary">
            Could not load your showcase. Close this and try again.
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-14 text-secondary">
            Nothing to show yet. Open packs, climb levels and win seasons: your rarest finds land here.
          </p>
        ) : (
          <OwnShowcaseTiles sub={sub} name={name} />
        )}
      </div>
    </div>
  );
}
