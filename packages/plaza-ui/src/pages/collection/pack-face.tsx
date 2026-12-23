import {
  ITEM_PACK_SPECS,
  PACK_SPECS,
  packCategoryName,
  packTier,
  type ItemPackKind,
  type PackCategory,
  type PackKind,
} from "@plaza/contracts";
import { cn } from "../../lib/utils";
import "./pack-stage.css";

/** What a sealed pack says about itself, and how loudly it opens, per kind. */
export type PackFace = {
  /** The tier name badge on the wrapper. */
  badge: string;
  /** The short line in the pill at the foot when the pack has no note of its own. */
  foot: string;
  /** The tear: how many particles fly, how hard, and in which colours. Scales with the tier. */
  burst: { count: number; power: number; colors: readonly string[] };
};

export const PACK_FACE: Record<PackKind, PackFace> = {
  mini: {
    badge: "BRONZE",
    foot: "A QUICK PULL",
    burst: { count: 8, power: 0.5, colors: ["#d99a5b", "#f6c995"] },
  },
  standard: {
    badge: "BRONZE",
    foot: "1 PACK EVERY LEVEL",
    burst: { count: 14, power: 0.6, colors: ["#d99a5b", "#f6c995"] },
  },
  premium: {
    badge: "SILVER",
    foot: "EVERY FIFTH LEVEL",
    burst: { count: 40, power: 0.85, colors: ["#e9edf5", "#c9b8ff", "#9aa6c8"] },
  },
  deluxe: {
    badge: "GOLD",
    foot: "DELUXE EDITION",
    burst: { count: 80, power: 1.05, colors: ["#ffd86b", "#fff3c4", "#e0a02a"] },
  },
  elite: {
    badge: "PLATINUM",
    foot: "ELITE EDITION",
    burst: { count: 130, power: 1.25, colors: ["#f4fbff", "#aee3ff", "#c9b8ff", "#ffffff"] },
  },
  god: {
    badge: "GOD PACK",
    foot: "THE RAREST PACK",
    burst: {
      count: 220,
      power: 1.5,
      colors: ["#ff2a6d", "#ffcf3a", "#3affb0", "#3ac8ff", "#b13aff", "#fff6d2"],
    },
  },
};

/**
 * "Gold · Deluxe pack" for a Mixed pack, "Flanges pack · L" for a category pack; the God Pack is
 * already its own name.
 */
export function packTitle(kind: PackKind, category: PackCategory = null): string {
  const { sizeLabel } = PACK_SPECS[kind];
  if (category) return `${packCategoryName(category)} pack${sizeLabel === "God" ? "" : ` · ${sizeLabel}`}`;
  return kind === "god" ? PACK_SPECS.god.label : `${PACK_SPECS[kind].tier} · ${PACK_SPECS[kind].label}`;
}

/** "L · 12 cards", "10 cards" for the God Pack. */
export function packSizeLine(kind: PackKind): string {
  const { sizeLabel, size } = PACK_SPECS[kind];
  return sizeLabel === "God" ? `${size} cards` : `${sizeLabel} · ${size} cards`;
}

/** One silhouette per tier, on a 48 grid: shield, double-chevron shield, crown, gem, sunburst. */
const CREST: Record<PackKind, string> = {
  mini: "M24 8 38 13v10c0 8-6 14-14 17C16 37 10 31 10 23V13Z",
  standard: "M24 4 40 10v13c0 10-7 17-16 21C15 40 8 33 8 23V10Z",
  premium:
    "M24 4 40 10v13c0 10-7 17-16 21C15 40 8 33 8 23V10ZM14 17l10 7 10-7v5l-10 7-10-7ZM14 25l10 7 10-7v4l-10 7-10-7Z",
  deluxe: "M5 38 3 14l12 10 9-15 9 15 12-10-2 24ZM8 41h32v4H8Z",
  elite: "M24 3 44 18 24 45 4 18ZM24 12 30 18 24 36 18 18Z",
  god: "M24 2l4.6 11.5L40 8l-5.5 11.4L46 24l-11.5 4.6L40 40l-11.4-5.5L24 46l-4.6-11.5L8 40l5.5-11.4L2 24l11.5-4.6L8 8l11.4 5.5ZM24 17a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z",
};

/** The tier's emblem. Colour and emboss come from the pack's CSS. */
export function PackCrest({ kind, className }: { kind: PackKind; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("tcg-pk-crest", className)}>
      <path fill="currentColor" fillRule="evenodd" d={CREST[kind]} />
    </svg>
  );
}

/**
 * A small sealed pack for lists and cards, in the same booster shape as the stage wrapper: the
 * tier's material, crimped ends, crest, name and card count. Static art, no animation; the opening
 * stage draws the full wrapper.
 */
export function PackMini({
  kind,
  category = null,
  className,
}: {
  kind: PackKind;
  category?: PackCategory;
  className?: string;
}) {
  const spec = PACK_SPECS[kind];
  return (
    <div
      className={cn("tcg-root pk-mini", className)}
      data-testid="pack-mini"
      data-kind={kind}
      data-tier={packTier(kind)}
      data-category={category ?? "mixed"}
      role="img"
      aria-label={`${category ? `${packCategoryName(category)} pack` : spec.label}, ${spec.tier}, ${packSizeLine(kind)}`}
    >
      <div className="pk-mini-body">
        <PackCrest kind={kind} />
        <b>{category ? packCategoryName(category).toUpperCase() : PACK_FACE[kind].badge}</b>
        <span>{packSizeLine(kind)}</span>
      </div>
    </div>
  );
}

/**
 * The item packs' emblems (2.44), on the same 48 grid as the tier crests: a shirt for the Wardrobe
 * pack, a gear for the Gadget pack, a four-point sparkle for the Style pack.
 */
const ITEM_CREST: Record<ItemPackKind, string> = {
  wardrobe: "M17 6h14l11 7-5 9-5-3v23H16V19l-5 3-5-9ZM20 6a4 4 0 0 0 8 0Z",
  gadget:
    "M21 3h6l1 5 4 2 4-3 4 4-3 4 2 4 5 1v6l-5 1-2 4 3 4-4 4-4-3-4 2-1 5h-6l-1-5-4-2-4 3-4-4 3-4-2-4-5-1v-6l5-1 2-4-3-4 4-4 4 3 4-2ZM24 17a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z",
  style: "M24 2c2 12 8 18 20 22-12 4-18 10-20 22-2-12-8-18-20-22C16 20 22 14 24 2Z",
};

/** An item pack's emblem. Colour and emboss come from the pack's CSS, like `PackCrest`. */
export function ItemPackCrest({ kind, className }: { kind: ItemPackKind; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("tcg-pk-crest", className)}>
      <path fill="currentColor" fillRule="evenodd" d={ITEM_CREST[kind]} />
    </svg>
  );
}

/**
 * A small sealed item pack, the same booster as `PackMini` (crimped ends, sheen, one centred
 * emblem, a short name and one small line), in the kind's own material.
 */
export function ItemPackMini({ kind, className }: { kind: ItemPackKind; className?: string }) {
  const spec = ITEM_PACK_SPECS[kind];
  const word = spec.name.replace(/ pack$/i, "");
  return (
    <div
      className={cn("tcg-root pk-mini", className)}
      data-testid="item-pack-mini"
      data-kind={kind}
      role="img"
      aria-label={`${spec.name}, ${spec.size} items`}
    >
      <div className="pk-mini-body">
        <ItemPackCrest kind={kind} />
        <b>{word.toUpperCase()}</b>
        <span>{spec.size} items</span>
      </div>
    </div>
  );
}
