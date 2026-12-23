import { inventoryItem, titleDef, type PackRarity } from "@plaza/contracts";
import { useEffect, useRef, useState } from "react";
import { paintItem } from "../../features/lobby/world-items";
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

/** An inventory item's own art on a small canvas. */
function GadgetArt({ id, px }: { id: string; px: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState(false);
  const item = inventoryItem(id);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext?.("2d");
    if (!canvas || !ctx || !item) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = px * dpr;
    canvas.height = px * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale((px * dpr) / 28, (px * dpr) / 28);
    paintItem(ctx, item);
    setPainted(true);
  }, [item, px]);
  return (
    <span className="relative grid place-items-center" style={{ width: px, height: px }} aria-hidden>
      <canvas ref={ref} style={{ width: px, height: px }} className={cn(!painted && "hidden")} />
      {!painted && <span className="text-24">{item?.emoji ?? "?"}</span>}
    </span>
  );
}

const GADGET_PX: Record<PreviewSize, number> = { chip: 40, tile: 72, large: 150 };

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
        <GadgetArt id={id} px={GADGET_PX[size]} />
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
