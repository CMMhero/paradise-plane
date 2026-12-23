import { Camera, Hourglass, Square } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../../components/ui/button";
import { ShotProgress } from "./booth-grid";
import type { Sequence } from "./sequence";

export type BoothStageProps = {
  /** The live preview canvas with its cell marks. */
  preview: ReactNode;
  /** The panel header: head count, sound, My photos. */
  header: ReactNode;
  /** The tabbed settings dock (`BoothDock`). */
  dock: ReactNode;
  phase: string;
  host: boolean;
  people: number;
  sequence: Sequence;
  onStart: () => void;
  onCancel: () => void;
};

/**
 * The studio view: header, then a preview that takes the remaining height with a slim row (the
 * shutter, or the guest's wait note) and the shot progress under it, then the fixed-height dock
 * with every setting at the bottom. The preview shrinks with the panel and the dock gives up some
 * height on a short one; below that the studio scrolls. Nothing here scrolls the page. On a short landscape phone the
 * preview column and the dock sit side by side.
 */
export function BoothStage({
  preview,
  header,
  dock,
  phase,
  host,
  people,
  sequence,
  onStart,
  onCancel,
}: BoothStageProps) {
  const counting = phase === "countdown";
  const composing = phase === "composing";
  const busy = counting || composing;
  const status = composing
    ? "Developing..."
    : counting
      ? sequence.total > 1 && sequence.active !== null
        ? `Hold still for shot ${sequence.active + 1} of ${sequence.total}...`
        : "Hold still..."
      : "";
  const shootName = people > 1 ? "Take photo for everyone" : "Take photo";
  return (
    <div
      data-testid="booth-stage"
      className="flex h-full min-h-0 flex-col overflow-y-auto [@media(max-height:500px)]:flex-row"
    >
      <div className="flex min-h-64 min-w-0 flex-1 flex-col gap-2 px-4 pt-3 pb-2 [@media(max-height:500px)]:min-h-0">
        {header}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5">
          <div
            data-testid="booth-preview"
            className="relative flex min-h-0 w-full max-w-96 flex-1 items-center justify-center [container-type:size]"
          >
            {preview}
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
          <ShotProgress sequence={sequence} />
        </div>
        <div data-testid="booth-row" className="flex h-11 shrink-0 items-center justify-center gap-1">
          {host ? (
            busy && counting ? (
              <Button
                data-testid="booth-stop"
                variant="secondary"
                className="h-11 min-h-11 shrink-0 gap-1.5 rounded-full px-4 text-14 max-sm:h-11"
                onClick={onCancel}
              >
                <Square aria-hidden className="size-3.5 fill-current" />
                Stop
              </Button>
            ) : (
              <Button
                data-testid="booth-shutter"
                aria-label={shootName}
                className="h-11 min-h-11 shrink-0 gap-1.5 rounded-full px-4 text-14 font-semibold max-sm:h-11"
                disabled={busy}
                aria-busy={busy}
                onClick={onStart}
              >
                <Camera aria-hidden className="size-4.5" />
                {composing ? "Wait" : sequence.total > 1 ? `Take ${sequence.total}` : "Take"}
              </Button>
            )
          ) : (
            <p
              data-testid="booth-wait"
              className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-layer-2 px-2.5 text-12 text-secondary"
            >
              <Hourglass aria-hidden className="size-3.5" />
              Host shoots
              <span className="sr-only">: the host starts the countdown.</span>
            </p>
          )}
          <p className="sr-only" role="status" data-testid="booth-status">
            {status}
          </p>
        </div>
      </div>
      <div className="h-[min(14rem,45%)] min-h-40 shrink-0 [@media(max-height:500px)]:h-auto [@media(max-height:500px)]:w-[min(24rem,50%)]">
        {dock}
      </div>
    </div>
  );
}
