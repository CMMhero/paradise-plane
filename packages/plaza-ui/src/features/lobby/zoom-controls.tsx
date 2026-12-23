import { LocateFixed, Minus, Plus } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "../../components/ui/button";
import { Hint } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { stepZoom, ZOOM_MAX, ZOOM_MIN, type PanStore, type ZoomStore } from "./camera";
import { shortcut } from "./shortcuts";

const zoomText = (zoom: number) => `${Math.round(zoom * 100)}%`;

/** The small round buttons over the top right corner of the room: zoom, and full screen beside it. */
export const overlayButton = "size-8 rounded-full p-0 focus-visible:ring-inset max-sm:size-9 max-sm:min-w-9";

/**
 * Zoom out, reset and zoom in, as one small pill in the room's top right corner, reading − 100% +.
 * The middle button shows the zoom and puts it back to 100%. `hints` adds the keys to the tooltips.
 */
export function ZoomControls({ zoom, hints }: { zoom: ZoomStore; hints: boolean }) {
  const value = useSyncExternalStore(zoom.subscribe, zoom.get, zoom.get);
  const tip = (text: string, id: "zoomIn" | "zoomOut" | "zoomReset") =>
    hints ? `${text} (${shortcut(id).label})` : text;

  return (
    <div
      role="group"
      aria-label="Zoom"
      className="pointer-events-auto flex items-center overflow-hidden rounded-full bg-surface-1/90 shadow-overlay-100"
    >
      <Hint label={tip("Zoom out", "zoomOut")}>
        <Button
          variant="ghost"
          size="icon"
          className={overlayButton}
          aria-label="Zoom out"
          aria-keyshortcuts="-"
          disabled={value <= ZOOM_MIN}
          onClick={() => zoom.set(stepZoom(zoom.get(), -1))}
        >
          <Minus aria-hidden />
        </Button>
      </Hint>
      <Hint label={tip("Reset zoom", "zoomReset")}>
        <Button
          variant="ghost"
          size="icon"
          className={cn(overlayButton, "w-10 px-0 text-[10px] font-semibold tabular-nums max-sm:w-11")}
          aria-label={`Reset zoom, now ${zoomText(value)}`}
          aria-keyshortcuts="0"
          onClick={() => zoom.set(1)}
        >
          {zoomText(value)}
        </Button>
      </Hint>
      <Hint label={tip("Zoom in", "zoomIn")}>
        <Button
          variant="ghost"
          size="icon"
          className={overlayButton}
          aria-label="Zoom in"
          aria-keyshortcuts="+"
          disabled={value >= ZOOM_MAX}
          onClick={() => zoom.set(stepZoom(zoom.get(), 1))}
        >
          <Plus aria-hidden />
        </Button>
      </Hint>
    </div>
  );
}

/**
 * Back to you after dragging the room to look around: a round button beside the zoom pill, shown
 * only while the room is panned. C does the same.
 */
export function RecenterButton({ pan, hints }: { pan: PanStore; hints: boolean }) {
  const panned = useSyncExternalStore(
    pan.subscribe,
    () => pan.get() !== null,
    () => false,
  );
  if (!panned) return null;
  const label = "Recenter on you";
  return (
    <div className="pointer-events-auto overflow-hidden rounded-full bg-surface-1/90 shadow-overlay-100">
      <Hint label={hints ? `${label} (${shortcut("recenter").label})` : label}>
        <Button
          variant="ghost"
          size="icon"
          className={overlayButton}
          aria-label={label}
          aria-keyshortcuts="C"
          onClick={() => pan.clear()}
        >
          <LocateFixed aria-hidden />
        </Button>
      </Hint>
    </div>
  );
}
