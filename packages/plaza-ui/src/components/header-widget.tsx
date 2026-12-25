import { X } from "lucide-react";
import * as React from "react";
import { Link } from "react-router";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import { PopoverClose, PopoverContent } from "./ui/popover";
import { Hint } from "./ui/tooltip";

/**
 * The pieces every Plaza widget in Space's top bar is built from (radio, focus timer, lobby), so
 * the three look and behave the same: one trigger shape, one panel, one header row, one section
 * heading. Each widget keeps its own `Popover` root and state; these only draw.
 *
 *   <Popover open={open} onOpenChange={setOpen}>
 *     <PopoverTrigger asChild>
 *       <HeaderWidgetTrigger label="Radio" dot="live"><Radio /></HeaderWidgetTrigger>
 *     </PopoverTrigger>
 *     <HeaderWidgetPanel label="Radio">
 *       <HeaderWidgetHeader heading="Radio" link={{ to: href("/radio"), label: "Open radio" }} onNavigate={close} />
 *       <HeaderWidgetSection heading="Rooms">…</HeaderWidgetSection>
 *     </HeaderWidgetPanel>
 *   </Popover>
 */

/** `live` pulses (sound is playing), `online` is a steady green, `paused` amber, `idle` faint. */
export type HeaderWidgetDot = "live" | "online" | "paused" | "idle";

const DOT_TONE: Record<HeaderWidgetDot, string> = {
  live: "bg-success-primary",
  online: "bg-success-primary",
  paused: "bg-warning-primary",
  idle: "bg-accent-primary/40",
};

type TriggerProps = Omit<React.ComponentPropsWithoutRef<"button">, "aria-label"> & {
  /** The accessible name; the trigger has no visible text of its own unless `wide`. */
  label: string;
  /** A status dot in the top-right corner. `live` pulses unless reduced motion is on. */
  dot?: HeaderWidgetDot | null;
  /** An unread count badge, drawn instead of the dot when above zero. */
  count?: number;
  /** A pill with content beside the icon (the running timer) instead of a square icon button. */
  wide?: boolean;
};

/**
 * The top-bar button: 32px square (40px on a phone) like Space's own header buttons, with a hit
 * area grown to 44px by an invisible ring so it is easy to tap without moving the layout.
 */
export const HeaderWidgetTrigger = React.forwardRef<HTMLButtonElement, TriggerProps>(function HeaderWidgetTrigger(
  { label, dot = null, count = 0, wide = false, className, children, ...props },
  ref,
) {
  return (
    <Button
      ref={ref}
      variant="ghost"
      size={wide ? "default" : "icon"}
      aria-label={label}
      data-slot="header-widget-trigger"
      className={cn(
        "relative rounded-lg text-secondary hover:text-primary aria-expanded:text-primary",
        "after:absolute after:-inset-1.5 after:content-[''] max-sm:after:-inset-0.5",
        wide && "gap-1.5 px-2 tabular-nums",
        className,
      )}
      {...props}
    >
      {children}
      {count > 0 ? (
        <span
          aria-hidden
          data-slot="header-widget-count"
          className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent-primary px-1 text-[10px] leading-none font-semibold text-on-color tabular-nums ring-2 ring-(--bg-surface-1)"
        >
          {count > 9 ? "9+" : count}
        </span>
      ) : (
        dot && (
          <span
            aria-hidden
            data-slot="header-widget-dot"
            data-tone={dot}
            className={cn(
              "absolute top-1 right-1 size-2 rounded-full ring-2 ring-(--bg-surface-1)",
              DOT_TONE[dot],
              dot === "live" && "motion-safe:animate-pulse",
            )}
          />
        )
      )}
    </Button>
  );
});

/**
 * The popover body: 20rem wide, never wider than the screen less a 0.5rem margin each side (so it
 * fits a 360px phone), one padding, one gap between sections, scrolling when the screen is short.
 */
export function HeaderWidgetPanel({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<typeof PopoverContent> & { label: string }) {
  return (
    <PopoverContent
      align="end"
      sideOffset={8}
      collisionPadding={8}
      aria-label={label}
      data-widget-panel=""
      className={cn("flex w-80 max-w-[calc(100vw-1rem)] flex-col gap-4 rounded-xl p-3", className)}
      {...props}
    >
      {children}
    </PopoverContent>
  );
}

/** The panel's first row: title (and a status line under it), the link to the full page, and a close button. */
export function HeaderWidgetHeader({
  heading,
  subtitle,
  link,
  onNavigate,
}: {
  heading: React.ReactNode;
  subtitle?: React.ReactNode;
  link?: { to: string; label: string };
  /** Called when the link is followed, to close the popover. */
  onNavigate?: () => void;
}) {
  return (
    <div className="flex items-center gap-2" data-slot="header-widget-header">
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-14 font-semibold [overflow-wrap:anywhere]">{heading}</p>
        {subtitle && (
          <Hint label={typeof subtitle === "string" ? subtitle : undefined}>
            <p className="truncate text-12 text-secondary" role="status">
              {subtitle}
            </p>
          </Hint>
        )}
      </div>
      {link && (
        <Link
          to={link.to}
          onClick={onNavigate}
          className="inline-flex h-8 max-w-[45%] shrink-0 items-center truncate rounded-lg px-2 text-12 font-medium text-accent-primary outline-none hover:bg-layer-1 focus-visible:ring-2 focus-visible:ring-accent-strong max-sm:h-10"
        >
          {link.label}
        </Link>
      )}
      <PopoverClose asChild>
        <Button variant="ghost" size="icon" className="-mr-1 text-secondary" aria-label="Close">
          <X />
        </Button>
      </PopoverClose>
    </div>
  );
}

/** A titled group inside the panel. `aside` sits at the end of the heading row. */
export function HeaderWidgetSection({
  heading,
  aside,
  className,
  children,
}: {
  heading?: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex flex-col gap-1.5", className)} data-slot="header-widget-section">
      {(heading || aside) && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 px-1">
          {heading && (
            <h3 className="min-w-0 text-12 font-medium text-secondary [overflow-wrap:anywhere]">{heading}</h3>
          )}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** The tinted card a widget puts its main thing in (the mini player, the timer, a notice). */
export function HeaderWidgetCard({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex min-w-0 flex-col gap-2 rounded-lg bg-layer-1 p-3", className)} {...props} />;
}

/** A list row: no divider lines, a soft background on hover, and on the active row. */
export const headerWidgetRow = (active = false) =>
  cn("rounded-lg px-2 py-1.5 transition-colors hover:bg-layer-1", active && "bg-layer-1 hover:bg-layer-1-hover");
