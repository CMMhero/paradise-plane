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
import { CardCover, ItemCover, shortName, shortSize } from "./pack-cover";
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

/** The words on a small pack: its name, as big as it fits, and one line under it. */
function MiniWords({ name, category, line }: { name: string; category?: PackCategory; line: string }) {
  const lines = shortName(name, category);
  return (
    <span className="pk-mini-words">
      <b style={{ fontSize: `${shortSize(lines)}cqw` }}>
        {lines.map((words) => (
          <span key={words}>{words}</span>
        ))}
      </b>
      <small>{line}</small>
    </span>
  );
}

/**
 * A small sealed pack for lists and cards, in the same booster shape as the stage wrapper: the
 * tier's material, crimped ends, the cards it holds, name, size letter and card count. Static art, no
 * animation; the opening stage draws the full wrapper.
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
  const name = category ? packCategoryName(category) : PACK_FACE[kind].badge;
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
        <CardCover category={category} kind={kind} />
        <MiniWords name={name} category={category} line={packSizeLine(kind)} />
      </div>
    </div>
  );
}

/**
 * The item packs' emblems, on the same 48 grid as the tier crests, each a thing from the pack: a shirt for the
 * Wardrobe pack, a toy robot for the Gadget pack, a ring over a name plate for the Style pack.
 */
const ITEM_CREST: Record<ItemPackKind, string> = {
  wardrobe: "M17 6h14l11 7-5 9-5-3v23H16V19l-5 3-5-9ZM20 6a4 4 0 0 0 8 0Z",
  gadget:
    "M22 3h4v5h9a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V13a5 5 0 0 1 5-5h9ZM17 15a4 4 0 1 0 0 8 4 4 0 1 0 0-8ZM31 15a4 4 0 1 0 0 8 4 4 0 1 0 0-8ZM16 27h16v3H16ZM3 17h3v9H3ZM42 17h3v9h-3ZM14 37h20v8H14Z",
  style:
    "M24 2a14 14 0 1 0 0 28 14 14 0 1 0 0-28ZM24 7a9 9 0 1 1 0 18 9 9 0 1 1 0-18ZM7 33h34a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM12 37v4h24v-4Z",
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
        <ItemCover kind={kind} />
        <MiniWords name={word} line={`${spec.size} items`} />
      </div>
    </div>
  );
}
