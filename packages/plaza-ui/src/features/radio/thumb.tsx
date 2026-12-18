import { Music } from "lucide-react";
import { cn } from "../../lib/utils";

/** A track's cover. Decorative: the title next to it says what it is. */
export function Thumb({ url, className }: { url: string | null; className?: string }) {
  return url ? (
    <img src={url} alt="" loading="lazy" className={cn("shrink-0 rounded-lg bg-layer-2 object-cover", className)} />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-lg bg-layer-2 text-secondary", className)}>
      <Music className="size-4" aria-hidden />
    </span>
  );
}
