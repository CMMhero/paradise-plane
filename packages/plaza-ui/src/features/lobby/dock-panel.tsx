import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils";
import { PanelChromeContext } from "./panel-header";
import { CARD_GAP, type Limits, type Rect } from "./stage-regions";
import { TOUCH_PANEL } from "./touch-panel";

/** The canvas card and the panels move together: one length, one curve. */
export const SLIDE_MS = 260;
export const SLIDE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** One press of an arrow key on the edge. */
const KEY_STEP = 24;

export const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Props = {
  /** Where it goes (stage-regions.ts), or null while it is closed. */
  rect: Rect | null;
  /** The whole row's width: it slides in from beyond its right end. */
  rowWidth: number;
  limits: Limits;
  label: string;
  /** `side` for the panels, `map` for the map beside them. */
  part: "side" | "map";
  /** An edge is being dragged: no glide after the pointer. */
  still: boolean;
  expanded: boolean;
  /** Absent: it cannot get wider (the map over a panel in one column). */
  onExpand?: (expanded: boolean) => void;
  /** Dragged or stepped to this width; null: back to the usual one. `done` when the drag ends. */
  onWidth: (width: number | null, done: boolean) => void;
  /** Pressed or focused: it is the one Esc closes first. */
  onUse: () => void;
  children: ReactNode;
};

/**
 * A card beside the canvas: the side panel or the map. It slides in from the right as the canvas gives
 * way and out again with what it showed, glides to its new place when a neighbour opens (only a
 * transform moves, its content never reflows on the way), and is as wide as you drag its left edge.
 * The edge is a separator for the keyboard: arrows, Home and End, Enter for the usual width.
 */
export function DockPanel({
  rect,
  rowWidth,
  limits,
  label,
  part,
  still,
  expanded,
  onExpand,
  onWidth,
  onUse,
  children,
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const open = rect !== null;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  /** What it showed and where, for the way out. */
  const last = useRef({ rect, children });
  if (open) last.current = { rect, children };
  const at = last.current.rect;

  const drag = useRef<{ x: number; width: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  // In from the right edge, out to it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!mounted || !el) return;
    if (open) el.removeAttribute("inert");
    // Not reachable on its way out; focus inside falls back to the room.
    else el.setAttribute("inert", "");
    const from = last.current.rect;
    const away = { transform: `translate3d(${rowWidth - (from?.x ?? 0)}px, 0, 0)` };
    const home = { transform: "none" };
    if (calm() || typeof el.animate !== "function") {
      if (!open) setMounted(false);
      return;
    }
    const run = el.animate(open ? [away, home] : [home, away], {
      duration: SLIDE_MS,
      easing: SLIDE_EASE,
      fill: open ? "none" : "forwards",
    });
    if (!open) run.onfinish = () => setMounted(false);
    return () => {
      run.onfinish = null;
      // Cancelling rejects `finished`; nobody waits for it.
      run.finished?.catch(() => {});
      run.cancel();
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- where it slides from is read as it starts
  }, [open, mounted]);

  // Another width, or a neighbour opened or closed: its left edge, which the canvas's right edge meets, glides over.
  const was = useRef<Rect | null>(null);
  const x = rect?.x ?? 0;
  const y = rect?.y ?? 0;
  const row = useRef(rowWidth);
  useLayoutEffect(() => {
    const before = was.current;
    const resized = row.current !== rowWidth;
    was.current = rect;
    row.current = rowWidth;
    const el = ref.current;
    // A dragged edge or a resized window: it moves with the pointer, not after it.
    if (!before || !rect || !el || resized || still || calm() || typeof el.animate !== "function") return;
    const dx = before.x - x;
    const dy = before.y - y;
    if (dx === 0 && dy === 0) return;
    el.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: "none" }], {
      duration: SLIDE_MS,
      easing: SLIDE_EASE,
    });
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- its place, not the object
  }, [x, y, open, rowWidth]);

  /** Offered while there is something to gain. */
  const grows = expanded || limits.max - (rect?.width ?? 0) >= KEY_STEP * 2;
  const chrome = useMemo(() => (onExpand && grows ? { expanded, onExpand } : null), [expanded, onExpand, grows]);

  const width = at?.width ?? 0;
  const live = useRef({ limits, onWidth });
  useLayoutEffect(() => {
    live.current = { limits, onWidth };
  });
  const setWidth = useCallback((next: number, done: boolean) => {
    const { min, max } = live.current.limits;
    live.current.onWidth(Math.round(Math.max(min, Math.min(max, next))), done);
  }, []);
  useEffect(() => {
    if (!dragging) return;
    const root = document.documentElement;
    const before = root.style.cursor;
    root.style.cursor = "col-resize";
    return () => {
      root.style.cursor = before;
    };
  }, [dragging]);

  if (!mounted || !at) return null;

  const onMove = (event: ReactPointerEvent) => {
    const from = drag.current;
    if (!from || (!from.moved && Math.abs(event.clientX - from.x) < 3)) return;
    from.moved = true;
    setWidth(from.width + from.x - event.clientX, false);
  };
  const onUp = (event: ReactPointerEvent) => {
    const from = drag.current;
    if (!from) return;
    drag.current = null;
    setDragging(false);
    if (from.moved) setWidth(from.width + from.x - event.clientX, true);
  };
  const onKey = (event: KeyboardEvent) => {
    const next =
      event.key === "ArrowLeft"
        ? width + KEY_STEP
        : event.key === "ArrowRight"
          ? width - KEY_STEP
          : event.key === "Home"
            ? limits.min
            : event.key === "End"
              ? limits.max
              : null;
    if (next === null && event.key !== "Enter") return;
    // Handled: the arrows do not walk you as well.
    event.preventDefault();
    if (next === null) onWidth(null, true);
    else setWidth(next, true);
  };

  return (
    <aside
      ref={ref}
      aria-label={label}
      data-lobby-side={part === "side" ? "" : undefined}
      data-lobby-map={part === "map" ? "docked" : undefined}
      className={cn(
        "absolute flex flex-col rounded-xl border border-subtle bg-surface-1",
        // The map comes out from behind the panel.
        part === "side" ? "z-20" : "z-10",
        TOUCH_PANEL,
      )}
      style={{ left: at.x, top: at.y, width: at.width, height: at.height }}
      onPointerDownCapture={onUse}
      onFocusCapture={onUse}
    >
      <PanelChromeContext.Provider value={chrome}>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[inherit]">
          {open ? children : last.current.children}
        </div>
      </PanelChromeContext.Provider>
      {limits.max > limits.min && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${label}`}
          aria-valuenow={width}
          aria-valuemin={limits.min}
          aria-valuemax={limits.max}
          tabIndex={0}
          data-dragging={dragging || undefined}
          className="group/edge absolute inset-y-0 flex cursor-col-resize touch-none items-center justify-center outline-none"
          style={{ width: CARD_GAP, left: -CARD_GAP - 1 }}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            drag.current = { x: event.clientX, width, moved: false };
            setDragging(true);
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onDoubleClick={() => onWidth(null, true)}
          onKeyDown={onKey}
        >
          <span
            aria-hidden
            className="h-10 w-1 rounded-full bg-layer-3 opacity-0 transition-[opacity,height] group-hover/edge:opacity-100 group-focus-visible/edge:bg-accent-primary group-focus-visible/edge:opacity-100 group-data-dragging/edge:h-16 group-data-dragging/edge:bg-accent-primary group-data-dragging/edge:opacity-100 motion-reduce:transition-none"
          />
        </div>
      )}
    </aside>
  );
}
