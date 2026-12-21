import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import "./cosmetics.css";

/** A person's name written the way they chose. `plain` keeps the surrounding text style. */
export function StyledName({
  nameStyle,
  children,
  className,
  as: Tag = "span",
}: {
  nameStyle: string;
  children: ReactNode;
  className?: string;
  as?: "span" | "strong" | "div";
}) {
  const plain = nameStyle === COSMETIC_DEFAULTS.name_style;
  return (
    <Tag className={cn(!plain && "pz-name", !plain && `pz-name--${nameStyle}`, className)} data-name-style={nameStyle}>
      {children}
    </Tag>
  );
}
