import { cn } from "../../../lib/utils";
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { Hint } from "../../../components/ui/tooltip";

const PILL =
  "relative flex h-8 shrink-0 snap-start items-center gap-1.5 rounded-full px-2.5 text-12 font-medium whitespace-nowrap outline-none transition-colors duration-150 cursor-pointer select-none focus-visible:ring-2 focus-visible:ring-accent-primary disabled:cursor-default disabled:opacity-50 " +
  // The invisible hit area: 44 px tall, and a little wider than the pill, without moving the layout.
  "after:absolute after:-inset-x-0.5 after:-inset-y-1.5 after:content-['']";

const pillTone = (on: boolean) =>
  on
    ? "bg-accent-subtle text-accent-primary hover:bg-accent-subtle-hover"
    : "bg-layer-transparent-hover text-secondary hover:bg-layer-transparent-active hover:text-primary";

type PillProps = ComponentPropsWithoutRef<"button"> & {
  icon: ReactNode;
  /** The short text beside the icon; empty for an icon-only pill. */
  text?: string;
  /** The accessible name (also the tooltip of an icon-only pill). */
  name: string;
  on?: boolean;
};

/** A pill of the dock: icon plus a short label, or the icon alone with a tooltip. */
export const ToolbarPill = forwardRef<HTMLButtonElement, PillProps>(function ToolbarPill(
  { icon, text, name, on = false, className, ...rest },
  ref,
) {
  const pill = (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      ref={ref}
      type="button"
      aria-label={name}
      className={cn(PILL, pillTone(on), !text && "w-8 justify-center px-0", className)}
      {...rest}
    >
      <span aria-hidden className="flex size-4 items-center justify-center [&>svg]:size-4">
        {icon}
      </span>
      {text ? <span className="max-w-28 truncate">{text}</span> : null}
    </button>
  );
  return text ? pill : <Hint label={name}>{pill}</Hint>;
});

/** One choice inside a tab. */
export function OptionChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-9 shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-12 whitespace-nowrap outline-none transition-colors duration-150 pointer-coarse:min-h-11 focus-visible:ring-2 focus-visible:ring-accent-primary ${
        on
          ? "bg-accent-subtle text-accent-primary"
          : "bg-layer-transparent-hover text-secondary hover:bg-layer-transparent-active hover:text-primary"
      }`}
    >
      {children}
    </button>
  );
}

/** A labelled set of option chips inside a tab. */
export function OptionGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1 px-1 pb-1">
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-1">{children}</div>
    </fieldset>
  );
}
