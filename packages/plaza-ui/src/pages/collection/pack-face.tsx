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
import { PackCover } from "./pack-cover";
import "./pack-stage.css";

/** What a sealed pack says about itself, and how loudly it opens, per kind. */
export type PackFace = {
  /** The tier name badge on the wrapper. */
  badge: string;
  /** The tear: how many particles fly, how hard, and in which colours. Scales with the tier. */
  burst: { count: number; power: number; colors: readonly string[] };
};

export const PACK_FACE: Record<PackKind, PackFace> = {
  mini: {
    badge: "BRONZE",
    burst: { count: 8, power: 0.5, colors: ["#d99a5b", "#f6c995"] },
  },
  standard: {
    badge: "BRONZE",
    burst: { count: 14, power: 0.6, colors: ["#d99a5b", "#f6c995"] },
  },
  premium: {
    badge: "SILVER",
    burst: { count: 40, power: 0.85, colors: ["#e9edf5", "#c9b8ff", "#9aa6c8"] },
  },
  deluxe: {
    badge: "GOLD",
    burst: { count: 80, power: 1.05, colors: ["#ffd86b", "#fff3c4", "#e0a02a"] },
  },
  elite: {
    badge: "PLATINUM",
    burst: { count: 130, power: 1.25, colors: ["#f4fbff", "#aee3ff", "#c9b8ff", "#ffffff"] },
  },
  god: {
    badge: "GOD PACK",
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

/**
 * A small sealed pack for lists and cards, in the same booster shape as the stage wrapper: the
 * tier's material, crimped ends, its set's picture. Static art, no
 * animation; the opening stage draws the full wrapper.
 */
export function PackMini({
  kind,
  category = null,
  className,
  large = false,
}: {
  kind: PackKind;
  category?: PackCategory;
  className?: string;
  /** Shown big enough for the large picture and the card count on it (a dialog). */
  large?: boolean;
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
        <PackCover category={category} kind={kind} large={large} />
        {large && <small className="pk-mini-count">{packSizeLine(kind)}</small>}
      </div>
    </div>
  );
}

/**
 * A small sealed item pack, the same booster as `PackMini` (crimped ends, sheen, its picture),
 * in the kind's own material.
 */
export function ItemPackMini({ kind, className }: { kind: ItemPackKind; className?: string }) {
  const spec = ITEM_PACK_SPECS[kind];
  return (
    <div
      className={cn("tcg-root pk-mini", className)}
      data-testid="item-pack-mini"
      data-kind={kind}
      role="img"
      aria-label={`${spec.name}, ${spec.size} items`}
    >
      <div className="pk-mini-body">
        <PackCover kind={kind} />
      </div>
    </div>
  );
}
