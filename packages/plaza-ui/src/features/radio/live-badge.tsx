import { Badge } from "../../components/ui/badge";
import { cn } from "../../lib/utils";

/** The small red tag on anything that has no length: a live stream or a station. */
export function LiveBadge({ className, ...rest }: { className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <Badge {...rest} variant="destructive" className={cn("px-1.5 leading-4", className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-danger-primary motion-safe:animate-pulse" />
      LIVE
    </Badge>
  );
}
