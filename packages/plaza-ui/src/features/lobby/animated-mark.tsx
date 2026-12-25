import { Sparkles } from "lucide-react";
import { cn } from "../../lib/utils";

/** The small sign on a tile whose item moves by itself (live-moves.ts). */
export function AnimatedMark({ className }: { className?: string }) {
  return (
    <span
      data-animated
      className={cn(
        "pointer-events-none inline-flex items-center rounded-sm bg-surface-1/90 p-0.5 text-accent-primary",
        className,
      )}
    >
      <Sparkles aria-hidden className="size-3" />
      <span className="sr-only">Animated.</span>
    </span>
  );
}
