import { X } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";

/**
 * The close button of a notification: a full fingertip (44px) to press on every screen. It only clears the
 * screen; a no is a button of its own. For something slimmer than that, size it down and let `after` reach out.
 */
export const DismissButton = forwardRef<HTMLButtonElement, Omit<ComponentPropsWithoutRef<typeof Button>, "children">>(
  function DismissButton({ className, "aria-label": label = "Dismiss", ...props }, ref) {
    return (
      <Button
        ref={ref}
        variant="ghost"
        size="icon"
        aria-label={label}
        className={cn("size-11 shrink-0 rounded-full max-sm:size-11", className)}
        {...props}
      >
        <X aria-hidden />
      </Button>
    );
  },
);
