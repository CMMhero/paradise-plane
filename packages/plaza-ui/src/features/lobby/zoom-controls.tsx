import { Minus, Plus } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { stepZoom, ZOOM_MAX, ZOOM_MIN, type ZoomStore } from "./camera";
import { shortcut } from "./shortcuts";

const zoomText = (zoom: number) => `${Math.round(zoom * 100)}%`;

/**
 * Zoom in, reset and zoom out, under the room chip (a column, or a row reading − 100% + on a short
 * stage). 44px targets with labels; the middle
 * button shows the zoom and puts it back to 100%. `hints` adds the keys to the tooltips.
 */
export function ZoomControls({
  zoom,
  hints,
  direction,
}: {
  zoom: ZoomStore;
  hints: boolean;
  /** `row` on a short stage (a phone on its side), where a column would reach down to the joystick. */
  direction: "column" | "row";
}) {
  const value = useSyncExternalStore(zoom.subscribe, zoom.get, zoom.get);
  const tip = (text: string, id: "zoomIn" | "zoomOut" | "zoomReset") =>
    hints ? `${text} (${shortcut(id).label})` : text;

  return (
    <div
      role="group"
      aria-label="Zoom"
      className={cn(
        "pointer-events-auto flex items-center overflow-hidden rounded-full bg-surface-1/90 shadow-overlay-100",
        direction === "column" ? "flex-col" : "flex-row-reverse",
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-11 rounded-none max-sm:size-11"
        aria-label="Zoom in"
        aria-keyshortcuts="+"
        title={tip("Zoom in", "zoomIn")}
        disabled={value >= ZOOM_MAX}
        onClick={() => zoom.set(stepZoom(zoom.get(), 1))}
      >
        <Plus aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 rounded-none px-0 text-[11px] font-semibold tabular-nums max-sm:size-11"
        aria-label={`Reset zoom, now ${zoomText(value)}`}
        aria-keyshortcuts="0"
        title={tip("Reset zoom", "zoomReset")}
        onClick={() => zoom.set(1)}
      >
        {zoomText(value)}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 rounded-none max-sm:size-11"
        aria-label="Zoom out"
        aria-keyshortcuts="-"
        title={tip("Zoom out", "zoomOut")}
        disabled={value <= ZOOM_MIN}
        onClick={() => zoom.set(stepZoom(zoom.get(), -1))}
      >
        <Minus aria-hidden />
      </Button>
    </div>
  );
}
