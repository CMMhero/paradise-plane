import { ALL_CARD_BY_ID, SHOWCASE_MAX, type ShowcaseItem } from "@plaza/contracts";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { cardArtUrl } from "../../components/cards/card-art";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { useShowcaseOf } from "../../features/lobby/showcase-api";
import { useCollectionActions } from "./collection-context";
import { ItemPreview, showcaseSubject } from "./item-preview";

/** One pinned item as a small square: the card's art, or the item's own preview. */
export function ShowcaseChip({ item, name }: { item: ShowcaseItem; name: string }) {
  const card = item.kind === "card" && item.art ? ALL_CARD_BY_ID.get(item.art) : undefined;
  if (card)
    return (
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-layer-1 p-1">
        <img src={cardArtUrl(card.art)} alt="" loading="lazy" draggable={false} className="size-full object-contain" />
      </span>
    );
  return <ItemPreview subject={showcaseSubject(item)} name={name} size="chip" />;
}

/**
 * The top of the Collection: what the person has pinned beside their figure in the lobby, in order.
 * Each row moves up, down or off with 44px buttons (no drag, so it works by touch); every change saves
 * at once. The same pins show on the person's profile and in the lobby.
 */
export function ShowcaseStrip() {
  const { name, pins } = useCollectionActions();
  return (
    <section
      aria-label="Showcase"
      data-testid="showcase-strip"
      className="flex flex-col gap-2 rounded-xl bg-layer-1 p-3"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-14 font-semibold">Showcase</h2>
        <span className="text-12 text-secondary tabular-nums" data-testid="showcase-count">
          {pins.items.length} of {SHOWCASE_MAX}
        </span>
      </div>
      <p className="text-12 text-secondary">
        Up to {SHOWCASE_MAX} things you own, shown beside your figure in the lobby and on your profile. Open any item
        you own and tap Show off.
      </p>
      {!pins.loaded ? (
        <Skeleton className="h-16 rounded-lg" aria-label="Loading your showcase" />
      ) : (
        <ol className="flex flex-col gap-2">
          {Array.from({ length: SHOWCASE_MAX }, (_, index) => {
            const item = pins.items[index];
            return item ? (
              <li
                key={`${item.kind}:${item.ref}`}
                data-testid="showcase-pin"
                data-kind={item.kind}
                className="flex items-center gap-3 rounded-lg bg-surface-1 p-2"
              >
                <ShowcaseChip item={item} name={name} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-14 font-medium">{item.label}</span>
                  <span className="truncate text-12 text-secondary">{item.detail}</span>
                </span>
                <span className="flex shrink-0 items-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label={`Move ${item.label} up`}
                    disabled={pins.pending || index === 0}
                    onClick={() => pins.move(index, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label={`Move ${item.label} down`}
                    disabled={pins.pending || index === pins.items.length - 1}
                    onClick={() => pins.move(index, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label={`Remove ${item.label} from showcase`}
                    disabled={pins.pending}
                    onClick={() => pins.remove({ kind: item.kind, ref: item.ref })}
                  >
                    <X aria-hidden />
                  </Button>
                </span>
              </li>
            ) : (
              <li
                key={`empty-${index}`}
                data-testid="showcase-empty"
                className="flex min-h-12 items-center rounded-lg border border-dashed px-3 text-12 text-secondary"
              >
                Empty slot {index + 1}
              </li>
            );
          })}
        </ol>
      )}
      {pins.error && (
        <p role="alert" className="text-12 text-danger-primary">
          {pins.error}
        </p>
      )}
    </section>
  );
}

/**
 * Someone's pinned items, read only, for a profile page. Renders nothing while loading, on an error and
 * when nothing is pinned, so a profile without a showcase shows no empty box.
 */
export function ProfileShowcase({ sub, name }: { sub: string; name: string }) {
  const query = useShowcaseOf(sub);
  const items = query.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <section
      aria-label="Showcase"
      data-testid="profile-showcase"
      className="flex flex-col gap-2 rounded-xl bg-layer-1 p-4"
    >
      <h2 className="text-14 font-semibold">Showcase</h2>
      <ul className="flex flex-wrap gap-3">
        {items.map((item) => (
          <li
            key={`${item.kind}:${item.ref}`}
            className="flex min-w-0 max-w-full items-center gap-3 rounded-lg bg-surface-1 p-2"
          >
            <ShowcaseChip item={item} name={name} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-14 font-medium">{item.label}</span>
              <span className="truncate text-12 text-secondary">{item.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
