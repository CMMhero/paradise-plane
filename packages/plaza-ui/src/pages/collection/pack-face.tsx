import { PACK_SPECS, packTier, type PackKind } from "@plaza/contracts";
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

/** "Gold · Deluxe pack"; the God Pack is already its own name. */
export const packTitle = (kind: PackKind): string =>
  kind === "god" ? PACK_SPECS.god.label : `${PACK_SPECS[kind].tier} · ${PACK_SPECS[kind].label}`;

/** One silhouette per tier, on a 48 grid: shield, double-chevron shield, crown, gem, sunburst. */
const CREST: Record<PackKind, string> = {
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
 * A small sealed pack for lists and cards: the tier's material, crest, name and card count. Static
 * art, no animation; the opening stage draws the full wrapper.
 */
export function PackMini({ kind, className }: { kind: PackKind; className?: string }) {
  const spec = PACK_SPECS[kind];
  return (
    <div
      className={cn("tcg-root pk-mini", className)}
      data-testid="pack-mini"
      data-kind={kind}
      data-tier={packTier(kind)}
      role="img"
      aria-label={`${spec.label}, ${spec.tier}`}
    >
      <PackCrest kind={kind} />
      <b>{PACK_FACE[kind].badge}</b>
      <span>{spec.size} cards</span>
    </div>
  );
}
