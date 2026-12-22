import { Check, RotateCcw } from "lucide-react";
import type { CSSProperties } from "react";
import type { Plan, Rect } from "./layout";
import type { Sequence } from "./sequence";

/** A cell's box as percentages of the sheet, so an overlay sits exactly on the drawn cell. */
export const cellBox = (plan: Pick<Plan, "width" | "height">, cell: Rect): CSSProperties => ({
  left: `${(cell.x / plan.width) * 100}%`,
  top: `${(cell.y / plan.height) * 100}%`,
  width: `${(cell.w / plan.width) * 100}%`,
  height: `${(cell.h / plan.height) * 100}%`,
});

/**
 * The live cells over the preview canvas: the live cell is outlined and carries the countdown, a
 * taken cell flashes once when its shutter fires, a cell still to come shows its number. A
 * one-shot picture gets only the countdown and the flash. The canvas under it draws the stills and
 * the veil (see `previewScene`), so this layer adds marks, never pictures.
 */
export function GridCells({
  plan,
  sequence,
  countLabel,
  flashCell,
}: {
  plan: Plan;
  sequence: Sequence;
  /** The digit over the live cell, or null. */
  countLabel: string | null;
  /** The cell whose shutter just fired, while the flash lasts. */
  flashCell: number | null;
}) {
  const strip = sequence.total > 1;
  return (
    <div data-testid="booth-grid" className="pointer-events-none absolute inset-0" aria-hidden>
      {plan.cells.map((cell, i) => {
        const state = sequence.cells[i]?.state ?? "pending";
        const label = sequence.cells[i]?.label ?? "";
        return (
          <div
            key={i}
            data-cell={i}
            data-state={state}
            style={cellBox(plan, cell)}
            className={`absolute flex items-center justify-center ${
              state === "live" && strip
                ? "rounded-[3px] ring-2 ring-accent-primary ring-offset-1 ring-offset-white/70"
                : ""
            }`}
          >
            {strip && state !== "pending" ? (
              <span
                className={`absolute top-1 left-1 flex items-center gap-0.5 rounded-full px-1.5 py-px text-[10px] leading-4 font-semibold tabular-nums ${
                  state === "live" ? "bg-accent-primary text-on-color" : "bg-black/55 text-white"
                }`}
              >
                {state === "done" ? (
                  <>
                    {i + 1}
                    <Check className="size-2.5" strokeWidth={3} />
                  </>
                ) : (
                  label
                )}
              </span>
            ) : null}
            {state === "pending" && strip ? (
              <span className="text-[clamp(14px,5vw,22px)] font-semibold text-white/85 tabular-nums">{label}</span>
            ) : null}
            {state === "live" && countLabel ? (
              <span
                data-testid="booth-countdown"
                className="text-[clamp(28px,12vw,88px)] leading-none font-bold text-white tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]"
              >
                {countLabel}
              </span>
            ) : null}
            {flashCell === i ? <div data-testid="booth-flash" className="absolute inset-0 bg-white/90" /> : null}
          </div>
        );
      })}
    </div>
  );
}

/** The thin progress bar under a strip's preview: one segment per cell, the live one pulsing. */
export function ShotProgress({ sequence }: { sequence: Sequence }) {
  if (sequence.total < 2) return null;
  const now = sequence.active === null ? sequence.total : Math.min(sequence.taken + 1, sequence.total);
  const text =
    sequence.active === null
      ? `All ${sequence.total} shots taken`
      : sequence.retake !== null
        ? `Retaking shot ${sequence.retake + 1} of ${sequence.total}`
        : `Shot ${now} of ${sequence.total}`;
  return (
    <div className="mx-auto flex w-full max-w-80 items-center gap-2" data-testid="booth-progress">
      <div
        role="progressbar"
        aria-label="Shots taken"
        aria-valuemin={0}
        aria-valuemax={sequence.total}
        aria-valuenow={sequence.taken}
        aria-valuetext={text}
        className="flex flex-1 gap-1"
      >
        {sequence.cells.map((cell) => (
          <span
            key={cell.index}
            data-state={cell.state}
            className={`h-1 flex-1 rounded-full ${
              cell.state === "done"
                ? "bg-accent-primary"
                : cell.state === "live"
                  ? "bg-accent-primary/50 motion-safe:animate-pulse"
                  : "bg-layer-3"
            }`}
          />
        ))}
      </div>
      <span className="shrink-0 text-11 text-secondary tabular-nums">{text}</span>
    </div>
  );
}

/**
 * Tap-to-retake over the composed strip in review: one button per cell, placed on the picture
 * itself. Only the host may retake; a guest gets none.
 */
export function ReviewCells({ plan, onRetake }: { plan: Plan; onRetake: (cell: number) => void }) {
  if (plan.cells.length < 2) return null;
  return (
    <div className="absolute inset-0" data-testid="booth-review-cells">
      {plan.cells.map((cell, i) => (
        // oxlint-disable-next-line react/forbid-elements -- custom game chrome, styled by hand; Button/Hint/Label/Input do not fit
        <button
          key={i}
          type="button"
          style={cellBox(plan, cell)}
          aria-label={`Retake shot ${i + 1} of ${plan.cells.length}`}
          onClick={() => onRetake(i)}
          className="group absolute flex cursor-pointer items-end justify-end rounded-[3px] p-1 outline-none transition-colors duration-150 hover:bg-black/15 focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <span className="flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-11 font-medium text-white opacity-90 group-hover:opacity-100">
            <RotateCcw aria-hidden className="size-3" />
            {i + 1}
          </span>
        </button>
      ))}
    </div>
  );
}
