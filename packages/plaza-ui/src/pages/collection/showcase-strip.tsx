import type { ShowcaseItem } from "@plaza/contracts";
import { showcaseCard } from "../../components/cards/card-ref";
import { CardThumb, InspectableCardThumb } from "../../components/cards/card-thumb";
import { SHOWCASE_NOTE, useShowcase, useShowcaseOf } from "../../features/lobby/showcase-api";
import { ItemPreview, showcaseSubject } from "./item-preview";

/**
 * Showcase pieces shared by the lobby's Showcase view (`features/lobby/showcase-panel.tsx`), the
 * Collection and profile pages. The showcase is automatic (the person's rarest things), so all of it is read only.
 */

/**
 * One showcase item small: the real card face for a card (rarity border, finish, glow), the item's own
 * preview for everything else. A card id the catalog no longer has falls back to the plain plate.
 * `inspect` makes a card tappable to open it up close; leave it off inside another button.
 */
export function ShowcaseChip({ item, name, inspect = false }: { item: ShowcaseItem; name: string; inspect?: boolean }) {
  const found = showcaseCard(item);
  if (found)
    return inspect ? (
      <span className="w-12 shrink-0">
        <InspectableCardThumb card={found.card} finish={found.finish} />
      </span>
    ) : (
      <CardThumb card={found.card} finish={found.finish} className="w-12" />
    );
  return <ItemPreview subject={showcaseSubject(item)} name={name} size="chip" />;
}

/**
 * Your own showcase, a short strip on top of the Collection: the same rarest things that float beside
 * your figure, with one line saying nobody has to choose them. Nothing while loading, on an error or
 * when there is nothing yet.
 */
export function OwnShowcase({ name }: { name: string }) {
  const items = useShowcase().data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <section
      aria-label="Your showcase"
      data-testid="own-showcase"
      data-plate
      className="flex flex-col gap-2 rounded-xl bg-layer-1 p-3"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 className="text-14 font-semibold">Showcase</h2>
        <p className="text-12 text-secondary">{SHOWCASE_NOTE}</p>
      </div>
      <ul className="flex gap-3 overflow-x-auto pb-1">
        {items.map((item) => (
          <li key={`${item.kind}:${item.ref}`} className="flex shrink-0 items-center gap-2 rounded-lg bg-surface-1 p-2">
            <ShowcaseChip item={item} name={name} inspect />
            <span className="flex max-w-40 min-w-0 flex-col">
              <span className="truncate text-13 font-medium">{item.label}</span>
              <span className="truncate text-12 text-secondary">{item.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Someone's showcase, read only, for a profile page. Renders nothing while loading, on an error and
 * when there is nothing to show, so a profile without a showcase shows no empty box. On your own
 * profile (`own`) it carries the line about where it comes from.
 */
export function ProfileShowcase({ sub, name, own = false }: { sub: string; name: string; own?: boolean }) {
  const query = useShowcaseOf(sub);
  const items = query.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <section
      aria-label="Showcase"
      data-testid="profile-showcase"
      data-plate
      className="flex flex-col gap-2 rounded-xl bg-layer-1 p-4"
    >
      <h2 className="text-14 font-semibold">Showcase</h2>
      {own && <p className="-mt-1 text-12 text-secondary">{SHOWCASE_NOTE}</p>}
      <ul className="flex flex-wrap gap-3">
        {items.map((item) => (
          <li
            key={`${item.kind}:${item.ref}`}
            className="flex min-w-0 max-w-full items-center gap-3 rounded-lg bg-surface-1 p-2"
          >
            <ShowcaseChip item={item} name={name} inspect />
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
