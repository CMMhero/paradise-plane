import type { ReactNode } from "react";
import { Button } from "../../../components/ui/button";

export type BoothStageProps = {
  /** The live preview canvas. */
  preview: ReactNode;
  phase: string;
  host: boolean;
  people: number;
  /** The big digit while counting 3-2-1, else null. */
  countLabel: string | null;
  flash: boolean;
  onStart: () => void;
  onCancel: () => void;
  /** Close the studio (host) or leave it (guest). */
  onExit: () => void;
};

/**
 * The pinned top of the studio panel: the live preview with its countdown, flash and status
 * overlays, then one big shutter button. It sticks to the top of the panel's scroller so the
 * options and the gallery below scroll underneath it. On a short landscape phone it lays the
 * preview and the buttons side by side so neither is pushed off the screen.
 */
export function BoothStage({
  preview,
  phase,
  host,
  people,
  countLabel,
  flash,
  onStart,
  onCancel,
  onExit,
}: BoothStageProps) {
  const counting = phase === "countdown";
  const composing = phase === "composing";
  const busy = counting || composing;
  const status = composing ? "Developing..." : counting ? "Hold still..." : "";
  return (
    <div
      data-testid="booth-stage"
      className="sticky top-0 z-10 flex flex-col gap-2 bg-surface-1 px-4 pt-3 pb-3 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center"
    >
      <div
        data-testid="booth-preview"
        className="relative mx-auto flex w-full max-w-80 justify-center [@media(max-height:500px)]:mx-0 [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:max-w-[45%]"
      >
        {preview}
        {flash ? <div className="pointer-events-none absolute inset-0 rounded-md bg-white/90" aria-hidden /> : null}
        {countLabel ? (
          <div
            data-testid="booth-countdown"
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-[clamp(48px,18vw,96px)] leading-none font-bold text-white drop-shadow-lg"
            aria-live="assertive"
          >
            {countLabel}
          </div>
        ) : null}
        {composing ? (
          <div
            data-testid="booth-developing"
            role="status"
            className="absolute inset-0 flex items-center justify-center rounded-md bg-black/40 text-14 text-white"
          >
            Developing...
          </div>
        ) : null}
        {phase === "error" ? (
          <p
            role="alert"
            className="absolute inset-0 flex items-center justify-center rounded-md bg-black/60 p-4 text-center text-14 text-white"
          >
            The picture could not be made in this browser.
          </p>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-2 [@media(max-height:500px)]:flex-1">
        {host ? (
          <Button
            data-testid="booth-shutter"
            className="h-12 min-h-12 w-full text-16 max-sm:h-12 pointer-coarse:h-14"
            disabled={busy}
            aria-busy={busy}
            onClick={onStart}
          >
            {counting
              ? "Smile..."
              : composing
                ? "Developing..."
                : people > 1
                  ? "📸 Take photo for everyone"
                  : "📸 Take photo"}
          </Button>
        ) : (
          <p data-testid="booth-wait" className="rounded-md bg-layer-2 px-3 py-2 text-center text-13 text-secondary">
            The host starts the countdown.
          </p>
        )}
        <div className="flex gap-2">
          {host && busy ? (
            <Button variant="secondary" className="h-11 max-sm:h-11 flex-1" onClick={onCancel}>
              Stop
            </Button>
          ) : null}
          <Button variant="secondary" className="h-11 max-sm:h-11 flex-1" onClick={onExit}>
            {host ? "Close studio" : "Leave"}
          </Button>
        </div>
        <p className="sr-only" role="status" data-testid="booth-status">
          {status}
        </p>
      </div>
    </div>
  );
}
