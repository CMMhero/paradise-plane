import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";

/**
 * A wide table's own sideways scroller, so a narrow screen scrolls the table and never the page.
 * A soft shadow shows on whichever edge has more columns behind it. The region is focusable and
 * named, so a keyboard user can scroll it with the arrow keys.
 */
export function TableScroll({
  label,
  className,
  children,
}: {
  /** What the table is, for the scroll region's accessible name. */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const start = el.scrollLeft > 1;
    const end = el.scrollLeft < max - 1;
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <div className={cn("relative max-w-full min-w-0", className)} data-slot="table-scroll">
      <div
        ref={ref}
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={measure}
        className="max-w-full overflow-x-auto overscroll-x-contain rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
      >
        {children}
      </div>
      <div
        aria-hidden
        data-edge="start"
        data-visible={edges.start || undefined}
        className="pointer-events-none absolute inset-y-0 left-0 w-4 rounded-l-[inherit] bg-gradient-to-r from-black/15 to-transparent opacity-0 transition-opacity data-visible:opacity-100"
      />
      <div
        aria-hidden
        data-edge="end"
        data-visible={edges.end || undefined}
        className="pointer-events-none absolute inset-y-0 right-0 w-4 rounded-r-[inherit] bg-gradient-to-l from-black/15 to-transparent opacity-0 transition-opacity data-visible:opacity-100"
      />
    </div>
  );
}
