import { useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Keeps what pops up over the room in reach while a phone's sheet is half open. The sheet dims the room and
 * takes every tap there (lobby-sheet.tsx), so a bubble drawn in the room could be read but not answered or
 * put away. `over` draws it above the dimming, in the same place on the screen.
 */
export function OverSheet({
  over,
  stage,
  children,
}: {
  over: boolean;
  stage: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!over) return;
    const measure = () => {
      const rect = stage.current?.getBoundingClientRect();
      if (rect) setBox({ left: rect.left, top: Math.max(0, rect.top), width: rect.width, height: rect.height });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, { capture: true });
    };
  }, [over, stage]);
  if (!over) return children;
  if (!box) return null;
  return createPortal(
    // One above the sheet (z-45), under dialogs and toasts (z-50).
    <div data-over-sheet className="pointer-events-none fixed z-[46] text-primary" style={box}>
      {children}
    </div>,
    document.body,
  );
}
