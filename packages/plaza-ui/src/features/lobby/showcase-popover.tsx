import { ALL_CARD_BY_ID, type ShowcaseItem } from "@plaza/contracts";
import { RARITY_INFO, FINISH_ORDER, type Finish } from "../../components/cards/card-model";
import { TcgCard } from "../../components/cards/tcg-card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { ItemPreview, showcaseSubject } from "../../pages/collection/item-preview";
import { useShowcaseOf } from "./showcase-api";
import { closeShowcaseInspect, useShowcaseInspect } from "./showcase-inspect";
import { toneColour } from "./showcase-draw";

/** Kinds drawn by the Collection previews (a border on an avatar, a name style on a name...). */
const PREVIEWED = new Set<string>(["look", "border", "name_style", "card_style", "background", "cover"]);

const finishOf = (finish: string | null): Finish =>
  FINISH_ORDER.includes(finish as Finish) ? (finish as Finish) : "standard";

/** One pinned item at full size: the real card for a card, a big plate for everything else. */
export function ShowcaseItemView({ item, name = "" }: { item: ShowcaseItem; name?: string }) {
  const card = item.kind === "card" && item.art ? ALL_CARD_BY_ID.get(item.art) : undefined;
  const tint = toneColour(item.tone);
  return (
    <figure
      className="flex w-full max-w-60 flex-col items-center gap-2 text-center"
      data-showcase-item={item.kind}
      style={{ ["--showcase-tint" as string]: tint }}
    >
      {card ? (
        <div className="tcg-root tcg-nosel">
          <TcgCard card={card} finish={finishOf(item.finish)} tilt={1.1} />
        </div>
      ) : PREVIEWED.has(item.kind) ? (
        <ItemPreview subject={showcaseSubject(item)} name={name} size="large" className="max-w-60" />
      ) : (
        <div
          aria-hidden
          className="grid aspect-square w-40 place-items-center rounded-2xl text-[4.5rem] leading-none shadow-overlay-100"
          style={{
            background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${tint} 55%, transparent), color-mix(in srgb, ${tint} 18%, transparent))`,
            boxShadow: `inset 0 0 0 2px ${tint}`,
          }}
        >
          {item.emoji || "★"}
        </div>
      )}
      <figcaption className="flex flex-col gap-0.5">
        <span className="text-14 font-semibold break-words">{item.label}</span>
        {item.detail && <span className="text-12 text-secondary">{item.detail}</span>}
        {card && <span className="text-12 text-secondary">{RARITY_INFO[card.rarity].label}</span>}
      </figcaption>
    </figure>
  );
}

/**
 * Whose showcase is open (`useShowcaseInspect`, opened from the person card or the interaction
 * prompt): a dialog with their pinned items at full size. Loads on open; Escape and the close
 * button put it away.
 */
export function ShowcaseInspector() {
  const sub = useShowcaseInspect();
  const query = useShowcaseOf(sub);
  const items = query.data?.items ?? [];
  const name = query.data?.name;
  return (
    <Dialog open={sub !== null} onOpenChange={(open) => !open && closeShowcaseInspect()}>
      <DialogContent aria-describedby="showcase-inspect-description" className="sm:max-w-2xl" data-lobby-showcase>
        <DialogTitle>{name ? `${name}'s showcase` : "Showcase"}</DialogTitle>
        <DialogDescription id="showcase-inspect-description" className="sr-only">
          The things this person pinned beside their figure.
        </DialogDescription>
        {query.isPending ? (
          <div role="status" aria-label="Loading the showcase" className="flex flex-wrap justify-center gap-4">
            <Skeleton className="h-40 w-40 rounded-2xl" />
          </div>
        ) : query.isError ? (
          <p role="alert" className="py-6 text-center text-14 text-secondary">
            Could not load the showcase. Close this and try again.
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-14 text-secondary">Nothing pinned yet.</p>
        ) : (
          <ul className="flex flex-wrap items-start justify-center gap-5 py-2">
            {items.map((item) => (
              <li key={`${item.kind}:${item.ref}`} className="flex justify-center">
                <ShowcaseItemView item={item} name={name} />
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
