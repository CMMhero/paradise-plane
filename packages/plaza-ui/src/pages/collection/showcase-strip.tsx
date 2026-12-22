import type { ShowcaseItem } from "@plaza/contracts";
import { showcaseCard } from "../../components/cards/card-ref";
import { CardThumb, InspectableCardThumb } from "../../components/cards/card-thumb";
import { useShowcaseOf } from "../../features/lobby/showcase-api";
import { ItemPreview, showcaseSubject } from "./item-preview";

/**
 * Showcase pieces shared by the lobby's Showcase menu (`features/lobby/showcase-panel.tsx`, where pins
 * are made and arranged) and profile pages. The Collection keeps only the "Show off" shortcut.
 */

/**
 * One pinned item small: the real card face for a card (rarity border, finish, glow), the item's own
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
      data-plate
      className="flex flex-col gap-2 rounded-xl bg-layer-1 p-4"
    >
      <h2 className="text-14 font-semibold">Showcase</h2>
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
