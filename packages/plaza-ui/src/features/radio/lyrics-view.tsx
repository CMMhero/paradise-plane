import { lyricIndex, type NowPlaying } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { useLyrics } from "./use-radio";

/**
 * The synced line being sung, large, with the lines before and after dimmed. Plain lyrics fold
 * away under a toggle. Nothing at all when there are no lyrics, so the player stays compact.
 */
export function LyricsView({ track, elapsed }: { track: NowPlaying; elapsed: number | null }) {
  const lyrics = useLyrics(track.id, track.lyrics);
  if (track.lyrics === "pending") return <p className="text-12 text-secondary">Looking for lyrics…</p>;
  const data = lyrics.data;
  if (!data) return null;
  if (data.status === "synced" && data.lines.length > 0) {
    const at = elapsed === null ? -1 : lyricIndex(data.lines, elapsed * 1000);
    const line = (index: number) => {
      const text = data.lines[index]?.text;
      return text === undefined ? "" : text || "♪";
    };
    return (
      <div className="flex flex-col gap-1 text-center" aria-label="Lyrics">
        <p className="min-h-5 truncate text-14 text-secondary" aria-hidden>
          {at > 0 ? line(at - 1) : ""}
        </p>
        <p className={cn("min-h-7 text-20 font-semibold text-balance", at < 0 && "text-secondary")} aria-live="off">
          {at < 0 ? "♪" : line(at)}
        </p>
        <p className="min-h-5 truncate text-14 text-secondary" aria-hidden>
          {line(at + 1)}
        </p>
      </div>
    );
  }
  if (data.plain) {
    return (
      <details className="text-14">
        <summary className="cursor-pointer text-secondary">Lyrics</summary>
        <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-line">{data.plain}</p>
      </details>
    );
  }
  return null;
}
