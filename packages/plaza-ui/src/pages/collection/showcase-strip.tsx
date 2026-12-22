import { ALL_CARD_BY_ID, type ShowcaseItem } from "@plaza/contracts";
import { cardArtUrl } from "../../components/cards/card-art";
import { useShowcaseOf } from "../../features/lobby/showcase-api";
import { ItemPreview, showcaseSubject } from "./item-preview";

/**
 * Showcase pieces shared by the lobby's Showcase menu (`features/lobby/showcase-panel.tsx`, where pins
 * are made and arranged) and profile pages. The Collection keeps only the "Show off" shortcut.
 */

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
