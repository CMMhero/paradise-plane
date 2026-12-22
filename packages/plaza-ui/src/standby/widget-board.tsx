import { sizeClass, sizeRange, WIDGETS, type Direction, type LayoutTile } from "@plaza/contracts";
import { GripVertical, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "../lib/utils";
import {
  aim,
  clamp,
  edgeScroll,
  HOLD_MS,
  HOLD_SLOP,
  invert,
  MOTION,
  motionReduced,
  negligible,
  RETARGET_DWELL,
  type Aim,
  type Box,
  type Cell,
} from "./drag";
import type { BoardOp } from "./layout";
import "./board-motion.css";

const ARROWS: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/** How a board can be edited. `free`: drag anywhere and resize by the corner or an edge. `order` (phones): drag reorders, height by stepper. */
export type BoardEditing = {
  mode: "free" | "order";
  /** The board after `op`, or null when the grid can't take it. Drags preview through this. */
  propose: (op: BoardOp) => LayoutTile[] | null;
  onChange: (tiles: LayoutTile[]) => void;
  selected?: string | null;
  onSelect?: (id: string) => void;
  /** An empty cell was tapped (fixed grids only). */
  onEmpty?: (x: number, y: number) => void;
  /** Extra controls on a tile while editing (the phone's height stepper). */
  tools?: (tile: LayoutTile) => ReactNode;
};

type Kind = "move" | "resize";
/** Which way a resize handle pulls: the corner both, the right edge the width, the bottom edge the height. */
type Axis = "both" | "x" | "y";

/** A drag in progress. Lives in a ref: pointer moves write the tile's transform, not React state. */
type Session = {
  kind: Kind;
  axis: Axis;
  id: string;
  pointer: number;
  /** The dragged cell. */
  el: HTMLElement | null;
  startX: number;
  startY: number;
  /** Latest pointer position. */
  x: number;
  y: number;
  /** Current translate of the dragged tile, scroll included. */
  dx: number;
  dy: number;
  scroller: HTMLElement;
  startScroll: number;
  /** Column and row pitch in pixels, measured when the drag began. */
  col: number;
  row: number;
  /** The tile as it was when the drag began, in on-screen (view) coordinates. */
  origin: LayoutTile;
  /** Fractional cell the drag is at: the top-left corner for a move, the size for a resize. */
  at: Cell;
  aim: Aim;
  preview: LayoutTile[] | null;
  frame: number;
  dwell: ReturnType<typeof setTimeout> | null;
};

/** A finger resting on a tile, before the hold lifts it. */
type Press = {
  kind: Kind;
  axis: Axis;
  tile: LayoutTile;
  pointer: number;
  el: HTMLElement;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** A drag handle: moving past the slop lifts at once instead of cancelling (no scroll to protect there). */
  eager: boolean;
  timer: ReturnType<typeof setTimeout>;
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
/** The size range, for the keyboard hint: "1 by 1 to 4 by 4". */
const rangeText = (t: LayoutTile) => {
  const { min, max } = sizeRange(t.widget);
  return `${min.w} by ${min.h} to ${max.w} by ${max.h}`;
};

const noop = () => {};
type DragHandlers = {
  move: (event: PointerEvent) => void;
  up: (event: PointerEvent) => void;
  cancel: (event: PointerEvent) => void;
  key: (event: KeyboardEvent) => void;
};
type PressHandlers = { move: (event: PointerEvent) => void; end: (event: PointerEvent) => void };

type Offset = { dx: number; dy: number; sx: number; sy: number };
const IDENTITY: Offset = { dx: 0, dy: 0, sx: 1, sy: 1 };

/** Where a running FLIP animation has the element right now, relative to its layout box. */
function currentOffset(el: HTMLElement): Offset {
  const transform = getComputedStyle(el).transform;
  if (!transform || transform === "none" || typeof DOMMatrixReadOnly === "undefined") return IDENTITY;
  const m = new DOMMatrixReadOnly(transform);
  return { dx: m.e, dy: m.f, sx: m.a, sy: m.d };
}

const layoutBox = (el: HTMLElement): Box => ({
  left: el.offsetLeft,
  top: el.offsetTop,
  width: el.offsetWidth,
  height: el.offsetHeight,
});

/** The element that scrolls the page around `el`: its nearest scrolling ancestor, else the document. */
export function scrollerOf(el: HTMLElement): HTMLElement {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * Slide tiles from where they were to where they are after a layout change (FLIP). All boxes are
 * read first (layout offsets, which ignore transforms, plus where a running animation has each
 * tile), then every animation is written. A tile caught mid-flight starts its new animation from
 * where it is on screen, so interrupted moves retarget without a jump. `dropped` holds the drag
 * offset of a tile just let go: it springs from there into its cell.
 */
function useFlip(
  container: React.RefObject<HTMLDivElement | null>,
  key: string,
  cols: number,
  dropped: React.MutableRefObject<Map<string, { dx: number; dy: number }>>,
) {
  const boxes = useRef(new Map<string, Box>());
  const running = useRef(new Map<string, Animation>());
  const lastCols = useRef(cols);
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    // A new column count is a different board (phone and desktop): jump, don't slide.
    const instant = motionReduced() || lastCols.current !== cols;
    lastCols.current = cols;

    const reads = [...root.querySelectorAll<HTMLElement>("[data-flip]")].map((el) => {
      const id = el.dataset.flip!;
      const drop = dropped.current.get(id);
      const anim = running.current.get(id);
      const now: Offset = drop
        ? { ...IDENTITY, ...drop }
        : anim?.playState === "running"
          ? currentOffset(el)
          : IDENTITY;
      return { el, id, box: layoutBox(el), now, drop: Boolean(drop), dragging: el.hasAttribute("data-dragging") };
    });

    const next = new Map<string, Box>();
    for (const { el, id, box, now, drop, dragging } of reads) {
      next.set(id, box);
      if (drop) el.style.transform = "";
      if (dragging) continue;
      const before = boxes.current.get(id);
      if (!before) continue;
      const moved =
        before.left !== box.left ||
        before.top !== box.top ||
        before.width !== box.width ||
        before.height !== box.height;
      // Same cell as before: a running slide is already heading here, leave it be.
      if (!moved && !drop) continue;
      running.current.get(id)?.cancel();
      running.current.delete(id);
      if (instant || typeof el.animate !== "function") continue;
      const first = {
        left: before.left + now.dx,
        top: before.top + now.dy,
        width: before.width * now.sx,
        height: before.height * now.sy,
      };
      const t = invert(first, box);
      if (negligible(t)) continue;
      const scale = t.sx !== 1 || t.sy !== 1 ? ` scale(${t.sx}, ${t.sy})` : "";
      const anim = el.animate(
        [
          { transform: `translate3d(${t.dx}px, ${t.dy}px, 0)${scale}`, transformOrigin: "0 0" },
          { transform: "translate3d(0, 0, 0)", transformOrigin: "0 0" },
        ],
        drop ? MOTION.drop : MOTION.shift,
      );
      if (drop) el.setAttribute("data-settling", "");
      const done = () => {
        if (running.current.get(id) === anim) running.current.delete(id);
        if (drop) el.removeAttribute("data-settling");
      };
      anim.addEventListener("finish", done);
      anim.addEventListener("cancel", done);
      running.current.set(id, anim);
    }
    dropped.current.clear();
    boxes.current = next;
  }, [container, key, cols, dropped]);
}

/**
 * The widget grid for every board: a display, its editor and Plaza Home. Tiles sit on a CSS grid
 * at their `x`, `y`, `w`, `h`. Each cell carries its size class (`data-size`) and its span in cells
 * (`--tw`, `--th`), so a widget's CSS can lay itself out for any size in its range. While editing,
 * each tile gets a drag handle, a resize corner and right and bottom edges (free mode) and a remove
 * button, and takes the keyboard: arrows move it, Shift+arrows resize it one cell at a time,
 * Delete removes it. Resizing snaps to whole cells inside the widget's size range.
 *
 * Dragging: the tile follows the pointer on a GPU transform, written once per animation frame; it
 * is never re-placed on the grid while it moves. A dashed placeholder shows where it will land and
 * the other tiles slide out of the way (a live preview through `editing.propose`, with hysteresis
 * so a boundary doesn't flip-flop). Letting go commits through `editing.onChange` and the tile
 * springs into its cell; Esc puts everything back. Near the top or bottom of the viewport the page
 * scrolls. On touch, a press and hold lifts a tile so a swipe still scrolls the page.
 */
export function WidgetBoard({ tiles, cols, rows, render, editing = null, view = (t) => t, className, style }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<{ kind: Kind; id: string } | null>(null);
  const [preview, setPreview] = useState<LayoutTile[] | null>(null);
  const [said, setSaid] = useState("");
  const session = useRef<Session | null>(null);
  const press = useRef<Press | null>(null);
  const dropped = useRef(new Map<string, { dx: number; dy: number }>());
  const base = view(tiles);
  const shown = active && preview ? view(preview) : base;
  const rowCount = rows ?? Math.max(1, shown.reduce((n, t) => Math.max(n, t.y + t.h), 0) + (editing ? 1 : 0));
  useFlip(
    grid,
    `${active ? `${active.kind}:${active.id}` : ""}|${JSON.stringify(shown.map((t) => [t.id, t.x, t.y, t.w, t.h]))}`,
    cols,
    dropped,
  );

  // What the window listeners read: always this render's props.
  const live = useRef({ editing, base, cols, rows, rowCount });
  useLayoutEffect(() => {
    live.current = { editing, base, cols, rows, rowCount };
  });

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

  // Window listeners for a drag and for a touch hold, bound once (declared before the functions
  // that add and remove them); they call this render's handlers, set after each commit below.
  const handlers = useRef<DragHandlers>({ move: noop, up: noop, cancel: noop, key: noop });
  const [listeners] = useState(() => ({
    move: (event: PointerEvent) => handlers.current.move(event),
    up: (event: PointerEvent) => handlers.current.up(event),
    cancel: (event: PointerEvent) => handlers.current.cancel(event),
    key: (event: KeyboardEvent) => handlers.current.key(event),
  }));
  const stopListening = () => {
    window.removeEventListener("pointermove", listeners.move);
    window.removeEventListener("pointerup", listeners.up);
    window.removeEventListener("pointercancel", listeners.cancel);
    window.removeEventListener("keydown", listeners.key, true);
  };
  const pressHandlers = useRef<PressHandlers>({ move: noop, end: noop });
  const [pressListeners] = useState(() => ({
    move: (event: PointerEvent) => pressHandlers.current.move(event),
    end: (event: PointerEvent) => pressHandlers.current.end(event),
  }));

  /** Re-aim the drag at its current fractional cell, and preview the board there when the aim changes. */
  const retarget = (s: Session, now: number) => {
    if (s.dwell) clearTimeout(s.dwell);
    s.dwell = null;
    const before = s.aim.target;
    s.aim = aim(s.aim, s.at, now);
    if (s.aim.pending) {
      const wait = Math.max(0, s.aim.pending.since + RETARGET_DWELL - now);
      s.dwell = setTimeout(() => session.current === s && retarget(s, performance.now()), wait + 1);
    }
    const target = s.aim.target;
    if (target.x === before.x && target.y === before.y) return;
    const { origin } = s;
    const home =
      s.kind === "move"
        ? target.x === origin.x && target.y === origin.y
        : target.x === origin.w && target.y === origin.h;
    const editing = live.current.editing;
    if (home || !editing) s.preview = null;
    else {
      const op: BoardOp =
        s.kind === "move"
          ? { kind: "move", id: s.id, x: target.x, y: target.y }
          : { kind: "resize", id: s.id, w: target.x, h: target.y };
      // A spot the grid can't take keeps the last good preview.
      s.preview = editing.propose(op) ?? s.preview;
    }
    setPreview(s.preview);
  };

  /** One animation frame of a drag: scroll at the edges, move the tile, re-aim. `now` is the frame's timestamp. */
  const frame = (now: number) => {
    const s = session.current;
    if (!s) return;
    s.frame = 0;
    const doc = s.scroller === document.scrollingElement || s.scroller === document.documentElement;
    const port = doc ? { top: 0, bottom: window.innerHeight } : s.scroller.getBoundingClientRect();
    const speed = edgeScroll(s.y, Math.max(0, port.top), Math.min(window.innerHeight, port.bottom));
    if (speed) s.scroller.scrollTop += speed;
    s.dx = s.x - s.startX;
    s.dy = s.y - s.startY + (s.scroller.scrollTop - s.startScroll);
    const { cols: columns, rows: fixed, rowCount: shownRows } = live.current;
    const { origin } = s;
    if (s.kind === "move") {
      if (s.el) s.el.style.transform = `translate3d(${s.dx}px, ${s.dy}px, 0)`;
      s.at = {
        x: clamp(origin.x + s.dx / s.col, 0, columns - origin.w),
        y: clamp(origin.y + s.dy / s.row, 0, (fixed ?? shownRows) - origin.h),
      };
    } else {
      // Snapping to the widget's range happens here too, so the size label never shows a size the drop would refuse.
      const { min, max } = sizeRange(origin.widget);
      s.at = {
        x: s.axis === "y" ? origin.w : clamp(origin.w + s.dx / s.col, min.w, Math.min(max.w, columns - origin.x)),
        y:
          s.axis === "x"
            ? origin.h
            : clamp(origin.h + s.dy / s.row, min.h, Math.min(max.h, fixed === null ? max.h : fixed - origin.y)),
      };
    }
    retarget(s, now);
    if (speed) s.frame = requestAnimationFrame(frame);
  };

  const finish = (keep: boolean) => {
    const s = session.current;
    if (!s) return;
    // A move that hasn't had its frame yet still counts: the drop lands where the pointer let go.
    if (s.frame) {
      cancelAnimationFrame(s.frame);
      frame(performance.now());
      if (s.frame) cancelAnimationFrame(s.frame);
    }
    session.current = null;
    if (s.dwell) clearTimeout(s.dwell);
    stopListening();
    if (s.kind === "move") dropped.current.set(s.id, { dx: s.dx, dy: s.dy });
    const editing = live.current.editing;
    const name = WIDGETS[s.origin.widget].name;
    if (keep && s.preview && editing) {
      editing.onChange(s.preview);
      const moved = s.preview.find((t) => t.id === s.id);
      setSaid(moved ? describe(moved) : `${name} moved.`);
    } else if (!keep) setSaid(`${name} put back.`);
    setPreview(null);
    setActive(null);
  };

  // The drag handlers for the listeners above: always this render's functions.
  useLayoutEffect(() => {
    handlers.current = {
      move: (event) => {
        const s = session.current;
        if (!s || event.pointerId !== s.pointer) return;
        s.x = event.clientX;
        s.y = event.clientY;
        if (!s.frame) s.frame = requestAnimationFrame(frame);
      },
      up: (event) => {
        if (session.current && event.pointerId === session.current.pointer) finish(true);
      },
      cancel: (event) => {
        if (session.current && event.pointerId === session.current.pointer) finish(false);
      },
      key: (event) => {
        if (event.key !== "Escape" || !session.current) return;
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      },
    };
  });

  const startDrag = (
    kind: Kind,
    axis: Axis,
    tile: LayoutTile,
    pointer: number,
    from: { x: number; y: number },
    el: HTMLElement,
  ) => {
    const root = grid.current;
    const { editing, base, cols, rowCount } = live.current;
    if (!editing || !root || session.current) return;
    const cell = root.querySelector<HTMLElement>(`[data-flip="${CSS.escape(tile.id)}"]`);
    const box = root.getBoundingClientRect();
    const css = getComputedStyle(root);
    const gapX = parseFloat(css.columnGap) || 0;
    const gapY = parseFloat(css.rowGap) || 0;
    const padX = (parseFloat(css.paddingLeft) || 0) + (parseFloat(css.paddingRight) || 0);
    const padY = (parseFloat(css.paddingTop) || 0) + (parseFloat(css.paddingBottom) || 0);
    const origin = base.find((t) => t.id === tile.id) ?? tile;
    const scroller = scrollerOf(root);
    try {
      el.setPointerCapture(pointer);
    } catch {
      // A pointer the browser no longer tracks; the window listeners still see it.
    }
    // A tile still sliding from the last change stops where it is.
    cell?.getAnimations?.().forEach((a) => a.cancel());
    session.current = {
      kind,
      axis,
      id: tile.id,
      pointer,
      el: cell,
      startX: from.x,
      startY: from.y,
      x: from.x,
      y: from.y,
      dx: 0,
      dy: 0,
      scroller,
      startScroll: scroller.scrollTop,
      col: (box.width - padX + gapX) / cols || 1,
      row: (box.height - padY + gapY) / rowCount || 1,
      origin,
      at: kind === "move" ? { x: origin.x, y: origin.y } : { x: origin.w, y: origin.h },
      aim: { target: kind === "move" ? { x: origin.x, y: origin.y } : { x: origin.w, y: origin.h }, pending: null },
      preview: null,
      frame: 0,
      dwell: null,
    };
    window.addEventListener("pointermove", listeners.move);
    window.addEventListener("pointerup", listeners.up);
    window.addEventListener("pointercancel", listeners.cancel);
    window.addEventListener("keydown", listeners.key, true);
    setActive({ kind, id: tile.id });
    setPreview(null);
    setSaid(`${WIDGETS[tile.widget].name} lifted. Esc puts it back.`);
    editing.onSelect?.(tile.id);
  };

  // Touch: a hold lifts the tile. Until then the finger belongs to the page, so a swipe scrolls.
  const endPress = () => {
    const p = press.current;
    if (!p) return;
    clearTimeout(p.timer);
    press.current = null;
    window.removeEventListener("pointermove", pressListeners.move);
    window.removeEventListener("pointerup", pressListeners.end);
    window.removeEventListener("pointercancel", pressListeners.end);
  };
  const lift = () => {
    const p = press.current;
    if (!p) return;
    endPress();
    navigator.vibrate?.(10);
    startDrag(p.kind, p.axis, p.tile, p.pointer, { x: p.startX, y: p.startY }, p.el);
    const s = session.current;
    if (s && (p.x !== p.startX || p.y !== p.startY)) {
      s.x = p.x;
      s.y = p.y;
      s.frame = requestAnimationFrame(frame);
    }
  };
  useLayoutEffect(() => {
    pressHandlers.current = {
      move: (event) => {
        const p = press.current;
        if (!p || event.pointerId !== p.pointer) return;
        p.x = event.clientX;
        p.y = event.clientY;
        if (Math.hypot(p.x - p.startX, p.y - p.startY) > HOLD_SLOP) {
          if (p.eager) lift();
          else endPress();
        }
      },
      end: (event) => {
        if (press.current && event.pointerId === press.current.pointer) endPress();
      },
    };
  });
  const startPress = (kind: Kind, axis: Axis, tile: LayoutTile, event: React.PointerEvent, eager: boolean) => {
    endPress();
    press.current = {
      kind,
      axis,
      tile,
      pointer: event.pointerId,
      el: event.currentTarget as HTMLElement,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      eager,
      timer: setTimeout(lift, HOLD_MS),
    };
    window.addEventListener("pointermove", pressListeners.move);
    window.addEventListener("pointerup", pressListeners.end);
    window.addEventListener("pointercancel", pressListeners.end);
  };

  // While a tile is lifted a finger must not scroll the page. `touch-action` can't change mid-gesture,
  // so cancel the touch moves instead (this listener has to be non-passive).
  useEffect(() => {
    const root = grid.current;
    if (!root || !editing) return;
    const lock = (event: TouchEvent) => {
      if (session.current && event.cancelable) event.preventDefault();
    };
    root.addEventListener("touchmove", lock, { passive: false });
    return () => root.removeEventListener("touchmove", lock);
  }, [Boolean(editing)]); // oxlint-disable-line react-hooks/exhaustive-deps -- only on entering or leaving edit mode

  // Leaving edit mode or unmounting mid-drag drops the drag.
  useEffect(
    () => () => {
      endPress();
      const s = session.current;
      if (s) {
        session.current = null;
        if (s.frame) cancelAnimationFrame(s.frame);
        if (s.dwell) clearTimeout(s.dwell);
        stopListening();
      }
    },
    [], // oxlint-disable-line react-hooks/exhaustive-deps -- cleanup on unmount only
  );

  /** Mouse and pen start at once on a handle; touch starts on a hold (or, on a handle, as soon as it moves). */
  const onHandleDown =
    (kind: Kind, tile: LayoutTile, axis: Axis = "both") =>
    (event: React.PointerEvent) => {
      if (!editing || event.button !== 0) return;
      event.stopPropagation();
      if (event.pointerType === "touch") return startPress(kind, axis, tile, event, true);
      event.preventDefault();
      startDrag(
        kind,
        axis,
        tile,
        event.pointerId,
        { x: event.clientX, y: event.clientY },
        event.currentTarget as HTMLElement,
      );
    };
  /** Touch anywhere on a tile: hold to lift it. Controls on the tile keep their taps. */
  const onCellDown = (tile: LayoutTile) => (event: React.PointerEvent) => {
    if (!editing || event.pointerType !== "touch") return;
    if ((event.target as Element).closest?.("button, a, input, select, textarea, [role='switch'], [role='spinbutton']"))
      return;
    startPress("move", "both", tile, event, false);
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
  const dragged = active ? base.find((t) => t.id === active.id) : null;
  const ghost = active ? shown.find((t) => t.id === active.id) : null;

  return (
    <div
      ref={grid}
      className={cn("sb-grid", editing && "sb-editing", active && "sb-dragging", className)}
      style={{
        ...style,
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: rows === null ? `repeat(${rowCount}, var(--row))` : `repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {ghost && (
        <div
          className="sb-ghost"
          aria-hidden
          data-flip="__ghost"
          data-kind={active?.kind}
          style={{ gridColumn: `${ghost.x + 1} / span ${ghost.w}`, gridRow: `${ghost.y + 1} / span ${ghost.h}` }}
        />
      )}
      {shown.map((placed) => {
        const isDragged = active?.kind === "move" && placed.id === active.id;
        const isResized = active?.kind === "resize" && placed.id === active.id;
        // The dragged tile keeps its own cell and rides a transform; the placeholder shows where it lands.
        const at = isDragged && dragged ? dragged : placed;
        const name = WIDGETS[placed.widget].name;
        return (
          <div
            key={placed.id}
            data-tile={placed.id}
            data-flip={placed.id}
            className="sb-cell"
            data-selected={editing?.selected === placed.id}
            data-dragging={isDragged || undefined}
            data-resizing={isResized || undefined}
            data-size={sizeClass(at.w, at.h)}
            style={
              {
                gridColumn: `${at.x + 1} / span ${at.w}`,
                gridRow: `${at.y + 1} / span ${at.h}`,
                "--tw": at.w,
                "--th": at.h,
              } as CSSProperties
            }
            {...(editing && {
              tabIndex: 0,
              role: "group",
              "aria-roledescription": "widget",
              "aria-label": `${describe(placed)}. Arrows move it, Shift and arrows resize it (${rangeText(placed)}), Delete removes it.`,
              onKeyDown: onKeyDown(placed),
              onClick: () => editing.onSelect?.(placed.id),
              onPointerDown: onCellDown(placed),
              onContextMenu: (event: React.MouseEvent) => {
                if (press.current || session.current) event.preventDefault();
              },
            })}
          >
            {/* React 18 has no `inert` prop; while editing the widget itself takes no input. */}
            <div className="sb-cell-body" ref={(el) => el?.toggleAttribute("inert", Boolean(editing))}>
              {render(placed)}
            </div>
            {editing && (
              <>
                {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
                <button
                  type="button"
                  className="sb-handle sb-grip"
                  aria-label={`Drag ${name}`}
                  tabIndex={-1}
                  onPointerDown={onHandleDown("move", placed)}
                >
                  <GripVertical aria-hidden />
                </button>
                {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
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
                  <>
                    {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
                    <button
                      type="button"
                      className="sb-edge sb-edge-x"
                      aria-label={`Change the width of ${name}`}
                      tabIndex={-1}
                      onPointerDown={onHandleDown("resize", placed, "x")}
                    />
                    {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
                    <button
                      type="button"
                      className="sb-edge sb-edge-y"
                      aria-label={`Change the height of ${name}`}
                      tabIndex={-1}
                      onPointerDown={onHandleDown("resize", placed, "y")}
                    />
                    {/* oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup */}
                    <button
                      type="button"
                      className="sb-handle sb-resize"
                      aria-label={`Resize ${name}`}
                      tabIndex={-1}
                      onPointerDown={onHandleDown("resize", placed)}
                    />
                  </>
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
        // oxlint-disable-next-line react/forbid-elements -- Display tile: bespoke full-screen markup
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
