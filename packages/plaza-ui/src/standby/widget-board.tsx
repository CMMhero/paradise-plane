import { WIDGETS, type Direction, type LayoutTile } from "@plaza/contracts";
import { GripVertical, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "../lib/utils";
import type { BoardOp } from "./layout";

const ARROWS: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/** How a board can be edited. `free`: drag anywhere and resize by the corner. `order` (phones): drag reorders, heights by preset. */
export type BoardEditing = {
  mode: "free" | "order";
  /** The board after `op`, or null when the grid can't take it. Drags preview through this. */
  propose: (op: BoardOp) => LayoutTile[] | null;
  onChange: (tiles: LayoutTile[]) => void;
  selected?: string | null;
  onSelect?: (id: string) => void;
  /** An empty cell was tapped (fixed grids only). */
  onEmpty?: (x: number, y: number) => void;
  /** Extra controls on a tile while editing (the phone's height presets). */
  tools?: (tile: LayoutTile) => ReactNode;
};

type Drag = {
  kind: "move" | "resize";
  id: string;
  pointer: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  /** Column and row pitch in pixels, measured when the drag began. */
  col: number;
  row: number;
  preview: LayoutTile[] | null;
};

type Props = {
  tiles: readonly LayoutTile[];
  cols: number;
  /** Fixed row count that fills the container (a display), or null to grow down in `rowHeight` rows. */
  rows: number | null;
  render: (tile: LayoutTile) => ReactNode;
  editing?: BoardEditing | null;
  /** How the layout is laid out on screen: the phone reflow of a Home. Drags and keys work in these coordinates. */
  view?: (tiles: readonly LayoutTile[]) => readonly LayoutTile[];
  className?: string;
  style?: CSSProperties;
};

const describe = (t: LayoutTile) => `${WIDGETS[t.widget].name}, column ${t.x + 1}, row ${t.y + 1}, ${t.w} by ${t.h}`;

/** Slide tiles from where they were to where they are after a layout change (FLIP). */
function useFlip(container: React.RefObject<HTMLDivElement | null>, key: string, skip: string | null) {
  const last = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, DOMRect>();
    for (const el of root.querySelectorAll<HTMLElement>("[data-tile]")) {
      const id = el.dataset.tile!;
      const rect = el.getBoundingClientRect();
      next.set(id, rect);
      const before = last.current.get(id);
      if (reduce || !before || id === skip || typeof el.animate !== "function") continue;
      const dx = before.left - rect.left;
      const dy = before.top - rect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
        duration: 180,
        easing: "cubic-bezier(0.2, 0, 0, 1)",
      });
    }
    last.current = next;
  }, [container, key, skip]);
}

/**
 * The widget grid for every board: a display, its editor and Plaza Home. Tiles sit on a CSS grid
 * at their `x`, `y`, `w`, `h`. While editing, each tile gets a drag handle, a resize corner (free
 * mode) and a remove button, and takes the keyboard: arrows move it, Shift+arrows resize it,
 * Delete removes it. Pointer events only, so mouse, pen and touch all work; the handles turn off
 * touch scrolling, the rest of the tile scrolls the page as usual.
 */
