import { Side } from "@plaza/contracts";
import { useRef, useState } from "react";
import { cn } from "../../lib/utils";

const ARMS = [
  { side: Side.N, x: 50, y: 0, name: "up" },
  { side: Side.E, x: 100, y: 50, name: "right" },
  { side: Side.S, x: 50, y: 100, name: "down" },
  { side: Side.W, x: 0, y: 50, name: "left" },
] as const;

function shapeName(mask: number): string {
  const count = ARMS.filter((arm) => mask & arm.side).length;
  if (count === 4) return "cross";
  if (count === 3) return "tee";
  if (count === 1) return "end cap";
  return mask === (Side.N | Side.S) || mask === (Side.E | Side.W) ? "straight" : "elbow";
}

const opens = (mask: number) =>
  ARMS.filter((arm) => mask & arm.side)
    .map((arm) => arm.name)
    .join(" and ");

/**
 * One pipe tile. The drawing is the starting shape turned by `turns` quarter turns, so the turn
 * animates forward every time instead of snapping from 270° back to 0°.
 */
function PipeTile({ start, turns, mask, wet }: { start: number; turns: number; mask: number; wet: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className="size-full motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out"
      style={{ transform: `rotate(${turns * 90}deg)` }}
      aria-hidden
      data-mask={mask}
    >
      <g
        className={cn(
          "transition-colors duration-150",
          wet ? "stroke-[#0ea5e9] fill-[#0ea5e9]" : "stroke-tertiary/70 fill-tertiary/70",
        )}
        strokeWidth={24}
      >
        {ARMS.filter((arm) => start & arm.side).map((arm) => (
          <line key={arm.side} x1={50} y1={50} x2={arm.x} y2={arm.y} />
        ))}
        <circle cx={50} cy={50} r={12} strokeWidth={0} />
      </g>
    </svg>
  );
}

type GridProps = {
  size: number;
  tankRow: number;
  valveRow: number;
  start: readonly number[];
  tiles: readonly number[];
  turns: readonly number[];
  filled: readonly boolean[];
  connected: boolean;
  disabled: boolean;
  onTurn: (cell: number) => void;
};

const STEP: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** The board: tank on the left, valve on the right. Arrow keys move between tiles; Enter or Space turns one. A pending move keeps `disabled` as `aria-disabled`, so the focused tile never loses focus. */
export function SambungPipaGrid(props: GridProps) {
  const { size, tankRow, valveRow, start, tiles, turns, filled, connected, disabled, onTurn } = props;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0);

  function onKeyDown(event: React.KeyboardEvent, cell: number) {
    const step = STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.min(size - 1, Math.max(0, Math.floor(cell / size) + step[0]));
    const col = Math.min(size - 1, Math.max(0, (cell % size) + step[1]));
    buttons.current[row * size + col]?.focus();
  }

  return (
    <div
      role="grid"
      aria-label={`Pipe grid, ${size} by ${size}. The tank is left of row ${tankRow + 1}, the valve right of row ${valveRow + 1}.`}
      className="grid aspect-square w-full max-w-md gap-px overflow-hidden rounded-xl border bg-(--border-subtle)"
      style={{ gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: size }, (_, row) => (
        <div
          key={row}
          role="row"
          className="grid gap-px"
          style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: size }, (_, col) => {
            const cell = row * size + col;
            return (
              <div key={cell} role="gridcell" className="flex min-h-10 min-w-10">
                {/* oxlint-disable-next-line react/forbid-elements -- game board cell: a drawn pipe tile in a roving-tabindex grid, not a UI button */}
                <button
                  ref={(node) => {
                    buttons.current[cell] = node;
                  }}
                  type="button"
                  tabIndex={cell === active ? 0 : -1}
                  onFocus={() => setActive(cell)}
                  aria-disabled={disabled || undefined}
                  onClick={() => {
                    if (!disabled) onTurn(cell);
                  }}
                  onKeyDown={(event) => onKeyDown(event, cell)}
                  aria-label={`Row ${row + 1}, column ${col + 1}: ${shapeName(tiles[cell]!)} open ${opens(tiles[cell]!)}${filled[cell] ? ", has water" : ""}${col === 0 && row === tankRow ? ", tank feeds this piece from the left" : ""}${col === size - 1 && row === valveRow ? ", valve takes water from the right" : ""}`}
                  className={cn(
                    "relative min-w-0 flex-1 touch-manipulation outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-strong aria-disabled:cursor-default",
                    !disabled && "hover:bg-layer-transparent-hover",
                    filled[cell] ? "bg-[#f0f9ff] dark:bg-[#082f49]" : "bg-surface-1",
                  )}
                >
                  <PipeTile start={start[cell]!} turns={turns[cell]!} mask={tiles[cell]!} wet={filled[cell]!} />
                  {col === 0 && row === tankRow && <EndMarker side="left" glyph="🛢️" />}
                  {col === size - 1 && row === valveRow && <EndMarker side="right" glyph="🚰" lit={connected} />}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The tank and the valve sit on the grid's edge, inside their cell, so the board keeps every pixel for 40px tiles. */
function EndMarker({ side, glyph, lit }: { side: "left" | "right"; glyph: string; lit?: boolean }) {
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 w-1 bg-[#0ea5e9]",
          side === "left" ? "left-0" : "right-0",
          lit && "bg-[#38bdf8]",
        )}
      />
      <span
        aria-hidden
        className={cn(
          "absolute top-0.5 text-[11px] leading-none",
          side === "left" ? "left-1.5" : "right-1.5",
          lit && "drop-shadow",
        )}
      >
        {glyph}
      </span>
    </>
  );
}
