"use client";

import * as React from "react";
import { cn } from "../../lib/utils";
import { Tooltip as TooltipPrimitive } from "radix-ui";

function TooltipProvider({ delayDuration = 0, ...props }: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delayDuration={delayDuration} {...props} />;
}

/**
 * Brings its own provider (as current shadcn does), so a tooltip works in any root: Space mounts
 * Plaza's nav buttons, home board and lobby presence on their own. The app roots still mount one
 * `TooltipProvider` so moving between triggers skips the delay.
 */
function Tooltip({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root data-slot="tooltip" {...props} />
    </TooltipProvider>
  );
}

function TooltipTrigger({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function TooltipContent({
  className,
  sideOffset = 0,
  collisionPadding = 8,
  children,
  container,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content> & {
  /** Where the tip mounts. A full-screen element shows only its own children, so it passes itself. */
  container?: HTMLElement | null;
}) {
  return (
    <TooltipPrimitive.Portal container={container ?? undefined}>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          "z-50 inline-flex w-fit max-w-[min(20rem,calc(100vw-1rem))] min-w-0 origin-(--radix-tooltip-content-transform-origin) items-center gap-1.5 rounded-md bg-inverse px-3 py-1.5 text-12 text-inverse [overflow-wrap:anywhere] has-data-[slot=kbd]:pr-1.5 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm",
          className,
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="z-50 size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-inverse fill-(--bg-inverse)" />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

/**
 * The hover hint that replaces a `title` attribute: wraps one child (a DOM element or a component
 * that forwards its ref and props) in a tooltip. An empty `label` renders the child alone, so a
 * conditional `title={cond ? "…" : undefined}` maps straight across.
 *
 * Unlike `title`, a tooltip is not an accessible name: an icon-only control still needs its own
 * `aria-label`. A disabled button gets no pointer events, so put the hint on a wrapper instead.
 */
function Hint({
  label,
  side,
  align,
  children,
}: {
  label: React.ReactNode;
  side?: React.ComponentProps<typeof TooltipPrimitive.Content>["side"];
  align?: React.ComponentProps<typeof TooltipPrimitive.Content>["align"];
  children: React.ReactElement;
}) {
  if (label === undefined || label === null || label === false || label === "") return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} align={align}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

export { Hint, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
