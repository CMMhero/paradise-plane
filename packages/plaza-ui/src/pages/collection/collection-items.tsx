import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { countOwned, rarityColor, rarityLabel, type StyleKind, type ViewItem } from "./collection-model";
import { CollectibleDetail } from "./collectible-detail";
import { useCollectionActions } from "./collection-context";
import { lookDetail, styleDetail } from "./detail-data";
import { ItemPreview, type PreviewSubject } from "./item-preview";
import { ProgressRing } from "./progress-ring";
import { fieldTitle } from "./style-labels";

/** One section header: its title, `owned / total` and a small ring. */
export function SectionHead({ heading, owned, total }: { heading: string; owned: number; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <ProgressRing value={total === 0 ? 1 : owned / total} size={36} stroke={3} label={`${owned} of ${total}`} />
      <div className="flex flex-col">
        <h2 className="text-14 font-semibold">{heading}</h2>
        <span className="text-12 text-secondary tabular-nums">
          {owned} of {total} collected
        </span>
      </div>
    </div>
  );
}

/**
 * What an item is, as a tile: its preview, name, rarity, state and what opens it. The whole top of the tile
 * is one 44px+ button that opens the detail dialog (no hover needed); the quick actions sit under it.
 */
export function ItemTile({
  item,
  subject,
  onOpen,
  actions,
}: {
  item: ViewItem;
  subject: PreviewSubject;
  onOpen: () => void;
  actions?: React.ReactNode;
}) {
  const { name } = useCollectionActions();
  const color = rarityColor(item.rarity);
  return (
    <li
      data-testid="collection-item"
      data-item={item.id}
      data-owned={item.owned}
      data-rarity={item.rarity}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-xl border-l-4 bg-surface-1 p-2 [contain-intrinsic-size:auto_210px] [content-visibility:auto] sm:p-3",
        item.equipped && "ring-2 ring-accent-strong/60",
      )}
      style={{ borderLeftColor: color } as CSSProperties}
    >
      {/* oxlint-disable-next-line react/forbid-elements -- a whole tile is the tap target; Button's chrome does not fit */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${item.name}, ${rarityLabel(item.rarity)}${item.owned ? "" : ", locked"}. Open details`}
        className="flex min-w-0 flex-col gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-strong/60"
      >
        <ItemPreview subject={subject} name={name} locked={!item.owned} />
        <span className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-14 font-medium">{item.name}</span>
            <span className="text-12 font-semibold" style={{ color }}>
              {rarityLabel(item.rarity)}
            </span>
          </span>
          {item.equipped && <Badge>Worn</Badge>}
          {!item.equipped && item.owned && <Badge variant="secondary">Owned</Badge>}
        </span>
        {!item.owned && (
          <span className="text-12 text-secondary" data-testid="item-requirement">
            Locked: {item.requirement}
          </span>
        )}
      </button>
      {(item.seasons.length > 0 || item.grandfathered || item.animated) && (
        <div className="flex flex-wrap items-center gap-1">
          {item.seasons.map((season) => (
            <Badge key={season.season} variant="outline">
              {season.label}
            </Badge>
          ))}
          {item.grandfathered && <Badge variant="outline">Kept from before</Badge>}
          {item.animated && <Badge variant="ghost">Animated</Badge>}
        </div>
      )}
      {actions && <div className="mt-auto flex flex-wrap gap-2 pt-1">{actions}</div>}
    </li>
  );
}

/** The shared error line under a section. */
export function InlineError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-13 text-danger-primary">
      {message}
    </p>
  ) : null;
}

/** The responsive grid every collectible list shares: two columns on a phone. */
export const GRID = "grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4";

/** The Equip button of a style, shared by its tile and its detail dialog. */
function EquipButton({ kind, item, size }: { kind: StyleKind; item: ViewItem; size?: "sm" }) {
  const { onEquip, equipPending } = useCollectionActions();
  return (
    <Button size={size} disabled={!item.owned || item.equipped || equipPending} onClick={() => onEquip(kind, item.id)}>
      {item.equipped ? "Worn" : "Equip"}
    </Button>
  );
}

/** Items of one style kind (border, name style, card style, background): a preview tile each, detail on tap. */
export function StyleSection({
  kind,
  heading,
  items,
  all,
}: {
  kind: StyleKind;
  heading: string;
  items: readonly ViewItem[];
  /** The whole section when `items` is a filtered view of it: the header counts the whole. */
  all?: readonly ViewItem[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const { owned, total } = countOwned(all ?? items);
  const current = (all ?? items).find((item) => item.id === open) ?? null;
  return (
    <section className="flex flex-col gap-3" aria-label={heading} data-testid={`section-${kind}`}>
      <SectionHead heading={heading} owned={owned} total={total} />
      <ul className={GRID}>
        {items.map((item) => (
          <ItemTile
            key={item.id}
            item={item}
            subject={{ kind, id: item.id }}
            onOpen={() => setOpen(item.id)}
            actions={<EquipButton kind={kind} item={item} size="sm" />}
          />
        ))}
      </ul>
      <CollectibleDetail
        data={current && styleDetail(kind, current, <EquipButton kind={kind} item={current} />)}
        onClose={() => setOpen(null)}
      />
    </section>
  );
}

/** Lobby look parts, grouped by field. They are worn in the lobby customiser, so the action is a link. */
export function LookSection({
  items,
  all,
}: {
  items: readonly (ViewItem & { field?: string })[];
  /** The whole section when `items` is a filtered view of it: the header counts the whole. */
  all?: readonly ViewItem[];
}) {
  const { href } = usePlazaLocation();
  const [open, setOpen] = useState<string | null>(null);
  const groups = new Map<string, ViewItem[]>();
  for (const item of items) {
    const field = item.field ?? "other";
    groups.set(field, [...(groups.get(field) ?? []), item]);
  }
  const { owned, total } = countOwned(all ?? items);
  const current = (all ?? items).find((item) => item.id === open) ?? null;
  const wear = (item: ViewItem) =>
    item.owned ? (
      <Button asChild size="sm" variant="outline">
        <Link to={href("/lobby")}>Wear in lobby</Link>
      </Button>
    ) : undefined;
  return (
    <section className="flex flex-col gap-4" aria-label="Lobby look" data-testid="section-cosmetics">
      <SectionHead heading="Lobby look" owned={owned} total={total} />
      {[...groups].map(([field, group]) => {
        const part = countOwned(group);
        return (
          <div key={field} className="flex flex-col gap-2">
            <h3 className="text-13 font-semibold text-secondary">
              {fieldTitle(field)} ({part.owned}/{part.total})
            </h3>
            <ul className={GRID}>
              {group.map((item) => (
                <ItemTile
                  key={item.id}
                  item={item}
                  subject={{ kind: "look", id: item.id }}
                  onOpen={() => setOpen(item.id)}
                  actions={wear(item)}
                />
              ))}
            </ul>
          </div>
        );
      })}
      {items.length === 0 && <p className="text-13 text-secondary">Nothing to unlock here yet.</p>}
      <CollectibleDetail data={current && lookDetail(current, wear(current))} onClose={() => setOpen(null)} />
    </section>
  );
}
