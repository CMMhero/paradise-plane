import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import "./cosmetics.css";
import "./cosmetics-names.css";

/** Styles that move letter by letter: the text is split into words of letters so each can ride the wave. */
const BY_LETTER = new Set(["wave"]);

/**
 * `Rina Pratama` as words of letters. The words stay unbreakable (a long name still wraps between
 * words); the letters are `aria-hidden` and the whole carries the plain text as its label.
 */
function letters(text: string): ReactNode {
  let index = 0;
  return (
    <span aria-label={text} role="text">
      {text.split(/(\s+)/).map((part, at) =>
        /^\s+$/.test(part) ? (
          part
        ) : (
          <span className="pz-w" aria-hidden="true" key={at}>
            {Array.from(part).map((ch) => {
              const i = index++;
              return (
                <span className="pz-ch" key={i} style={{ "--i": i } as CSSProperties}>
                  {ch}
                </span>
              );
            })}
          </span>
        ),
      )}
    </span>
  );
}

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
      {BY_LETTER.has(nameStyle) && typeof children === "string" ? letters(children) : children}
    </Tag>
  );
}
