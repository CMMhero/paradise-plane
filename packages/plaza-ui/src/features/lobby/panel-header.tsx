import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";

/**
 * A lobby panel's title row with its close button. Always shown: on a short stage (a phone on its
 * side, full screen) it only gets tighter, because a touch screen has no Escape key and an object
 * or work panel has no bar button to close it. The button is 44px on touch screens.
 */
export function PanelHeader({
  heading,
  onClose,
  closeTitle,
  compact,
}: {
  heading: ReactNode;
  onClose: () => void;
  /** The close button's tooltip (with the Esc key when a keyboard is at hand). */
  closeTitle: string;
  compact: boolean;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-between gap-2 border-b",
        compact ? "py-0.5 pr-1 pl-3" : "px-4 py-2",
      )}
    >
      <h2 className={cn("flex min-w-0 items-center gap-2 truncate font-semibold", compact ? "text-14" : "text-16")}>
        {heading}
      </h2>
      <Hint label={closeTitle}>
        <Button
          variant="ghost"
          size="icon"
          className="size-10 shrink-0 pointer-coarse:size-11"
          aria-label="Close"
          aria-keyshortcuts={closeTitle === "Close" ? undefined : "Escape"}
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </Hint>
    </div>
  );
}
