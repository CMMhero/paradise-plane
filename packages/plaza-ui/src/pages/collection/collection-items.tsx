import type { EquippedStyles } from "@plaza/contracts";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { countOwned, rarityColor, rarityLabel, type StyleKind, type ViewItem } from "./collection-model";
import { ProgressRing } from "./progress-ring";
import { fieldTitle, STYLE_SINGULAR } from "./style-labels";
import { StylePreview } from "./style-preview";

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

/** What an item is: its name, rarity, state and what opens it. The buttons come in as `actions`. */
export function ItemTile({ item, actions }: { item: ViewItem; actions?: React.ReactNode }) {
  const color = rarityColor(item.rarity);
  return (
    <li
      data-testid="collection-item"
      data-item={item.id}
      data-owned={item.owned}
      data-rarity={item.rarity}
      className={cn(
        "flex flex-col gap-2 rounded-xl border-l-4 bg-surface-1 p-3",
        !item.owned && "opacity-70",
        item.equipped && "ring-2 ring-accent-strong/60",
      )}
      style={{ borderLeftColor: color } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-14 font-medium">{item.name}</span>
          <span className="text-12 font-semibold" style={{ color }}>
            {rarityLabel(item.rarity)}
          </span>
        </div>
        {item.equipped && <Badge>Worn</Badge>}
        {!item.equipped && item.owned && <Badge variant="secondary">Owned</Badge>}
      </div>
      {!item.owned && (
        <p className="text-12 text-secondary" data-testid="item-requirement">
          Locked: {item.requirement}
        </p>
      )}
      {item.seasons.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Won in">
          {item.seasons.map((season) => (
            <li key={season.season}>
              <Badge variant="outline">{season.label}</Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1">
        {item.grandfathered && <Badge variant="outline">Kept from before</Badge>}
        {item.animated && <Badge variant="ghost">Animated</Badge>}
      </div>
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

/** Items of one style kind (border, name style, card style, background) with Preview and Equip. */
export function StyleSection({
  kind,
  heading,
  items,
  wearing,
  name,
  onEquip,
  pending,
  all,
}: {
  kind: StyleKind;
  heading: string;
  items: readonly ViewItem[];
  wearing: EquippedStyles;
  name: string;
  onEquip: (kind: StyleKind, id: string) => void;
  pending: boolean;
  /** The whole section when `items` is a filtered view of it: the header counts the whole. */
  all?: readonly ViewItem[];
}) {
  const [preview, setPreview] = useState<ViewItem | null>(null);
  const { owned, total } = countOwned(all ?? items);
  return (
    <section className="flex flex-col gap-3" aria-label={heading} data-testid={`section-${kind}`}>
      <SectionHead heading={heading} owned={owned} total={total} />
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ItemTile
            key={item.id}
            item={item}
            actions={
              <>
                <Button size="sm" variant="outline" onClick={() => setPreview(item)}>
                  Preview
                </Button>
                <Button
                  size="sm"
                  disabled={!item.owned || item.equipped || pending}
                  onClick={() => onEquip(kind, item.id)}
                >
                  {item.equipped ? "Worn" : "Equip"}
                </Button>
              </>
            }
          />
        ))}
      </ul>
      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
            <DialogDescription>
              How this {STYLE_SINGULAR[kind]} looks on you.
              {preview && !preview.owned ? ` Locked: ${preview.requirement}` : ""}
            </DialogDescription>
          </DialogHeader>
          {preview && <StylePreview name={name} wearing={wearing} override={{ kind, id: preview.id }} />}
        </DialogContent>
      </Dialog>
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
  const groups = new Map<string, ViewItem[]>();
  for (const item of items) {
    const field = item.field ?? "other";
    groups.set(field, [...(groups.get(field) ?? []), item]);
  }
  const { owned, total } = countOwned(all ?? items);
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
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {group.map((item) => (
                <ItemTile
                  key={item.id}
                  item={item}
                  actions={
                    item.owned ? (
                      <Button asChild size="sm" variant="outline">
                        <Link to={href("/lobby")}>Wear in lobby</Link>
                      </Button>
                    ) : undefined
                  }
                />
              ))}
            </ul>
          </div>
        );
      })}
      {items.length === 0 && <p className="text-13 text-secondary">Nothing to unlock here yet.</p>}
    </section>
  );
}
