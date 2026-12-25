import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useCosmeticsArt } from "./cosmetics-art";
import "./cosmetics.css";
import "./cosmetics-borders.css";

/**
 * Borders with art that needs a thicker ring (gear teeth, koi, bolts). The ring is the box the art
 * lives in, so these take a share more of it; `PersonAvatar` reads the same width, so the whole
 * avatar keeps its size.
 */
const THICK: Record<string, number> = {
  common: 1.4,
  uncommon: 1.4,
  rare: 1.5,
  epic: 1.5,
  legendary: 1.5,
  mythic: 1.4,
  "gradient-dusk": 1.4,
  "gradient-sea": 1.4,
  pixel: 1.5,
  laurel: 1.5,
  shimmer: 1.4,
  holo: 1.3,
  "trophy-bronze": 1.5,
  "trophy-silver": 1.5,
  "trophy-gold": 1.5,
  "season-top10": 1.5,
  "season-podium": 1.5,
  "season-champion": 1.5,
  hazard: 1.5,
  rope: 1.5,
  stitch: 1.5,
  flange: 1.5,
  sakura: 1.4,
  radar: 1.5,
  voltage: 1.5,
  sunburst: 1.4,
  vines: 1.5,
  gears: 1.5,
  crystal: 1.4,
  galaxy: 1.5,
  "dragon-coil": 1.5,
  bamboo: 1.5,
  "gear-turn": 1.5,
  koi: 1.4,
  "sakura-fall": 1.3,
  flame: 1.4,
  "arc-flash": 1.4,
  kawung: 1.5,
  wayang: 1.5,
  equaliser: 1.5,
  "pixel-marquee": 1.5,
  snow: 1.3,
  "flange-spin": 1.5,
  "molten-steel": 1.3,
  comet: 1.2,
  "liquid-gold": 1.2,
  "neon-breath": 1.2,
  "aurora-sweep": 1.2,
  scallop: 1.4,
  checker: 1.4,
  patina: 1.5,
};

/** The ring's thickness for an avatar of `size` px: 2px on a chat face, 4px on a profile photo. */
export const ringWidth = (size: number, border?: string) =>
  Math.round(Math.min(5, Math.max(2, Math.round(size / 18))) * (THICK[border ?? ""] ?? 1));

/** Under this size a list may hold dozens of them: their motion waits for a hover or focus. */
const LIVE_FROM = 36;

/**
 * Wraps an avatar (image or initials) in the ring the person wears. `none` (and any unknown id)
 * returns the children untouched, so a default avatar costs nothing.
 */
export function AvatarBorder({
  border,
  size = 40,
  children,
  className,
}: {
  border: string;
  size?: number;
  children: ReactNode;
  className?: string;
}) {
  useCosmeticsArt(border !== COSMETIC_DEFAULTS.border);
  if (border === COSMETIC_DEFAULTS.border) return <>{children}</>;
  return (
    <span
      className={cn("pz-border", `pz-border--${border}`, className)}
      data-border={border}
      data-live={size >= LIVE_FROM ? "on" : "hover"}
      style={{ "--pz-ring": `${ringWidth(size, border)}px` } as CSSProperties}
    >
      {children}
    </span>
  );
}
