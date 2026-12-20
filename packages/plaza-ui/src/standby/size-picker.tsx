import { clampSize, sizeRange, type CellSize, type WidgetKey } from "@plaza/contracts";
import { Minus, Plus } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";

type Axis = "w" | "h";

type Props = {
  widget: WidgetKey;
  /** The tile's current size. */
  value: CellSize;
  /** The grid it sits on; the picker never offers a size wider or taller than it. */
  grid: { cols: number; rows: number };
  onChange: (size: CellSize) => void;
  /** Whether the board can take a size (room for it): a step to a size it can't is disabled. */
  fits?: (size: CellSize) => boolean;
  /** Which steppers to show. A phone keeps its width, so it shows the height alone. */
  axes?: readonly Axis[];
  /** `panel`: a sheet or sidebar row. `tile`: the small pill that floats on a tile while editing. */
  variant?: "panel" | "tile";
  /** Names the widget for screen readers: "Clock width". */
  label: string;
};

type StepProps = {
  tile: boolean;
  label: string;
  disabled: boolean;
  onClick: (event: React.MouseEvent) => void;
  children: React.ReactNode;
};

/** A − or + step. On a tile it is the Display's own pill button (bespoke CSS); in a panel it is a Button. */
function Step({ tile, label, disabled, onClick, children }: StepProps) {
  if (tile)
    return (
      // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup (.sb-sizer-btn)
      <button type="button" className="sb-sizer-btn" aria-label={label} disabled={disabled} onClick={onClick}>
        {children}
      </button>
    );
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="size-7 min-w-0 rounded-md bg-layer-2 text-secondary hover:text-primary disabled:opacity-40 disabled:hover:text-secondary max-sm:size-7"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

const WORDS: Record<Axis, { name: string; less: string; more: string; unit: string }> = {
  w: { name: "width", less: "Narrower", more: "Wider", unit: "columns" },
  h: { name: "height", less: "Shorter", more: "Taller", unit: "rows" },
};

/**
 * Set a tile's size in cells without dragging: a stepper per axis, inside the widget's size range
 * and the grid. Each value is a spin button (arrows step it, Home and End jump to the ends), with
 * − and + buttons for touch. The drag handles on the board do the same thing by pointer.
 */
export function SizePicker({
  widget,
  value,
  grid,
  onChange,
  fits = () => true,
  axes = ["w", "h"],
  variant = "panel",
  label,
}: Props) {
  const { min, max } = sizeRange(widget, grid);
  const set = (axis: Axis, n: number) => {
    const next = clampSize(widget, { ...value, [axis]: n }, grid);
    if (next.w !== value.w || next.h !== value.h) onChange(next);
  };
  const can = (axis: Axis, n: number) => {
    const next = clampSize(widget, { ...value, [axis]: n }, grid);
    return (next.w !== value.w || next.h !== value.h) && next[axis] === n && fits(next);
  };
  const tile = variant === "tile";

  return (
    <div
      className={cn(tile ? "sb-sizer" : "flex flex-wrap items-center gap-3")}
      role="group"
      aria-label={`${label} size`}
    >
      {axes.map((axis) => {
        const words = WORDS[axis];
        const lo = axis === "w" ? min.w : min.h;
        const hi = axis === "w" ? max.w : max.h;
        const now = value[axis];
        const onKeyDown = (event: KeyboardEvent) => {
          const step: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
          let target: number | null = null;
          if (event.key in step) target = now + step[event.key]!;
          else if (event.key === "Home") target = lo;
          else if (event.key === "End") target = hi;
          if (target === null) return;
          event.preventDefault();
          event.stopPropagation();
          if (target !== now && fits(clampSize(widget, { ...value, [axis]: target }, grid))) set(axis, target);
        };
        return (
          <span key={axis} className={cn(tile ? "sb-sizer-axis" : "inline-flex items-center gap-1")}>
            {!tile && <span className="w-12 text-12 text-secondary capitalize">{words.name}</span>}
            <Step
              tile={tile}
              label={`${words.less} ${label}`}
              disabled={!can(axis, now - 1)}
              onClick={(event) => {
                event.stopPropagation();
                set(axis, now - 1);
              }}
            >
              <Minus aria-hidden className={tile ? undefined : "size-3.5"} />
            </Step>
            <span
              role="spinbutton"
              tabIndex={0}
              aria-label={`${label} ${words.name}, in ${words.unit}`}
              aria-valuenow={now}
              aria-valuemin={lo}
              aria-valuemax={hi}
              aria-valuetext={`${now} ${now === 1 ? words.unit.slice(0, -1) : words.unit}`}
              onKeyDown={onKeyDown}
              className={cn(
                tile
                  ? "sb-sizer-value"
                  : "min-w-6 rounded-sm text-center text-14 font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
              )}
            >
              {now}
            </span>
            <Step
              tile={tile}
              label={`${words.more} ${label}`}
              disabled={!can(axis, now + 1)}
              onClick={(event) => {
                event.stopPropagation();
                set(axis, now + 1);
              }}
            >
              <Plus aria-hidden className={tile ? undefined : "size-3.5"} />
            </Step>
          </span>
        );
      })}
      {!tile && (
        <span className="text-12 text-secondary tabular-nums">
          {min.w}×{min.h} to {max.w}×{max.h}
        </span>
      )}
    </div>
  );
}
