import {
  bentoPlacements,
  DEFAULT_STYLES,
  HEADER_BLOCKS,
  PROFILE_BLOCK_LABEL,
  SECTION_SPANS,
  snapRows,
  snapSpan,
  type BentoKey,
  type CardModel,
  type EquippedStyles,
  type ProfileBlock,
} from "@plaza/contracts";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, LayoutGrid, Minus, Plus, Undo2 } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Hint } from "../../components/ui/tooltip";
import { ProfileFrame } from "../../components/cosmetics";
import { cn } from "../../lib/utils";
import { edgeScroll, invert, MOTION, motionReduced, negligible, type Box } from "../../standby/drag";
import { scrollerOf } from "../../standby/widget-board";
import {
  BENTO_CELL,
  BENTO_GRID,
  BENTO_SCROLL,
  cardSurface,
  placeStyle,
  SectionContent,
  sectionPadding,
} from "./profile-card";
import {
  arrangeCards,
  dropIndex,
  hiddenCards,
  isArranged,
  moveCard,
  nudgeCard,
  resizeCard,
  setCardShown,
  shownCards,
  sizeOf,
  type CardBlock,
  type DropSide,
} from "./profile-draft";

/**
 * The editor's row: the page's row (`BENTO_ROW_REM`) plus room for each tile's toolbar, so
 * a card's content gets about the space it has on the page.
 */
const EDITOR_ROW = "11rem";

/** Which edge a resize handle drags: the right edge (width), the bottom (height) or the corner (both). */
type Edge = "right" | "bottom" | "corner";

/** A resize in progress: where it started and the size it has snapped to so far. */
type Resize = {
  key: BentoKey;
  edge: Edge;
  pointer: number;
  startX: number;
  startY: number;
  start: { w: number; h: number };
  /** One column and one row, gap included, in pixels: a step of the snap. */
  colStep: number;
  rowStep: number;
  /** Columns the grid has now. Below 4 the width is left alone: narrower grids cap or ignore it. */
  cols: number;
};

/** A card's size as people read it: columns by rows. */
const sizeText = ({ w, h }: { w: number; h: number }) => `${w}×${h}`;

