import { useState } from "react";
import { Link } from "react-router";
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

export type TileState = "worn" | "owned" | "locked";
const STATE_LABEL: Record<TileState, string> = { worn: "Worn", owned: "Owned", locked: "Locked" };

/**
 * The one tile every collectible list uses (borders, styles, looks, achievements): a preview, a name, and one
 * quiet line under it (`caption`, then the state). The whole tile is a single 44px+ button that opens the detail
 * dialog; every action lives there, so all lists look and behave the same.
 */
export function CollectTile({
  preview,
  title,
  label,
  caption,
  captionColor,
  state,
  stateLabel,
  onOpen,
  testId = "collection-item",
  data,
}: {
  preview: React.ReactNode;
  title: string;
  /** The accessible name, without "Open details". */
  label: string;
  /** What the second line says: a rarity, a progress. */
  caption?: string;
  captionColor?: string;
  state: TileState;
  /** Replaces the state's word (achievements say Earned). */
  stateLabel?: string;
  onOpen: () => void;
  testId?: string;
  data?: Record<string, string | boolean | undefined>;
}) {
  const attrs = Object.fromEntries(Object.entries(data ?? {}).map(([key, value]) => [`data-${key}`, value]));
  return (
    <li
      data-testid={testId}
      data-state={state}
      {...attrs}
      className="min-w-0 [contain-intrinsic-size:auto_170px] [content-visibility:auto]"
    >
      {/* oxlint-disable-next-line react/forbid-elements -- a whole tile is the tap target; Button's chrome does not fit */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${label}. Open details`}
        className={cn(
          "flex h-full w-full min-w-0 flex-col gap-2 rounded-xl border bg-surface-1 p-2 text-left outline-none transition-colors hover:bg-layer-1 focus-visible:ring-2 focus-visible:ring-accent-strong/60 sm:p-2.5",
          state === "worn" && "border-accent-strong",
        )}
      >
        {preview}
        <span className="flex min-w-0 flex-col px-0.5">
          <span className="truncate text-14 font-medium">{title}</span>
          <span className="flex items-center gap-1.5 truncate text-12 text-secondary">
            {caption && (
              <span className="truncate font-medium" style={captionColor ? { color: captionColor } : undefined}>
                {caption}
              </span>
            )}
            {caption && <span aria-hidden>·</span>}
            <span className={cn(state === "worn" && "font-medium text-primary")}>
              {stateLabel ?? STATE_LABEL[state]}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

/** A style, look or border as a tile. Its rarity is the caption; its state is worn, owned or locked. */
export function ItemTile({ item, subject, onOpen }: { item: ViewItem; subject: PreviewSubject; onOpen: () => void }) {
  const { name } = useCollectionActions();
  return (
    <CollectTile
      preview={<ItemPreview subject={subject} name={name} locked={!item.owned} />}
      title={item.name}
      label={`${item.name}, ${rarityLabel(item.rarity)}, ${item.equipped ? "worn" : item.owned ? "owned" : "locked"}`}
      caption={rarityLabel(item.rarity)}
      captionColor={rarityColor(item.rarity)}
      state={item.equipped ? "worn" : item.owned ? "owned" : "locked"}
      onOpen={onOpen}
      data={{ item: item.id, owned: item.owned, rarity: item.rarity }}
    />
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
export const GRID = "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4";

/** The Equip button of a style, in its detail dialog. */
function EquipButton({ kind, item }: { kind: StyleKind; item: ViewItem }) {
  const { onEquip, equipPending } = useCollectionActions();
  return (
    <Button disabled={!item.owned || item.equipped || equipPending} onClick={() => onEquip(kind, item.id)}>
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
          <ItemTile key={item.id} item={item} subject={{ kind, id: item.id }} onOpen={() => setOpen(item.id)} />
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
