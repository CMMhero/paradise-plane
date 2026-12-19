import { useEffect, useState, type ReactNode } from "react";

/**
 * Watches the caller's own row (attach `ref` to it). While it is off screen, `show` is true and
 * the page puts a copy at the bottom of the viewport. The copy is hidden from assistive tech:
 * the list already holds the same row, marked `aria-current`, so a screen reader meets it once.
 */
export function usePinnedRow<T extends HTMLElement>() {
  const [node, ref] = useState<T | null>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? true), {
      rootMargin: "0px 0px -64px 0px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return { ref, show: node !== null && !visible };
}

export function PinnedBar({ show, children }: { show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <div
      aria-hidden
      className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 rounded-xl border border-accent-strong/40 bg-layer-1/95 px-3 py-2 shadow-overlay-100 backdrop-blur"
    >
      {children}
    </div>
  );
}
