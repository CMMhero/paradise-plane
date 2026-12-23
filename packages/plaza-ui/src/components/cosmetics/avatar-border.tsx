import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import "./cosmetics.css";
import "./cosmetics-art.css";
import "./cosmetics-borders.css";

/**
 * Borders with art that needs a thicker ring (gear teeth, koi, bolts). The ring is the box the art
 * lives in, so these take a share more of it; `PersonAvatar` reads the same width, so the whole
 * avatar keeps its size.
 */
const THICK: Record<string, number> = {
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
  patina: 1.2,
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
