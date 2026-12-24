import type { InventoryItemDef } from "@plaza/contracts";
import { paintItem } from "./world-items";

type Ctx = CanvasRenderingContext2D;
/** What an item's still art really covers, in its own drawing units: its centre and longer side. */
export type ItemBox = { x: number; y: number; side: number };

/** The items are drawn in a 24 unit box, but some reach over it: this much is looked at, at this density. */
const WINDOW = 44;
const DENSITY = 3;
/** Fainter than this is a shadow's or a glow's edge, not the item. */
const SOLID = 40;
const WHOLE: ItemBox = { x: 0, y: 0, side: 26 };

/** The box round every pixel of an RGBA picture `side` pixels square that is not (nearly) clear; null for none. */
export function solidBox(
  data: ArrayLike<number>,
  side: number,
): { left: number; top: number; right: number; bottom: number } | null {
  let left = side;
  let top = side;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      if (data[(y * side + x) * 4 + 3]! < SOLID) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
  return right < 0 ? null : { left, top, right: right + 1, bottom: bottom + 1 };
}

const boxes = new Map<string, ItemBox>();

function boxOf(item: Pick<InventoryItemDef, "id" | "play">): ItemBox {
  const known = boxes.get(item.id);
  if (known) return known;
  const side = WINDOW * DENSITY;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let box = WHOLE;
  if (ctx) {
    ctx.setTransform(DENSITY, 0, 0, DENSITY, side / 2, side / 2);
    paintItem(ctx, item);
    const found = solidBox(ctx.getImageData(0, 0, side, side).data, side);
    if (found)
      box = {
        x: (found.left + found.right) / 2 / DENSITY - WINDOW / 2,
        y: (found.top + found.bottom) / 2 / DENSITY - WINDOW / 2,
        side: Math.max(found.right - found.left, found.bottom - found.top) / DENSITY,
      };
  }
  boxes.set(item.id, box);
  return box;
}

/**
 * Paints `item` into a square of `px` device pixels at the canvas origin, scaled so that every item, the thin
 * paper crane and the fat duck alike, fills the same share of it (`fill`).
 */
export function paintItemFitted(ctx: Ctx, item: Pick<InventoryItemDef, "id" | "play">, px: number, fill = 0.92) {
  const box = boxOf(item);
  const k = (px * fill) / box.side;
  ctx.setTransform(k, 0, 0, k, px / 2 - box.x * k, px / 2 - box.y * k);
  paintItem(ctx, item);
}
