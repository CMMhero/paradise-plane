import { useEffect, useLayoutEffect, useRef, type HTMLAttributes } from "react";

/** Whether there is more of the row past each edge (half a pixel of rounding is not "more"). */
export function stripEdges(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  const max = Math.max(0, scrollWidth - clientWidth);
  return { start: scrollLeft > 0.5, end: scrollLeft < max - 0.5 };
}

/** The scroll position that centres a chip (`left` from the row's own start), clamped to the row. */
export function centredScroll(left: number, width: number, clientWidth: number, scrollWidth: number): number {
  const max = Math.max(0, scrollWidth - clientWidth);
  return Math.min(max, Math.max(0, Math.round(left + width / 2 - clientWidth / 2)));
}

/**
 * How far a wheel turn moves the row sideways, in px. A sideways wheel or trackpad swipe already scrolls the row
 * natively (0: leave it). A plain vertical wheel, or Shift with any wheel, turns into sideways movement.
 * `deltaMode` 1 counts lines (Firefox), 2 pages.
 */
export function wheelToSideways(deltaX: number, deltaY: number, shift: boolean, deltaMode = 0, page = 300): number {
  const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? page : 1;
  if (shift) return (deltaY || deltaX) * unit;
  if (Math.abs(deltaX) >= Math.abs(deltaY)) return 0;
  return deltaY * unit;
}

/** A mouse press that moves less than this is a click on a chip, not a drag of the row. */
const DRAG_SLOP = 5;

const reducedMotion = () =>
  (typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
  (typeof document !== "undefined" && document.documentElement.dataset.gerak === "kurangi");

/**
 * The book's one-line chip row (collections, sections). It never wraps, so the strip keeps its height: it scrolls
 * sideways by touch, trackpad, a mouse drag or the wheel, snaps to chips, fades at an edge with more past it, and
 * brings the `active` chip (`aria-current` / `aria-selected` / `aria-pressed` inside) into view. Only the row
 * scrolls, never the page around it.
 */
export function ChipStrip({
  active,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  /** Whatever names the chip in use: a change scrolls it into view. */
  active?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const edgesFrame = useRef(0);

  // Marks the edges that have more past them (the CSS fades those); at most once a frame, writes no layout.
  const markEdges = useRef(() => {
    edgesFrame.current = 0;
    const row = ref.current;
    if (!row) return;
    const edges = stripEdges(row.scrollLeft, row.clientWidth, row.scrollWidth);
    if (edges.start) row.dataset.moreStart = "";
    else delete row.dataset.moreStart;
    if (edges.end) row.dataset.moreEnd = "";
    else delete row.dataset.moreEnd;
  });
  const scheduleEdges = useRef(() => {
    if (!edgesFrame.current && typeof requestAnimationFrame === "function")
      edgesFrame.current = requestAnimationFrame(markEdges.current);
  });

  // The chips change with the book (another bookmark, a filter): measure again.
  useLayoutEffect(() => markEdges.current());

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const schedule = scheduleEdges.current;
    row.addEventListener("scroll", schedule, { passive: true });
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    resize?.observe(row);

    const onWheel = (event: WheelEvent) => {
      const by = wheelToSideways(event.deltaX, event.deltaY, event.shiftKey, event.deltaMode, row.clientWidth);
      if (by === 0) return;
      const max = row.scrollWidth - row.clientWidth;
      const next = Math.min(max, Math.max(0, row.scrollLeft + by));
      // At an end (or nothing to scroll) the wheel goes on to scroll the page.
      if (max <= 0 || next === row.scrollLeft) return;
      event.preventDefault();
      row.scrollLeft = next;
    };
    row.addEventListener("wheel", onWheel, { passive: false });

    // A mouse drag scrolls the row (touch and pens scroll it natively). Past the slop it is a drag, and the click
    // that ends it does not press the chip under the pointer.
    let drag: { id: number; x0: number; left0: number; moved: boolean } | null = null;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || row.scrollWidth <= row.clientWidth) return;
      drag = { id: event.pointerId, x0: event.clientX, left0: row.scrollLeft, moved: false };
    };
    const onMove = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x0;
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_SLOP) return;
        drag.moved = true;
        row.dataset.dragging = "";
        try {
          row.setPointerCapture?.(event.pointerId);
        } catch {
          // a pointer the browser no longer tracks: drag without capture
        }
      }
      row.scrollLeft = drag.left0 - dx;
    };
    const onUp = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.moved) {
        const swallow = (click: MouseEvent) => {
          click.preventDefault();
          click.stopPropagation();
        };
        row.addEventListener("click", swallow, { capture: true, once: true });
        // A drag that ends off the row fires no click; do not keep swallowing the next real one.
        setTimeout(() => row.removeEventListener("click", swallow, { capture: true }), 0);
      }
      delete row.dataset.dragging;
      drag = null;
    };
    row.addEventListener("pointerdown", onDown);
    row.addEventListener("pointermove", onMove);
    row.addEventListener("pointerup", onUp);
    row.addEventListener("pointercancel", onUp);
    return () => {
      row.removeEventListener("scroll", schedule);
      row.removeEventListener("wheel", onWheel);
      row.removeEventListener("pointerdown", onDown);
      row.removeEventListener("pointermove", onMove);
      row.removeEventListener("pointerup", onUp);
      row.removeEventListener("pointercancel", onUp);
      resize?.disconnect();
      if (edgesFrame.current && typeof cancelAnimationFrame === "function") cancelAnimationFrame(edgesFrame.current);
      edgesFrame.current = 0;
    };
  }, []);

  // The chip in use comes into view: centred in the row, the row's own scrollLeft only (scrollIntoView would
  // also scroll the page or the lobby panel). The first time it jumps; later it glides unless motion is reduced.
  const shownOnce = useRef(false);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const chip = row.querySelector<HTMLElement>('[aria-current="true"], [aria-selected="true"], [aria-pressed="true"]');
    const first = !shownOnce.current;
    shownOnce.current = true;
    if (!chip || row.scrollWidth <= row.clientWidth) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    const left = centredScroll(
      chipBox.left - rowBox.left + row.scrollLeft,
      chipBox.width,
      row.clientWidth,
      row.scrollWidth,
    );
    if (left === row.scrollLeft) return;
    if (!first && !reducedMotion() && typeof row.scrollTo === "function") row.scrollTo({ left, behavior: "smooth" });
    else row.scrollLeft = left;
  }, [active]);

  return (
    <div ref={ref} className={className ? `cb-chips ${className}` : "cb-chips"} {...rest}>
      {children}
    </div>
  );
}
