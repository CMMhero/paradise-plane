import { ArrowLeft, ChevronsLeft, ChevronsRight, X } from "lucide-react";
import { createContext, useContext, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";

/** What the column a panel is docked in can do for it: grow as wide as the room allows, and back. */
export type PanelChrome = { expanded: boolean; onExpand: (expanded: boolean) => void };

/** Set by the docked column (dock-panel.tsx); null in a sheet or a dialog, which have their own ways. */
export const PanelChromeContext = createContext<PanelChrome | null>(null);

/** The buttons of a panel's title row: one size and shape, 44px under a finger. */
export const headerButton = "size-9 shrink-0 rounded-lg pointer-coarse:size-11";

/** Wider and back, in every docked panel's title row, just before Close. */
export function ExpandButton() {
  const chrome = useContext(PanelChromeContext);
  if (!chrome) return null;
  const label = chrome.expanded ? "Make narrower" : "Make wider";
  return (
    <Hint label={label}>
      <Button
        variant="ghost"
        size="icon"
        className={headerButton}
        aria-label={label}
        onClick={() => chrome.onExpand(!chrome.expanded)}
      >
        {chrome.expanded ? <ChevronsRight aria-hidden /> : <ChevronsLeft aria-hidden />}
      </Button>
    </Hint>
  );
}

/**
 * A lobby panel's title row: back (inside a panel with pages), its icon, the title, its own buttons,
 * wider, close; always in that order. Always shown: on a short stage (a phone on its side, full
 * screen) it only gets tighter, because a touch screen has no Escape key and an object or work
 * panel has no bar button to close it.
 */
export function PanelHeader({
  heading,
  icon,
  onBack,
  onClose,
  closeTitle,
  compact,
  actions,
  closeLabel = "Close",
  closeIcon,
}: {
  heading: ReactNode;
  /** An icon or an emoji, on the same plate as in the menus. */
  icon?: ReactNode;
  onBack?: () => void;
  onClose: () => void;
  /** The close button's tooltip (with the Esc key when a keyboard is at hand). */
  closeTitle: string;
  compact: boolean;
  /** Buttons before the close button. */
  actions?: ReactNode;
  /** What the close button says and shows, when it does not close the panel (leave full screen). */
  closeLabel?: string;
  closeIcon?: ReactNode;
}) {
  return (
    <div
      data-panel-header
      className={cn(
        "flex shrink-0 items-center gap-2 border-b border-subtle pr-1.5",
        onBack || icon ? "pl-2" : "pl-4",
        compact ? "min-h-11" : "min-h-12",
      )}
    >
      {onBack && (
        <Button variant="ghost" size="icon" className={headerButton} aria-label="Back" onClick={onBack}>
          <ArrowLeft aria-hidden />
        </Button>
      )}
      {icon && (
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-lg bg-layer-transparent-hover text-16 leading-none text-secondary [&_svg]:size-4"
        >
          {icon}
        </span>
      )}
      <h2 className="flex min-w-0 flex-1 items-center gap-2 truncate text-14 font-semibold">{heading}</h2>
      <div className="flex shrink-0 items-center gap-0.5">
        {actions}
        <ExpandButton />
        <Hint label={closeTitle}>
          <Button
            variant="ghost"
            size="icon"
            className={headerButton}
            aria-label={closeLabel}
            aria-keyshortcuts={closeTitle === "Close" ? undefined : "Escape"}
            onClick={onClose}
          >
            {closeIcon ?? <X aria-hidden />}
          </Button>
        </Hint>
      </div>
    </div>
  );
}
