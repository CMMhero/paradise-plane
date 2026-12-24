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
import { edgesOf, type Limits, type Rect } from "./stage-regions";
import { TOUCH_PANEL } from "./touch-panel";

const SLIDE_MS = 240;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** One press of an arrow key on the edge. */
const KEY_STEP = 24;

const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Props = {
  /** Where it goes (stage-regions.ts), or null while it is closed. */
  rect: Rect | null;
  stage: { width: number; height: number };
  limits: Limits;
  label: string;
  /** `side` for the panels, `map` for the map beside them. */
  part: "side" | "map";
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
 * A panel docked in the stage: slides in from the right and out again with what it showed, glides
 * to its new place when a neighbour opens (only a transform moves, its content never reflows on the
 * way), and is as wide as you drag its left edge. The edge is a separator for the keyboard: arrows,
 * Home and End, Enter for the usual width.
 */
export function DockPanel({ rect, stage, limits, label, part, expanded, onExpand, onWidth, onUse, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  const open = rect !== null;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  /** What it showed and where, for the way out. */
  const last = useRef({ rect, children });
  if (open) last.current = { rect, children };
  const at = last.current.rect;

  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  // In from the right edge, out to it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!mounted || !el) return;
    if (open) el.removeAttribute("inert");
    // Not reachable on its way out; focus inside falls back to the room.
    else el.setAttribute("inert", "");
    const away = { transform: "translate3d(2.5rem, 0, 0)", opacity: 0 };
    const home = { transform: "none", opacity: 1 };
    if (calm() || typeof el.animate !== "function") {
      if (!open) setMounted(false);
      return;
    }
    const run = el.animate(open ? [away, home] : [home, away], {
      duration: open ? SLIDE_MS : SLIDE_MS * 0.7,
      easing: EASE,
      fill: open ? "none" : "forwards",
    });
    if (!open) run.onfinish = () => setMounted(false);
    return () => {
      run.onfinish = null;
      // Cancelling rejects `finished`; nobody waits for it.
      run.finished?.catch(() => {});
      run.cancel();
    };
  }, [open, mounted]);

  // A neighbour opened or closed, or it moved over or under one: from the old place to the new one.
  const was = useRef<Rect | null>(null);
  const x = rect ? rect.x + rect.width : 0;
  const y = rect?.y ?? 0;
  useLayoutEffect(() => {
    const before = was.current;
    was.current = rect;
    const el = ref.current;
    if (!before || !rect || !el || drag.current || calm() || typeof el.animate !== "function") return;
    const dx = before.x + before.width - x;
    const dy = before.y - y;
    // A resized window or a dragged neighbour moves with the pointer, not after it.
    if (Math.abs(dx) + Math.abs(dy) < 48) return;
    el.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: "none" }], {
      duration: SLIDE_MS,
      easing: EASE,
    });
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- its place, not the object
  }, [x, y, open]);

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
    if (drag.current) setWidth(drag.current.width + drag.current.x - event.clientX, false);
  };
  const onUp = (event: ReactPointerEvent) => {
    const from = drag.current;
    if (!from) return;
    drag.current = null;
    setDragging(false);
    if (Math.abs(event.clientX - from.x) > 2) setWidth(from.width + from.x - event.clientX, true);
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
      className={cn("absolute z-20 flex flex-col rounded-2xl bg-surface-1 shadow-overlay-200", TOUCH_PANEL)}
      style={edgesOf(at, stage)}
      onPointerDownCapture={onUse}
      onFocusCapture={onUse}
    >
      <PanelChromeContext.Provider value={chrome}>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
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
          className="group/edge absolute inset-y-0 -left-1.5 flex w-3 cursor-col-resize touch-none items-center justify-center outline-none"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            drag.current = { x: event.clientX, width };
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
