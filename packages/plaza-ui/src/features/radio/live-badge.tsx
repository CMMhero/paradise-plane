import { cn } from "../../lib/utils";

/** The small red tag on anything that has no length: a live stream or a station. */
export function LiveBadge({ className, ...rest }: { className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      {...rest}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-sm bg-danger-primary/15 px-1.5 py-px text-11 leading-4 font-semibold tracking-wide text-danger-primary",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-danger-primary motion-safe:animate-pulse" />
      LIVE
    </span>
  );
}
