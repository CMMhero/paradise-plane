import {
  COLLECTIONS_BY_GROUP,
  isItemGift,
  ITEM_PACK_KINDS,
  ITEM_PACK_SPECS,
  PACK_KINDS,
  PACK_SPECS,
  packSummary,
  type PackCategory,
  type PackKind,
} from "@plaza/contracts";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { ItemPackMini, PackMini, packSizeLine } from "../pages/collection/pack-face";
import type { StudioPack } from "./sandbox";
import "./studio.css";

/** "Flanges pack, L, 12 cards", "Wardrobe pack, 3 items". */
export const studioPackName = ({ kind, category }: StudioPack): string =>
  isItemGift(kind) ? `${ITEM_PACK_SPECS[kind].name}, ${ITEM_PACK_SPECS[kind].size} items` : packSummary(kind, category);

/** What a pack promises, one line. */
export const studioPackHint = ({ kind }: StudioPack): string =>
  isItemGift(kind) ? ITEM_PACK_SPECS[kind].blurb : PACK_SPECS[kind].hint;

/** The pack's own cover, small. */
export function StudioPackCover({ pack, className }: { pack: StudioPack; className?: string }) {
  return isItemGift(pack.kind) ? (
    <ItemPackMini kind={pack.kind} className={className} />
  ) : (
    <PackMini kind={pack.kind} category={pack.category} className={className} />
  );
}

function Tile({
  pack,
  selected,
  name,
  line,
  onPick,
}: {
  pack: StudioPack;
  selected: boolean;
  name: string;
  line?: string;
  onPick: (pack: StudioPack) => void;
}) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- a picture tile, not a button that looks like one
    <button
      type="button"
      aria-pressed={selected}
      aria-label={studioPackName(pack)}
      onClick={() => onPick(pack)}
      className={cn(
        "studio-tile flex min-w-0 flex-col items-center gap-1.5 rounded-xl border p-2 text-center focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none",
        selected ? "border-accent-strong bg-accent-subtle" : "border-transparent hover:bg-layer-1",
      )}
    >
      <StudioPackCover pack={pack} />
      <span className="flex max-w-full min-w-0 flex-col">
        <span className="line-clamp-2 text-13 font-medium text-primary">{name}</span>
        {line && <span className="truncate text-12 text-secondary">{line}</span>}
      </span>
    </button>
  );
}

function Shelf({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2" aria-label={name}>
      <h3 className="text-13 font-semibold text-primary">{name}</h3>
      <div className="studio-shelf">{children}</div>
    </section>
  );
}

/**
 * Every pack there is, by its real cover: the card pack sizes and the item packs, then the themes the chosen card
 * pack can come in. Needs no Plaza API, so a host form can use it on its own.
 */
export function StudioPackPicker({ value, onChange }: { value: StudioPack; onChange: (pack: StudioPack) => void }) {
  const cardKind: PackKind | null = isItemGift(value.kind) ? null : value.kind;
  const theme = (category: PackCategory, name: string) =>
    cardKind && (
      <Tile
        key={category ?? "mixed"}
        pack={{ kind: cardKind, category }}
        selected={value.category === category}
        name={name}
        onPick={onChange}
      />
    );
  return (
    <div className="plaza-app flex flex-col gap-5 text-primary" data-testid="studio-pack-picker">
      <Shelf name="Card packs">
        {PACK_KINDS.map((kind) => (
          <Tile
            key={kind}
            pack={{ kind, category: value.category }}
            selected={value.kind === kind}
            name={PACK_SPECS[kind].label}
            line={packSizeLine(kind)}
            onPick={onChange}
          />
        ))}
      </Shelf>
      <Shelf name="Item packs">
        {ITEM_PACK_KINDS.map((kind) => (
          <Tile
            key={kind}
            pack={{ kind, category: null }}
            selected={value.kind === kind}
            name={ITEM_PACK_SPECS[kind].name}
            line={`${ITEM_PACK_SPECS[kind].size} items`}
            onPick={onChange}
          />
        ))}
      </Shelf>
      {cardKind && (
        <div className="studio-themes flex flex-col gap-4 rounded-xl bg-surface-1" data-testid="studio-themes">
          <Shelf name="Theme">{theme(null, "Mixed")}</Shelf>
          {COLLECTIONS_BY_GROUP.map((group) => (
            <Shelf key={group.id} name={group.name}>
              {group.collections.map((collection) => theme(collection.id, collection.name))}
            </Shelf>
          ))}
        </div>
      )}
    </div>
  );
}
