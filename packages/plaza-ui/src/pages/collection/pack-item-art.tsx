import { titleDef, type PackRarity } from "@plaza/contracts";
import { ItemArt } from "../../features/lobby/item-art-view";
import { cn } from "../../lib/utils";
import { ItemPreview, type PreviewSize } from "./item-preview";
import type { StyleKind } from "./collection-model";

/** The rarity colours of pack items: the same scale as the cards and the cosmetics. */
export const PACK_RARITY_COLOUR: Record<PackRarity, string> = {
  common: "#aab2bd",
  uncommon: "#4fae7a",
  rare: "#4b8fe0",
  epic: "#a46be8",
  legendary: "#f0b94a",
};

const STYLE_KINDS = new Set<string>(["border", "name_style", "card_style", "background"]);

/** What a pack item key is: a look part, a profile style, a title or an inventory item. */
export function packItemKind(key: string): { kind: string; id: string } {
  const at = key.indexOf(":");
  return { kind: key.slice(0, at), id: key.slice(at + 1) };
}

/** An inventory item in its well, in CSS pixels. */
const GADGET_PX: Record<PreviewSize, number> = { chip: 44, tile: 78, large: 164 };

/**
 * The picture of one pack item: the figure wearing a look part, the style on a name or ring, the
 * title as text, or an inventory item's own art. `name` is written into style previews.
 */
export function PackItemArt({
  itemKey,
  name,
  size = "tile",
  locked = false,
  className,
}: {
  itemKey: string;
  name: string;
  size?: PreviewSize;
  locked?: boolean;
  className?: string;
}) {
  const { kind, id } = packItemKind(itemKey);
  if (kind === "item") {
    return (
      <div
        data-testid="pack-item-art"
        className={cn(
          "flex w-full items-center justify-center rounded-lg bg-layer-1 p-2",
          size === "large" ? "h-48" : size === "chip" ? "h-16" : "h-24",
          locked && "opacity-45 grayscale",
          className,
        )}
      >
        <ItemArt id={id} size={GADGET_PX[size]} idle={size === "large" && !locked} />
      </div>
    );
  }
  if (kind === "title") {
    return (
      <div
        data-testid="pack-item-art"
        className={cn(
          "flex w-full flex-col items-center justify-center rounded-lg bg-layer-1 p-2 text-center",
          size === "large" ? "h-48" : size === "chip" ? "h-16" : "h-24",
          locked && "opacity-45 grayscale",
          className,
        )}
      >
        <span className={cn("font-semibold", size === "large" ? "text-18" : "text-13")}>{name}</span>
        <span className={cn("text-secondary", size === "large" ? "text-16" : "text-12")}>
          {titleDef(id)?.name ?? id}
        </span>
      </div>
    );
  }
  const subject = STYLE_KINDS.has(kind) ? { kind: kind as StyleKind, id } : { kind: "look" as const, id: itemKey };
  return <ItemPreview subject={subject} name={name} size={size} locked={locked} className={className} />;
}
