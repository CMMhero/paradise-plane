import { Music, Radio } from "lucide-react";
import { cn } from "../../lib/utils";
import { StationSign } from "./station-sign";

/**
 * A track's cover. Decorative: the title next to it says what it is. Without a cover, a live item
 * shows its station's sign or a radio icon, and a song shows a note.
 */
export function Thumb({
  url,
  emoji = null,
  live = false,
  className,
}: {
  url: string | null;
  emoji?: string | null;
  live?: boolean;
  className?: string;
}) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        className={cn("aspect-square shrink-0 rounded-lg bg-layer-2 object-cover", className)}
      />
    );
  }
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-lg bg-layer-2 text-secondary", className)}
      aria-hidden
    >
      {emoji ? (
        <span className="text-18 leading-none">
          <StationSign emoji={emoji} className="size-5" />
        </span>
      ) : live ? (
        <Radio className="size-4" />
      ) : (
        <Music className="size-4" />
      )}
    </span>
  );
}
