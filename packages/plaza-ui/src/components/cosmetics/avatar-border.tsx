import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import "./cosmetics.css";

/** The ring's thickness for an avatar of `size` px: 2px on a chat face, 4px on a profile photo. */
export const ringWidth = (size: number) => Math.min(5, Math.max(2, Math.round(size / 18)));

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
      style={{ "--pz-ring": `${ringWidth(size)}px` } as CSSProperties}
    >
      {children}
    </span>
  );
}
