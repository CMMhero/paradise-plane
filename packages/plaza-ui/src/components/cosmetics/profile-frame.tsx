import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import "./cosmetics.css";
import "./cosmetics-art.css";
import "./cosmetics-backgrounds.css";

/**
 * The frame and effect of a profile card (`cardStyle`) and the background behind it
 * (`background`). Both at their default render just a div around the children.
 */
export function ProfileFrame({
  cardStyle,
  background,
  children,
  className,
}: {
  cardStyle: string;
  background: string;
  children: ReactNode;
  className?: string;
}) {
  const framed = cardStyle !== COSMETIC_DEFAULTS.card_style;
  const backed = background !== COSMETIC_DEFAULTS.background;
  const body = framed ? <div className={cn("pz-card", `pz-card--${cardStyle}`)}>{children}</div> : children;
  return (
    <div className={cn(backed && "pz-bg", backed && `pz-bg--${background}`, className)} data-card-style={cardStyle}>
      {body}
    </div>
  );
}
