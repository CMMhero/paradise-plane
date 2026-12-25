import type { PackRarity } from "@plaza/contracts";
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

/**
 * The picture of one pack item: the figure wearing a look part, the style on a name or ring, the
 * title on a name plate, or an inventory item's own art. `name` is written into style previews.
 */
export function PackItemArt({
  itemKey,
  name,
  size = "tile",
  locked = false,
  detail = false,
  className,
}: {
  itemKey: string;
  name: string;
  size?: PreviewSize;
  locked?: boolean;
  /** Up close: it plays, see `ItemPreview`. */
  detail?: boolean;
  className?: string;
}) {
  const { kind, id } = packItemKind(itemKey);
  const subject = STYLE_KINDS.has(kind)
    ? { kind: kind as StyleKind, id }
    : { kind: "look" as const, id: kind === "item" ? `gadget:${id}` : itemKey };
  return (
    <ItemPreview subject={subject} name={name} size={size} locked={locked} detail={detail} className={className} />
  );
}
