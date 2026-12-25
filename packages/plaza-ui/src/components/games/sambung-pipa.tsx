import { Side } from "@plaza/contracts";
import { useRef, useState, type CSSProperties } from "react";
import { cn } from "../../lib/utils";
import "./sambung-pipa.css";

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

/** The pipe's centre line. An elbow is one bend; everything else is straight runs out of a hub. */
const linePath = (mask: number): string => {
  const arms = ARMS.filter((arm) => mask & arm.side);
  const [a, b] = arms;
  if (arms.length === 2 && a!.x !== b!.x && a!.y !== b!.y) return `M${a!.x} ${a!.y}Q50 50 ${b!.x} ${b!.y}`;
  return arms.map((arm) => `M50 50L${arm.x} ${arm.y}`).join("");
};

/**
 * One pipe tile: a steel pipe with a flange at each open end and a sight glass along it that fills with water. It is
 * shaded the same on both sides, so it still looks lit after a turn. The drawing is the starting shape turned by `turns`
 * quarter turns, so the turn animates forward every time instead of snapping from 270° back to 0°. `wait` is how long
 * the water takes to get here.
 */
function PipeTile({
  start,
  turns,
  mask,
  wet,
  wait,
}: {
  start: number;
  turns: number;
  mask: number;
  wet: boolean;
  wait: number;
}) {
  const line = linePath(start);
  const arms = ARMS.filter((arm) => start & arm.side);
  return (
    <svg
      viewBox="0 0 100 100"
      className="pz-pipetile"
      style={{ transform: `rotate(${turns * 90}deg)`, "--wait": `${wait}ms` } as CSSProperties}
      aria-hidden
      data-mask={mask}
      data-wet={wet || undefined}
    >
      <g fill="none" strokeLinejoin="round" strokeLinecap="butt">
        {arms.length === 1 && <circle cx={50} cy={50} r={19} className="pz-p-hub" />}
        <path d={line} className="pz-p-edge" />
        <path d={line} className="pz-p-steel" />
        <path d={line} className="pz-p-light" />
        <path d={line} className="pz-p-glass" />
        <path d={line} className="pz-p-water" />
        <path d={line} className="pz-p-gleam" />
      </g>
      {arms.map((arm) => (
        <g key={arm.side} transform={`rotate(${[Side.N, Side.E, Side.S, Side.W].indexOf(arm.side) * 90} 50 50)`}>
          <rect x={27} y={-1} width={46} height={10} rx={2} className="pz-p-flange" />
          <rect x={43} y={-1} width={14} height={10} className="pz-p-joint" />
        </g>
      ))}
    </svg>
  );
}

/** How many tiles the water passed before each one, from the tank. Dry tiles stay at 0. */
export function reachOf(size: number, tankRow: number, tiles: readonly number[], filled: readonly boolean[]): number[] {
  const reach = tiles.map(() => 0);
  const queue = [tankRow * size];
  if (!filled[queue[0]!]) return reach;
  const seen = new Set(queue);
  for (const cell of queue) {
    for (const [side, back, step] of [
      [Side.N, Side.S, -size],
      [Side.E, Side.W, 1],
      [Side.S, Side.N, size],
      [Side.W, Side.E, -1],
    ] as const) {
      const next = cell + step;
      if (!(tiles[cell]! & side) || !filled[next] || seen.has(next) || !(tiles[next]! & back)) continue;
      // Not round the end of a row.
      if (Math.abs(step) === 1 && Math.floor(next / size) !== Math.floor(cell / size)) continue;
      seen.add(next);
      reach[next] = reach[cell]! + 1;
      queue.push(next);
    }
  }
  return reach;
}
/** The water's pace from tile to tile. */
const FLOW_STEP_MS = 55;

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
  const reach = reachOf(size, tankRow, tiles, filled);
  // The water runs on from where it already stood, not from the tank again.
  const [stood, setStood] = useState({ filled, from: 0 });
  if (stood.filled !== filled) {
    const fresh = reach.filter((_, cell) => filled[cell] && !stood.filled[cell]);
    setStood({ filled, from: fresh.length > 0 ? Math.min(...fresh) : 0 });
  }

  function onKeyDown(event: React.KeyboardEvent, cell: number) {
    const step = STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const row = Math.min(size - 1, Math.max(0, Math.floor(cell / size) + step[0]));
    const col = Math.min(size - 1, Math.max(0, (cell % size) + step[1]));
    buttons.current[row * size + col]?.focus();
  }

  return (
    <div className="pz-pipeboard" data-connected={connected || undefined}>
      <span className="pz-stub" data-end="tank" style={{ top: `${((tankRow + 0.5) / size) * 100}%` }} aria-hidden />
      <span className="pz-stub" data-end="valve" style={{ top: `${((valveRow + 0.5) / size) * 100}%` }} aria-hidden>
        <svg viewBox="-12 -12 24 24">
          <circle r={9} />
          <path d="M-9 0H9M0-9V9" />
        </svg>
      </span>
      <div
        role="grid"
        aria-label={`Pipe grid, ${size} by ${size}. The tank is left of row ${tankRow + 1}, the valve right of row ${valveRow + 1}.`}
        className="grid aspect-square w-full gap-px overflow-hidden rounded-xl bg-(--border-subtle)"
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
                      filled[cell] ? "bg-[#e3f3fb] dark:bg-[#0d2a3a]" : "bg-[#f2f5f7] dark:bg-[#1c2329]",
                    )}
                  >
                    <PipeTile
                      start={start[cell]!}
                      turns={turns[cell]!}
                      mask={tiles[cell]!}
                      wet={filled[cell]!}
                      wait={filled[cell] ? Math.max(0, reach[cell]! - stood.from) * FLOW_STEP_MS : 0}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
