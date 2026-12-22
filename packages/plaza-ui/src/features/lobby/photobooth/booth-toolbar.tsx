import { X } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef, type KeyboardEvent, type ReactNode } from "react";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "../../../components/ui/popover";
import { Hint } from "../../../components/ui/tooltip";

/**
 * The studio's one-row toolbar: every setting as a small pill in a single line that scrolls
 * sideways (no wrap, snap, no scrollbar, faded edges), so the preview keeps its height. Left and
 * right arrows move between the pills; Tab works as usual.
 */
export function BoothToolbar({ label, children }: { label: string; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    const next = buttons[(at + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    next?.focus();
  };
  return (
    <div
      role="toolbar"
      aria-label={label}
      aria-orientation="horizontal"
      data-testid="booth-toolbar"
      onKeyDown={onKeyDown}
      className="flex h-11 min-w-0 flex-1 snap-x snap-proximity scroll-px-3 flex-nowrap items-center gap-1 overflow-x-auto overflow-y-hidden px-3 [mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%-12px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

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

/** A pill of the toolbar: icon plus a short label, or the icon alone with a tooltip. */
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
      className={`${PILL} ${pillTone(on)} ${text ? "" : "w-8 justify-center px-0"} ${className ?? ""}`}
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

/**
 * A pill that opens a small panel under the toolbar: the options, a title and an X. Esc, the X or a
 * tap outside closes it, and focus goes back to the pill.
 */
export function ToolbarMenu({
  icon,
  text,
  name,
  heading,
  testId,
  on,
  children,
}: {
  icon: ReactNode;
  text?: string;
  name: string;
  on?: boolean;
  /** The panel's title. */
  heading: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <ToolbarPill
          icon={icon}
          text={text}
          name={name}
          on={on}
          data-testid={`booth-tool-${testId}`}
          aria-haspopup="dialog"
        />
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        aria-label={heading}
        data-testid={`booth-panel-${testId}`}
        // Short enough to open under the row on a phone, so it never flips up over the preview.
        className="max-h-[min(36dvh,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw-1rem))] p-2"
      >
        <ToolbarPanel heading={heading}>{children}</ToolbarPanel>
      </PopoverContent>
    </Popover>
  );
}

/** The inside of a toolbar panel: a title with an X, then the options (they may wrap here). */
export function ToolbarPanel({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="sticky -top-2 z-10 -mt-2 flex items-center justify-between gap-2 bg-surface-1 pt-2 pl-1">
        <p className="text-13 font-medium text-primary">{heading}</p>
        <PopoverClose asChild>
          {/* oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit */}
          <button
            type="button"
            aria-label={`Close ${heading.toLowerCase()}`}
            className="relative flex size-8 items-center justify-center rounded-full text-secondary outline-none cursor-pointer hover:bg-layer-transparent-hover hover:text-primary focus-visible:ring-2 focus-visible:ring-accent-primary after:absolute after:-inset-1.5 after:content-['']"
          >
            <X aria-hidden className="size-4" />
          </button>
        </PopoverClose>
      </div>
      {children}
    </div>
  );
}

/** One choice inside a panel. */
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

/** A labelled set of option chips inside a panel. */
export function OptionGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1 px-1 pb-1">
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-1">{children}</div>
    </fieldset>
  );
}