export function WidgetBoard({ tiles, cols, rows, render, editing = null, view = (t) => t, className, style }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");
  const base = view(tiles);
  const shown = drag?.preview ? view(drag.preview) : base;
  const rowCount = rows ?? Math.max(1, shown.reduce((n, t) => Math.max(n, t.y + t.h), 0) + (editing ? 1 : 0));
  useFlip(grid, JSON.stringify(shown.map((t) => [t.id, t.x, t.y, t.w, t.h])), drag?.kind === "move" ? drag.id : null);

  const commit = (op: BoardOp, tile: LayoutTile) => {
    const next = editing?.propose(op);
    if (!next) {
      setSaid(`${WIDGETS[tile.widget].name} can't go there.`);
      return;
    }
    editing!.onChange(next);
    const moved = next.find((t) => t.id === tile.id);
    setSaid(moved ? describe(moved) : `${WIDGETS[tile.widget].name} removed.`);
  };

  const begin = (kind: Drag["kind"], tile: LayoutTile) => (event: React.PointerEvent) => {
    if (!editing || event.button !== 0 || !grid.current) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks; moves still bubble to the grid.
    }
    const box = grid.current.getBoundingClientRect();
    const css = getComputedStyle(grid.current);
    const gapX = parseFloat(css.columnGap) || 0;
    const gapY = parseFloat(css.rowGap) || 0;
    const padX = (parseFloat(css.paddingLeft) || 0) + (parseFloat(css.paddingRight) || 0);
    const padY = (parseFloat(css.paddingTop) || 0) + (parseFloat(css.paddingBottom) || 0);
    setDrag({
      kind,
      id: tile.id,
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      dy: 0,
      col: (box.width - padX + gapX) / cols,
      row: (box.height - padY + gapY) / rowCount,
      preview: null,
    });
    editing.onSelect?.(tile.id);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointer || !editing) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const tile = base.find((t) => t.id === drag.id)!;
    const cx = Math.round(dx / drag.col);
    const cy = Math.round(dy / drag.row);
    const op: BoardOp =
      drag.kind === "move"
        ? { kind: "move", id: tile.id, x: tile.x + cx, y: tile.y + cy }
        : { kind: "resize", id: tile.id, w: Math.max(1, tile.w + cx), h: Math.max(1, tile.h + cy) };
    const moved = cx !== 0 || cy !== 0;
    const preview = moved ? (editing.propose(op) ?? drag.preview) : null;
    setDrag({ ...drag, dx, dy, preview });
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (drag.preview && editing) {
      editing.onChange(drag.preview);
      const moved = drag.preview.find((t) => t.id === drag.id);
      if (moved) setSaid(describe(moved));
    }
    setDrag(null);
  };

  const onKeyDown = (tile: LayoutTile) => (event: React.KeyboardEvent) => {
    if (!editing || event.target !== event.currentTarget) return;
    const direction = ARROWS[event.key];
    if (direction) {
      event.preventDefault();
      commit({ kind: event.shiftKey ? "step" : "nudge", id: tile.id, direction }, tile);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      commit({ kind: "remove", id: tile.id }, tile);
    } else if ((event.key === "Enter" || event.key === " ") && editing.onSelect) {
      event.preventDefault();
      editing.onSelect(tile.id);
    }
  };

  const covered = new Set(
    shown.flatMap((t) =>
      Array.from({ length: t.w * t.h }, (_, i) => `${t.x + (i % t.w)},${t.y + Math.floor(i / t.w)}`),
    ),
  );
  const empty =
    editing?.onEmpty && rows !== null
      ? Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) })).filter(
          ({ x, y }) => !covered.has(`${x},${y}`),
        )
      : [];
  const dragged = drag ? base.find((t) => t.id === drag.id) : null;
  const ghost = drag && drag.kind === "move" ? shown.find((t) => t.id === drag.id) : null;

  return (
    <div
      ref={grid}
      className={cn("sb-grid", editing && "sb-editing", drag && "sb-dragging", className)}
      style={{
        ...style,
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: rows === null ? `repeat(${rowCount}, var(--row))` : `repeat(${rows}, minmax(0, 1fr))`,
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      {ghost && (
        <div
          className="sb-ghost"
          aria-hidden
          style={{ gridColumn: `${ghost.x + 1} / span ${ghost.w}`, gridRow: `${ghost.y + 1} / span ${ghost.h}` }}
        />
      )}
      {shown.map((placed) => {
        const isDragged = drag?.kind === "move" && placed.id === drag.id;
        const isResized = drag?.kind === "resize" && placed.id === drag.id;
        const at = isDragged && dragged ? dragged : placed;
        const name = WIDGETS[placed.widget].name;
        return (
          <div
            key={placed.id}
            data-tile={placed.id}
            className="sb-cell"
            data-selected={editing?.selected === placed.id}
            data-dragging={isDragged || undefined}
            data-resizing={isResized || undefined}
            style={{
              gridColumn: `${at.x + 1} / span ${at.w}`,
              gridRow: `${at.y + 1} / span ${at.h}`,
              ...(isDragged && { transform: `translate(${drag.dx}px, ${drag.dy}px)`, zIndex: 5 }),
            }}
            {...(editing && {
              tabIndex: 0,
              role: "group",
              "aria-roledescription": "widget",
              "aria-label": `${describe(placed)}. Arrows move it, Shift and arrows resize it, Delete removes it.`,
              onKeyDown: onKeyDown(placed),
              onClick: () => editing.onSelect?.(placed.id),
            })}
          >
            {/* React 18 has no `inert` prop; while editing the widget itself takes no input. */}
            <div className="sb-cell-body" ref={(el) => el?.toggleAttribute("inert", Boolean(editing))}>
              {render(placed)}
            </div>
            {editing && (
              <>
                <button
                  type="button"
                  className="sb-handle sb-grip"
                  aria-label={`Drag ${name}`}
                  tabIndex={-1}
                  onPointerDown={begin("move", placed)}
                >
                  <GripVertical aria-hidden />
                </button>
                <button
                  type="button"
                  className="sb-handle sb-remove"
                  aria-label={`Remove ${name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    commit({ kind: "remove", id: placed.id }, placed);
                  }}
                >
                  <X aria-hidden />
                </button>
                {editing.mode === "free" && (
                  <button
                    type="button"
                    className="sb-handle sb-resize"
                    aria-label={`Resize ${name}`}
                    tabIndex={-1}
                    onPointerDown={begin("resize", placed)}
                  />
                )}
                {editing.tools && <div className="sb-tools">{editing.tools(placed)}</div>}
                {isResized && (
                  <span className="sb-size" aria-hidden>
                    {placed.w} × {placed.h}
                  </span>
                )}
              </>
            )}
          </div>
        );
      })}
      {empty.map(({ x, y }) => (
        <button
          key={`${x},${y}`}
          type="button"
          className="sb-empty"
          style={{ gridColumn: x + 1, gridRow: y + 1 }}
          aria-label={`Add a widget at column ${x + 1}, row ${y + 1}`}
          onClick={() => editing?.onEmpty?.(x, y)}
        >
          +
        </button>
      ))}
      {editing && (
        <p className="sr-only" aria-live="polite">
          {said}
        </p>
      )}
    </div>
  );
}
