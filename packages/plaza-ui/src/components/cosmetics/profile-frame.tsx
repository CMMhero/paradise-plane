import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useCosmeticsArt } from "./cosmetics-art";
import "./cosmetics.css";
import "./cosmetics-backgrounds.css";

/**
 * The frame and effect of a profile card (`cardStyle`) and the background behind it
 * (`background`). Both at their default render just a div around the children.
 *
 * With a background worn it is one picture behind everything: outside the frame, inside it and in
 * every gap the children leave. The frame is then only a line on top (`pz-line`), never a fill, so
 * children must bring their own opaque plates.
 *
 * The inner box is always there, so trying a frame on or taking it off never mounts the children again.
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
  useCosmeticsArt(framed || backed);
  return (
    <div className={cn(backed && "pz-bg", backed && `pz-bg--${background}`, className)} data-card-style={cardStyle}>
      <div className={framed ? cn("pz-card", `pz-card--${cardStyle}`, backed && "pz-card--line") : undefined}>
        {framed && backed && <span aria-hidden className="pz-line" />}
        {children}
      </div>
    </div>
  );
}