/** Width in grid cells, snapped into the card's `SECTION_SPANS` range. The resize handles do the same by dragging. */
export function WidthStepper({ block, onChange }: { block: CardBlock; onChange: (w: number) => void }) {
  const { min, max } = SECTION_SPANS[block.key];
  const w = snapSpan(block.key, block.w);
  const label = PROFILE_BLOCK_LABEL[block.key];
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={`${label} width`}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={w <= min}
        aria-label={`Narrower ${label}`}
        onClick={() => onChange(w - 1)}
      >
        <Minus />
      </Button>
      <span className="w-10 text-center text-12 text-secondary tabular-nums" aria-live="polite">
        {w} of 4
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={w >= max}
        aria-label={`Wider ${label}`}
        onClick={() => onChange(w + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}

/** Hit areas: a strip along the right and bottom edges, and a square on the corner. */
const HANDLE: Record<Edge, string> = {
  // Widths only change on the 4-column grid (a phone ignores them), so the width edge shows only there.
  right: "top-3 -right-1.5 bottom-5 hidden w-3 cursor-ew-resize @min-[40rem]:block",
  bottom: "-bottom-1.5 left-3 right-5 h-3 cursor-ns-resize",
  corner: "-right-1 -bottom-1 size-6 cursor-nwse-resize",
};
/** What shows of each handle: a short bar on the edges, a corner mark. Quiet until the tile is hovered or focused. */
const GRIP: Record<Exclude<Edge, "corner">, string> = {
  right: "top-1/2 right-1 h-6 w-1 -translate-y-1/2",
  bottom: "bottom-1 left-1/2 h-1 w-6 -translate-x-1/2",
};

/**
 * The three resize handles of a tile, named separators. Pointer only, not in the tab order: the
 * keyboard resizes the focused tile with Shift and the arrows. `touch-action: none`, so a finger
 * on a handle resizes at once instead of scrolling the page.
 */
function ResizeHandles({
  label,
  lifted,
  onDown,
  onMove,
  onEnd,
}: {
  label: string;
  lifted: boolean;
  onDown: (edge: Edge) => (event: PointerEvent<HTMLElement>) => void;
  onMove: (event: PointerEvent<HTMLElement>) => void;
  onEnd: (keep: boolean) => (event: PointerEvent<HTMLElement>) => void;
}) {
  const shown = lifted
    ? "opacity-100"
    : "opacity-0 group-hover/tile:opacity-100 group-focus-within/tile:opacity-100 pointer-coarse:opacity-100";
  const names: Record<Edge, string> = {
    right: `Resize ${label} width`,
    bottom: `Resize ${label} height`,
    corner: `Resize ${label}`,
  };
  return (
    <>
      {(["right", "bottom", "corner"] as const).map((edge) => (
        <span
          key={edge}
          role="separator"
          aria-orientation={edge === "right" ? "vertical" : "horizontal"}
          aria-label={names[edge]}
          data-resize={edge}
          className={cn("absolute z-10 touch-none outline-none", HANDLE[edge])}
          onPointerDown={onDown(edge)}
          onPointerMove={onMove}
          onPointerUp={onEnd(true)}
          onPointerCancel={onEnd(false)}
          onLostPointerCapture={onEnd(true)}
          onMouseDown={(event) => event.preventDefault()}
          onContextMenu={(event) => event.preventDefault()}
        >
          {edge === "corner" ? (
            <svg
              aria-hidden
              viewBox="0 0 10 10"
              className={cn(
                "absolute right-1.5 bottom-1.5 size-2.5 text-secondary transition-opacity duration-150",
                shown,
              )}
            >
              <path d="M9 3 3 9M9 6.5 6.5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          ) : (
            <span
              aria-hidden
              className={cn(
                "absolute rounded-full bg-(--border-strong) transition-opacity duration-150",
                GRIP[edge],
                shown,
              )}
            />
          )}
        </span>
      ))}
    </>
  );
}

/** Where a drop would land: beside `key`, and whether that tile spans the row (then the line runs across it). */
type Target = { key: BentoKey; side: DropSide; wide: boolean };

/** A drag in progress. Lives in a ref: pointer moves write the tile's transform, not React state. */
type Drag = {
  key: BentoKey;
  from: number;
  pointer: number;
  el: HTMLElement;
  startX: number;
  startY: number;
  x: number;
  y: number;
  scroller: HTMLElement;
  startScroll: number;
  /** The tile's own slot when the drag began (viewport coordinates): dropping there changes nothing. */
  home: DOMRect;
  /** The tile fills its row (one column, a phone): it only travels up and down, so nothing pokes out sideways. */
  vertical: boolean;
  frame: number;
  target: Target | null;
};

const sameTarget = (a: Target | null, b: Target | null) =>
  a === b || (a !== null && b !== null && a.key === b.key && a.side === b.side && a.wide === b.wide);

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** The drop line: in the gap beside the target tile, or across it above or below when it fills the row. */
const INDICATOR: Record<`${DropSide}:${boolean}`, string> = {
  "before:false": "-left-2 top-2 bottom-2 w-1",
  "after:false": "-right-2 top-2 bottom-2 w-1",
  "before:true": "-top-2 left-2 right-2 h-1",
  "after:true": "-bottom-2 left-2 right-2 h-1",
};

/**
 * Arrange the public page by hand: the same bento the page renders (`placeStyle` from the same
 * `bentoPlacements`, the owner's card surface and equipped frame), each card a tile with a drag
 * handle, move up and down buttons, a width stepper and a hide button. Cards switched off wait in
 * the Add block tray. Dragging follows the Home board's approach (`standby/drag.ts`): the tile
 * rides a transform written once per frame, the page scrolls near the viewport edges, a line shows
 * where it will land, Esc puts it back, and tiles slide to their new places (FLIP). A handle takes
 * touch at once (`touch-action: none`), so a finger on the rest of the tile still scrolls the page.
 * Keyboard: focus a tile, arrows move it, Shift with Left or Right changes its width, Shift with Up
 * or Down its height, Delete hides it.
 *
 * Each tile resizes like a widget: handles on its right edge, bottom edge and bottom-right corner
 * snap to whole columns and rows, the grid previews the new size live (with a `2×1` badge), and Esc
 * puts it back. "Keep tight" (on by default) re-arranges the other cards after every change so each
 * row stays full (`arrangeCards`, the resized card pinned); "Auto arrange" does it once, and can be
 * undone until the next change. Widths only change on the 4-column grid; a phone keeps heights.
 */
export function BentoEditor({
  blocks,
  card,
  styles,
  onChange,
}: {
  blocks: readonly ProfileBlock[];
  /** The public card model built from the draft (empty cards kept), for each tile's body and surface. */
  card: CardModel;
  styles: EquippedStyles;
  onChange: (blocks: ProfileBlock[]) => void;
}) {
  const hintId = useId();
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const flipFrom = useRef<Map<string, Box> | null>(null);
  const [dragging, setDragging] = useState<BentoKey | null>(null);
  const [drop, setDrop] = useState<Target | null>(null);
  const [said, setSaid] = useState("");
  const [tight, setTight] = useState(true);
  /** The live size while a handle is dragged; the draft changes only when it is let go. */
  const [resizing, setResizing] = useState<{ key: BentoKey; w: number; h: number } | null>(null);
  const resizeRef = useRef<Resize | null>(null);
  /** The list before the last "Auto arrange", while the draft is still what it made. */
  const [undo, setUndo] = useState<{ before: readonly ProfileBlock[]; after: readonly ProfileBlock[] } | null>(null);

  /** After a change, with Keep tight on, the other cards re-size so every row stays full. */
  const tighten = (next: ProfileBlock[], pinned?: BentoKey) => (tight ? arrangeCards(next, pinned) : next);
  const sized = (key: BentoKey, w: number, h: number) => tighten(resizeCard(blocks, key, w, h), key);
  // What the grid draws: the draft, or the live preview of a resize.
  const laid = resizing ? sized(resizing.key, resizing.w, resizing.h) : blocks;

  const shown = shownCards(laid);
  const hidden = hiddenCards(blocks);
  const order = shown.map((block) => block.key);
  const places = bentoPlacements(shown.map((block) => ({ key: block.key, w: block.w, h: block.h })));
  const sections = new Map(card.sections.map((section) => [section.key, section]));
  const surface = cardSurface(card);
  const framed = styles.card_style !== DEFAULT_STYLES.card_style;
  const backed = styles.background !== DEFAULT_STYLES.background;
  const header = blocks.filter((block) => HEADER_BLOCKS.includes(block.key));

  // Window and animation-frame callbacks read this render's values.
  const live = useRef({ blocks, order, onChange });
  useLayoutEffect(() => {
    live.current = { blocks, order, onChange };
  });

  const snapshot = () => {
    const boxes = new Map<string, Box>();
    grid.current?.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => boxes.set(el.dataset.card!, boxOf(el)));
    return boxes;
  };
  const change = (next: ProfileBlock[], message: string) => {
    flipFrom.current = snapshot();
    live.current.onChange(next);
    setSaid(message);
  };

  // FLIP: after any change, every tile slides from where it was to its new cell.
  useLayoutEffect(() => {
    const from = flipFrom.current;
    if (!from) return;
    flipFrom.current = null;
    const root = grid.current;
    if (!root || motionReduced()) return;
    root.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => {
      if (el.dataset.card === resizeRef.current?.key) return;
      const before = from.get(el.dataset.card!);
      if (!before || typeof el.animate !== "function") return;
      const t = invert(before, boxOf(el));
      if (negligible(t)) return;
      el.animate(
        [
          { transform: `translate3d(${t.dx}px, ${t.dy}px, 0) scale(${t.sx}, ${t.sy})`, transformOrigin: "0 0" },
          { transform: "translate3d(0, 0, 0)", transformOrigin: "0 0" },
        ],
        MOTION.shift,
      );
    });
  });

  const labelOf = (key: BentoKey) => PROFILE_BLOCK_LABEL[key];
  const placeText = (key: BentoKey, keys: readonly BentoKey[]) =>
    `${labelOf(key)}, place ${keys.indexOf(key) + 1} of ${keys.length}.`;
  const nudge = (key: BentoKey, by: -1 | 1) => {
    const next = tighten(nudgeCard(blocks, key, by));
    change(
      next,
      placeText(
        key,
        shownCards(next).map((block) => block.key),
      ),
    );
  };
  const resize = (block: CardBlock, w: number, h = sizeOf(block).h) => {
    const next = { w: snapSpan(block.key, w), h: snapRows(block.key, h) };
    const now = sizeOf(block);
    if (next.w === now.w && next.h === now.h) return;
    change(
      sized(block.key, next.w, next.h),
      next.h === now.h
        ? `${labelOf(block.key)}, ${next.w} of 4 columns wide.`
        : `${labelOf(block.key)}, ${next.h} ${next.h === 1 ? "row" : "rows"} tall.`,
    );
  };
  const show = (key: BentoKey, on: boolean) =>
    change(
      tighten(setCardShown(blocks, key, on)),
      on ? `${labelOf(key)} added at the end.` : `${labelOf(key)} hidden from the public page.`,
    );
  const arrange = () => {
    const next = arrangeCards(blocks);
    change(next, "Cards resized so every row is full.");
    setUndo({ before: blocks, after: next });
  };
  const undoArrange = () => {
    if (!undo) return;
    change([...undo.before], "Auto arrange undone.");
    setUndo(null);
  };

  /** Which tile and side the pointer is over, or the last aim when it's in a gap. Null over the tile's own slot. */
  const aimAt = (d: Drag, scrolled: number): Target | null => {
    const root = grid.current;
    if (!root) return d.target;
    const { x, y } = d;
    const home = d.home;
    if (x >= home.left && x <= home.right && y >= home.top - scrolled && y <= home.bottom - scrolled) return null;
    const gap = parseFloat(getComputedStyle(root).columnGap) || 0;
    const width = root.getBoundingClientRect().width;
    for (const el of root.querySelectorAll<HTMLElement>("[data-card]")) {
      const key = el.dataset.card as BentoKey;
      if (key === d.key) continue;
      const r = el.getBoundingClientRect();
      if (x < r.left - gap / 2 || x > r.right + gap / 2 || y < r.top - gap / 2 || y > r.bottom + gap / 2) continue;
      const wide = r.width >= width * 0.75;
      const side: DropSide = (wide ? y < r.top + r.height / 2 : x < r.left + r.width / 2) ? "before" : "after";
      const index = live.current.order.indexOf(key);
      return dropIndex(d.from, index, side) === d.from ? null : { key, side, wide };
    }
    return d.target;
  };

  const frame = () => {
    const d = drag.current;
    if (!d) return;
    d.frame = 0;
    const doc = d.scroller === document.scrollingElement || d.scroller === document.documentElement;
    const port = doc ? { top: 0, bottom: window.innerHeight } : d.scroller.getBoundingClientRect();
    const speed = edgeScroll(d.y, Math.max(0, port.top), Math.min(window.innerHeight, port.bottom));
    if (speed) d.scroller.scrollTop += speed;
    const scrolled = d.scroller.scrollTop - d.startScroll;
    d.el.style.transform = `translate3d(${d.vertical ? 0 : d.x - d.startX}px, ${d.y - d.startY + scrolled}px, 0)`;
    const target = aimAt(d, scrolled);
    if (!sameTarget(target, d.target)) {
      d.target = target;
      setDrop(target);
    }
    if (speed) d.frame = requestAnimationFrame(frame);
  };

  // Esc during a drag: a stable window listener calling this render's `finish`.
  const finishRef = useRef<(keep: boolean) => void>(() => {});
  const [escape] = useState(() => (event: globalThis.KeyboardEvent) => {
    if (event.key !== "Escape" || !drag.current) return;
    event.preventDefault();
    event.stopPropagation();
    finishRef.current(false);
  });
  const finish = (keep: boolean) => {
    const d = drag.current;
    if (!d) return;
    if (d.frame) cancelAnimationFrame(d.frame);
    drag.current = null;
    window.removeEventListener("keydown", escape, true);
    // The dropped tile's box is read where it hangs, so it springs from there into its cell.
    flipFrom.current = snapshot();
    d.el.style.transform = "";
    setDrop(null);
    setDragging(null);
    const { blocks: current, order: keys, onChange: commit } = live.current;
    if (keep && d.target) {
      const moved = moveCard(current, d.key, dropIndex(d.from, keys.indexOf(d.target.key), d.target.side));
      const next = tightRef.current ? arrangeCards(moved) : moved;
      commit(next);
      setSaid(
        placeText(
          d.key,
          shownCards(next).map((block) => block.key),
        ),
      );
    } else setSaid(`${labelOf(d.key)} put back.`);
  };
  const tightRef = useRef(tight);
  useLayoutEffect(() => {
    finishRef.current = finish;
    tightRef.current = tight;
  });
  // Unmounting mid-drag (leaving the page) drops the drag and its listener.
  useEffect(
    () => () => {
      const d = drag.current;
      if (d?.frame) cancelAnimationFrame(d.frame);
      drag.current = null;
      window.removeEventListener("keydown", escape, true);
    },
    [escape],
  );

  const onHandleDown = (key: BentoKey) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || drag.current) return;
    const el = grid.current?.querySelector<HTMLElement>(`[data-card="${key}"]`);
    if (!el) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks; the move and up events still arrive.
    }
    el.getAnimations?.().forEach((animation) => animation.cancel());
    const scroller = scrollerOf(el);
    drag.current = {
      key,
      from: order.indexOf(key),
      pointer: event.pointerId,
      el,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      scroller,
      startScroll: scroller.scrollTop,
      home: el.getBoundingClientRect(),
      vertical: el.getBoundingClientRect().width >= (grid.current?.getBoundingClientRect().width ?? Infinity) * 0.75,
      frame: 0,
      target: null,
    };
    window.addEventListener("keydown", escape, true);
    setDragging(key);
    setSaid(`${labelOf(key)} lifted. Esc puts it back.`);
  };
  const onHandleMove = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.pointer) return;
    d.x = event.clientX;
    d.y = event.clientY;
    if (!d.frame) d.frame = requestAnimationFrame(frame);
  };
  const onHandleEnd = (keep: boolean) => (event: PointerEvent<HTMLButtonElement>) => {
    if (drag.current && event.pointerId === drag.current.pointer) finish(keep);
  };

  /* Resizing by handle. Pointer moves only touch React state when the snapped size changes. */

  // Esc during a resize puts the card back: a stable window listener calling this render's `endResize`.
  const endResizeRef = useRef<(keep: boolean) => void>(() => {});
  const [escapeResize] = useState(() => (event: globalThis.KeyboardEvent) => {
    if (event.key !== "Escape" || !resizeRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    endResizeRef.current(false);
  });
  const endResize = (keep: boolean) => {
    const r = resizeRef.current;
    if (!r) return;
    window.removeEventListener("keydown", escapeResize, true);
    const size = resizing && resizing.key === r.key ? resizing : r.start;
    const changed = size.w !== r.start.w || size.h !== r.start.h;
    flipFrom.current = snapshot();
    resizeRef.current = null;
    setResizing(null);
    if (keep && changed) {
      live.current.onChange(sized(r.key, size.w, size.h));
      setSaid(`${labelOf(r.key)}, ${sizeText(size)}.`);
    } else if (!keep) setSaid(`${labelOf(r.key)} put back.`);
  };
  useLayoutEffect(() => {
    endResizeRef.current = endResize;
  });
  useEffect(() => () => window.removeEventListener("keydown", escapeResize, true), [escapeResize]);

  const onResizeDown = (block: CardBlock, edge: Edge) => (event: PointerEvent<HTMLElement>) => {
    const root = grid.current;
    if (event.button !== 0 || drag.current || resizeRef.current || !root) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer tracks; the move and up events still arrive.
    }
    const css = getComputedStyle(root);
    const cols = Math.max(1, css.gridTemplateColumns.split(" ").filter(Boolean).length);
    const columnGap = parseFloat(css.columnGap) || 0;
    const rowGap = parseFloat(css.rowGap) || 0;
    const width = root.getBoundingClientRect().width;
    const tile = root.querySelector<HTMLElement>(`[data-card="${block.key}"]`);
    const start = sizeOf(block);
    const tileHeight = tile?.getBoundingClientRect().height ?? 0;
    resizeRef.current = {
      key: block.key,
      edge,
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      start,
      colStep: (width + columnGap) / cols,
      // The tile is `h` rows and `h - 1` gaps tall: one step is a row and a gap.
      rowStep: start.h > 0 && tileHeight > 0 ? (tileHeight + rowGap) / start.h : 1,
      cols,
    };
    window.addEventListener("keydown", escapeResize, true);
    setResizing({ key: block.key, ...start });
    setSaid(`Resizing ${labelOf(block.key)}, ${sizeText(start)}. Esc puts it back.`);
  };
  const onResizeMove = (event: PointerEvent<HTMLElement>) => {
    const r = resizeRef.current;
    if (!r || event.pointerId !== r.pointer) return;
    const across = r.edge !== "bottom" && r.cols >= 4 ? Math.round((event.clientX - r.startX) / r.colStep) : 0;
    const down = r.edge !== "right" ? Math.round((event.clientY - r.startY) / r.rowStep) : 0;
    const w = snapSpan(r.key, r.start.w + across);
    const h = snapRows(r.key, r.start.h + down);
    if (resizing && resizing.w === w && resizing.h === h) return;
    flipFrom.current = snapshot();
    setResizing({ key: r.key, w, h });
  };
  const onResizeEnd = (keep: boolean) => (event: PointerEvent<HTMLElement>) => {
    if (resizeRef.current && event.pointerId === resizeRef.current.pointer) endResize(keep);
  };

  const onTileKey = (block: CardBlock) => (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || drag.current || resizeRef.current) return;
    const { w, h } = sizeOf(block);
    if (event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight"))
      resize(block, w + (event.key === "ArrowLeft" ? -1 : 1));
    else if (event.shiftKey && (event.key === "ArrowUp" || event.key === "ArrowDown"))
      resize(block, w, h + (event.key === "ArrowUp" ? -1 : 1));
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") nudge(block.key, -1);
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") nudge(block.key, 1);
    else if (event.key === "Delete" || event.key === "Backspace") show(block.key, false);
    else return;
    event.preventDefault();
  };

  return (
    <div className="flex flex-col gap-5">
      <p id={hintId} className="text-12 text-secondary">
        Drag a card by its handle and resize it from its edges or corner, or focus it and use the arrow keys (Shift with
        Left or Right changes its width, Shift with Up or Down its height, Delete hides it). This is the public page's
        grid; colleagues in Space see every card, hidden ones too.
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="bento-arrange">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={shown.length === 0 || isArranged(blocks)}
          onClick={arrange}
        >
          <LayoutGrid aria-hidden /> Auto arrange
        </Button>
        {undo && undo.after === blocks && (
          <Button type="button" variant="ghost" size="sm" onClick={undoArrange}>
            <Undo2 aria-hidden /> Undo auto arrange
          </Button>
        )}
        <Label className="text-14 leading-normal font-regular">
          <Switch checked={tight} onCheckedChange={setTight} aria-describedby={`${hintId}-tight`} />
          Keep tight
        </Label>
        <p id={`${hintId}-tight`} className="basis-full text-12 text-secondary">
          Keep tight resizes the other cards after every change so each row stays full. Card order never changes.
        </p>
      </div>
      {/* The page's own backdrop, so the cards stand apart from the editor card as they do on the page. */}
      <div className="-mx-2 rounded-xl bg-canvas p-2 sm:mx-0 sm:p-4">
        <ProfileFrame
          cardStyle={styles.card_style}
          background={styles.background}
          className={backed ? "pz-profile-stage" : undefined}
        >
          <div
            className={cn("@container", framed && !backed && "rounded-xl bg-layer-1")}
            data-stage={backed || undefined}
          >
            {shown.length === 0 ? (
              <p className="rounded-xl bg-layer-transparent-hover p-6 text-center text-14 text-secondary">
                No cards on your public page. Add one below.
              </p>
            ) : (
              <div
                ref={grid}
                className={cn(BENTO_GRID, (dragging || resizing) && "select-none")}
                // Fixed rows here: a tile is as tall as it was dragged, and the drag counts in rows.
                style={{ "--bento-row": EDITOR_ROW, gridAutoRows: EDITOR_ROW } as CSSProperties}
                data-testid="profile-bento-editor"
              >
                {dragging && places.get(dragging) && (
                  <div
                    aria-hidden
                    className={cn("rounded-xl border-2 border-dashed border-strong", BENTO_CELL)}
                    style={placeStyle(places.get(dragging)!)}
                  />
                )}
                {shown.map((block, index) => {
                  const label = labelOf(block.key);
                  const section = sections.get(block.key);
                  const place = places.get(block.key);
                  const lifted = dragging === block.key;
                  const size = sizeOf(block);
                  const sizing = resizing?.key === block.key;
                  return (
                    <div
                      key={block.key}
                      data-card={block.key}
                      data-plate
                      role="group"
                      tabIndex={0}
                      aria-roledescription="movable card"
                      aria-label={`${label}, place ${index + 1} of ${shown.length}, ${size.w} of 4 columns wide, ${size.h} ${size.h === 1 ? "row" : "rows"} tall`}
                      aria-describedby={hintId}
                      onKeyDown={onTileKey(block)}
                      className={cn(
                        "group/tile relative flex flex-col rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
                        surface.className,
                        BENTO_CELL,
                        lifted && "z-20 shadow-overlay-200 ring-2 ring-accent-strong will-change-transform",
                        sizing && "z-10 ring-2 ring-accent-strong",
                      )}
                      style={{ ...surface.style, ...(place ? placeStyle(place) : {}) }}
                    >
                      {drop?.key === block.key && (
                        <span
                          aria-hidden
                          data-testid="drop-indicator"
                          className={cn(
                            "pointer-events-none absolute z-10 rounded-full bg-accent-primary",
                            INDICATOR[`${drop.side}:${drop.wide}`],
                          )}
                        />
                      )}
                      <div className="flex flex-col gap-0.5 px-1.5 py-1">
                        <div className="flex min-w-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Drag ${label}`}
                            tabIndex={-1}
                            className={cn("shrink-0 touch-none", lifted ? "cursor-grabbing" : "cursor-grab")}
                            onPointerDown={onHandleDown(block.key)}
                            onPointerMove={onHandleMove}
                            onPointerUp={onHandleEnd(true)}
                            onPointerCancel={onHandleEnd(false)}
                            onLostPointerCapture={onHandleEnd(true)}
                            onMouseDown={(event) => event.preventDefault()}
                            onContextMenu={(event) => event.preventDefault()}
                          >
                            <GripVertical />
                          </Button>
                          <span className="min-w-0 flex-1 truncate text-12 font-medium">{label}</span>
                          <Hint label="Hide from the public page">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Hide ${label}`}
                              onClick={() => show(block.key, false)}
                            >
                              <EyeOff />
                            </Button>
                          </Hint>
                        </div>
                        <div className="flex flex-wrap items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={index === 0}
                            aria-label={`Move ${label} up`}
                            onClick={() => nudge(block.key, -1)}
                          >
                            <ArrowUp />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={index === shown.length - 1}
                            aria-label={`Move ${label} down`}
                            onClick={() => nudge(block.key, 1)}
                          >
                            <ArrowDown />
                          </Button>
                          <div className="ml-auto">
                            <WidthStepper block={block} onChange={(w) => resize(block, w)} />
                          </div>
                        </div>
                      </div>
                      {/* React 18 has no `inert` prop: the card's own links and buttons take no input while arranging. */}
                      <div
                        className={cn(
                          "min-h-0 min-w-0 flex-1",
                          BENTO_SCROLL,
                          section ? sectionPadding(section) : "p-4",
                        )}
                        ref={(el) => el?.toggleAttribute("inert", true)}
                      >
                        {section ? (
                          <SectionContent section={section} card={card} />
                        ) : (
                          <p className="text-12 text-secondary">
                            Nothing to show yet, so the public page leaves this card out for now.
                          </p>
                        )}
                      </div>
                      <ResizeHandles
                        label={label}
                        lifted={lifted || sizing}
                        onDown={(edge) => onResizeDown(block, edge)}
                        onMove={onResizeMove}
                        onEnd={onResizeEnd}
                      />
                      {sizing && (
                        <span
                          aria-hidden
                          data-testid="size-badge"
                          className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-primary px-2.5 py-1 text-12 font-semibold text-on-color tabular-nums shadow-raised-100"
                        >
                          {sizeText(size)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ProfileFrame>
      </div>
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <div className="flex flex-col gap-2" data-testid="block-tray">
        <h3 className="text-14 font-medium">Add a block</h3>
        {hidden.length === 0 ? (
          <p className="text-12 text-secondary">Every card is on your public page.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {hidden.map((block) => (
              <li key={block.key}>
                <Button type="button" variant="outline" size="sm" onClick={() => show(block.key, true)}>
                  <Plus aria-hidden /> {labelOf(block.key)}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-14 font-medium">In the header</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {header.map((block) => (
            <Label key={block.key} className="text-14 leading-normal font-regular">
              <Checkbox
                checked={block.on}
                onCheckedChange={(value) =>
                  live.current.onChange(
                    blocks.map((other) => (other.key === block.key ? { ...other, on: value === true } : other)),
                  )
                }
              />
              {PROFILE_BLOCK_LABEL[block.key]}
            </Label>
          ))}
        </div>
        <p className="text-12 text-secondary">Ticked ones show on the public page too.</p>
      </fieldset>
    </div>
  );
}
