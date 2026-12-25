import { useMemo } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { focusDialog } from "../../pages/collection/collectible-detail";
import { gotFrom, ShowcaseTiles } from "../../pages/collection/showcase-tiles";
import { useShowcaseOf } from "./showcase-api";
import { closeShowcaseInspect, useShowcaseInspect } from "./showcase-inspect";

/** Boxes the size of the tiles while a showcase loads. */
export function ShowcaseLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3 p-2">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-36 rounded-xl" />
      ))}
    </div>
  );
}

/**
 * Whose showcase is open (`useShowcaseInspect`, opened from the person card or the interaction
 * prompt): a dialog with their rarest things in the Collection's tiles, drawn on them. Loads on open; Escape and the
 * close button put it away.
 */
export function ShowcaseInspector({ you = null }: { you?: string | null }) {
  const sub = useShowcaseInspect();
  const query = useShowcaseOf(sub);
  const { data } = query;
  const persona = useMemo(() => ({ avatar: data?.avatar ?? null, picture: data?.picture ?? null }), [data]);
  const items = data?.items ?? [];
  return (
    <Dialog open={sub !== null} onOpenChange={(open) => !open && closeShowcaseInspect()}>
      <DialogContent
        aria-describedby="showcase-inspect-description"
        className="sm:max-w-xl"
        data-lobby-showcase
        onOpenAutoFocus={focusDialog}
      >
        <DialogTitle className="pr-10">{data ? `${data.name}'s showcase` : "Showcase"}</DialogTitle>
        <DialogDescription id="showcase-inspect-description" className="sr-only">
          The rarest things this person owns, shown beside their figure.
        </DialogDescription>
        {query.isPending ? (
          <ShowcaseLoading label="Loading the showcase" />
        ) : query.isError ? (
          <p role="alert" className="py-6 text-center text-14 text-secondary">
            Could not load the showcase. Close this and try again.
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-14 text-secondary">Nothing to show yet.</p>
        ) : (
          <ShowcaseTiles
            sub={sub}
            name={data?.name ?? ""}
            items={items}
            persona={persona}
            gotOf={gotFrom(data?.got)}
            own={sub === you}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
