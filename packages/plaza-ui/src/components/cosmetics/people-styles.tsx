import { titleText, type EquippedStyles } from "@plaza/contracts";
import { createContext, useContext, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { StyledName } from "./styled-name";
import { stylesOf, usePeopleStyles } from "./use-people-styles";

/*
 * One batched lookup for a whole list. A list wraps its rows in `<PeopleStyles subs={...}>`
 * (a single `usePeopleStyles` call); rows read their person with `usePersonStyles(sub)` or render
 * `<PersonName sub={...}>`. Outside a provider every row gets the defaults, so a row component
 * renders (and tests) without a query client.
 */

const Ctx = createContext<Record<string, EquippedStyles>>({});

export function PeopleStyles({ subs, children }: { subs: readonly string[]; children: ReactNode }) {
  return <Ctx.Provider value={usePeopleStyles(subs)}>{children}</Ctx.Provider>;
}

export const usePersonStyles = (sub: string | null | undefined): EquippedStyles => stylesOf(useContext(Ctx), sub);

/** A person's name in the style they wear, looked up from the surrounding `PeopleStyles`. */
export function PersonName({
  sub,
  children,
  className,
  as,
}: {
  sub: string | null | undefined;
  children: ReactNode;
  className?: string;
  as?: "span" | "strong" | "div";
}) {
  const { name_style } = usePersonStyles(sub);
  return (
    <StyledName nameStyle={name_style} className={className} as={as}>
      {children}
    </StyledName>
  );
}

/** The title someone wears, as its own line under their name; nothing without one. */
export function PersonTitle({ sub, className }: { sub: string | null | undefined; className?: string }) {
  return <TitleLine id={usePersonStyles(sub).title} className={className} />;
}

export function TitleLine({ id, className }: { id: string; className?: string }) {
  const text = titleText(id);
  return text ? (
    <span data-title={id} className={cn("block truncate text-12 font-regular text-tertiary", className)}>
      {text}
    </span>
  ) : null;
}
