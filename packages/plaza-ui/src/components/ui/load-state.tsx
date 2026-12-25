import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";
import { Skeleton } from "./skeleton";

/** Loading: grey blocks in the shape of what comes, `count` of them. `className` sets the block's size. */
export function LoadingBlocks({
  count = 3,
  className = "h-14",
  listClassName,
}: {
  count?: number;
  className?: string;
  listClassName?: string;
}) {
  return (
    <div role="status" className={cn("flex flex-col gap-2", listClassName)}>
      <span className="sr-only">Loading…</span>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={cn("w-full rounded-xl", className)} />
      ))}
    </div>
  );
}

/** It did not load: one plain sentence, and a second try when there is one. */
export function LoadError({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-14 text-secondary">
      <p>{children}</p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
