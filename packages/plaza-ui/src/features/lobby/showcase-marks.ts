import {
  emblemMarkup,
  inventoryItem,
  medalSvg,
  type EmblemId,
  type ShowcaseItem,
  type ShowcaseKind,
} from "@plaza/contracts";
import { metalOf } from "../../components/achievements/medal-metal";
import type { CupTone } from "../../components/cards/trophy-cup";
import { cachedThumb, Lru, requestThumb } from "./avatar-thumbs";
import { paintItemFitted } from "./item-fit";

/** Things that are worn, not held: too small to show on a face beside the figure, so each kind has an emblem. */
const WORN: Partial<Record<ShowcaseKind, EmblemId>> = {
  look: "shirt",
  border: "circle-user-round",
  name_style: "letter-tile",
  card_style: "id-card",
  background: "image",
  cover: "book",
  card: "playing-cards-fan",
};

export type ShowcaseMark =
  | { kind: "item"; id: string }
  | { kind: "medal"; code: string }
  | { kind: "trophy"; tone: CupTone }
  | { kind: "emblem"; markup: string };

/** What a showcase item is drawn as when there is only room for a small picture. */
export function showcaseMark(item: Pick<ShowcaseItem, "kind" | "ref" | "tone">): ShowcaseMark {
  if (item.kind === "item") return { kind: "item", id: item.ref };
  // An achievement's ref is `<code>:<tier>`, a badge's its code.
  if (item.kind === "achievement" || item.kind === "badge") return { kind: "medal", code: item.ref.split(":")[0]! };
  if (item.kind === "trophy")
    return {
      kind: "trophy",
      tone: item.ref.startsWith("trophy_division")
        ? "division"
        : item.tone === "silver" || item.tone === "bronze"
          ? item.tone
          : "gold",
    };
  return { kind: "emblem", markup: emblemMarkup(WORN[item.kind] ?? "star") };
}

// ---------------------------------------------------------------------------------------------
// The same on the lobby canvas
// ---------------------------------------------------------------------------------------------

/** The chips are about 16 room units across; this stays sharp at the closest zoom on a dense screen. */
const CHIP_PX = 256;
const chips = new Lru<CanvasImageSource | null>(120);

/** An SVG as a bitmap, once: drawing the image itself would make the browser rasterise it every frame. */
function rasterise(key: string, svg: string) {
  if (typeof Image !== "function" || typeof document === "undefined") return;
  const image = new Image();
  image.addEventListener("load", () => {
    const canvas = document.createElement("canvas");
    canvas.width = CHIP_PX;
    canvas.height = CHIP_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, CHIP_PX, CHIP_PX);
    chips.set(key, canvas);
  });
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** The picture for a chip beside a figure, or null while it is being made (one to a few frames). */
export function chipPicture(item: ShowcaseItem): CanvasImageSource | null {
  const key = `${item.kind}|${item.ref}|${item.tone}`;
  const made = chips.get(key);
  if (made !== undefined) return made;
  // Marked before the work starts, so it is asked for once.
  chips.set(key, null);
  const mark = showcaseMark(item);
  if (mark.kind === "item") {
    const def = inventoryItem(mark.id);
    const thumb = `item|${mark.id}|${CHIP_PX}`;
    if (def)
      requestThumb(
        thumb,
        CHIP_PX,
        (ctx, px) => paintItemFitted(ctx, def, px),
        () => chips.set(key, cachedThumb(thumb) ?? null),
      );
    return null;
  }
  const size = ` width="${CHIP_PX}" height="${CHIP_PX}"`;
  rasterise(
    key,
    mark.kind === "emblem"
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${size} fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${mark.markup}</svg>`
      : medalSvg(
          {
            code: mark.kind === "medal" ? mark.code : item.ref.split(":")[0]!,
            metal: metalOf(item.tone),
          },
          size,
        ),
  );
  return null;
}

/** For tests. */
export const resetChipPictures = () => chips.clear();
