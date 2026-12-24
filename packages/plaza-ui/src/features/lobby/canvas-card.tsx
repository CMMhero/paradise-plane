import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { calm, SLIDE_EASE, SLIDE_MS } from "./dock-panel";
import type { Rect } from "./stage-regions";

type Props = {
  rect: Rect;
  /** The whole row's size: when that changes the card follows at once. */
  row: { width: number; height: number };
  /** An edge is being dragged: the card follows the pointer. */
  still: boolean;
  /** Cinematic mode: only the room shows (cinema-control.tsx). */
  bare: boolean;
  /** Full screen with nothing beside it has square corners. */
  square: boolean;
  children: ReactNode;
};

/**
 * The card the room is drawn in, with everything that belongs to it (its bar, chips, zoom, minimap).
 * When a panel opens or closes beside it, its right edge glides with the panel's left one; the canvas
 * inside is clipped meanwhile and sized once at the end (canvas-store.ts).
 */
export const CanvasCard = forwardRef<HTMLDivElement, Props>(function CanvasCard(
  { rect, row, still, bare, square, children },
  outer,
) {
  const ref = useRef<HTMLDivElement>(null);
  useImperativeHandle(outer, () => ref.current!, []);
  const last = useRef({ width: rect.width, row: row.width });
  const running = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const before = last.current;
    last.current = { width: rect.width, row: row.width };
    if (!el || before.width === rect.width) return;
    // From where it is on screen, in the middle of another slide too.
    const from = running.current?.playState === "running" ? el.offsetWidth : before.width;
    running.current?.cancel();
    running.current = null;
    if (before.row !== row.width || before.row === 0 || still || calm() || typeof el.animate !== "function") return;
    const run = el.animate([{ width: `${from}px` }, { width: `${rect.width}px` }], {
      duration: SLIDE_MS,
      easing: SLIDE_EASE,
    });
    run.finished?.catch(() => {});
    running.current = run;
  }, [rect.width, row.width, still]);

  return (
    <div
      ref={ref}
      data-lobby-canvas
      data-cinema={bare || undefined}
      className={cn("absolute isolate overflow-hidden bg-[#1c1f26]", !square && "rounded-xl")}
      style={row.width === 0 ? { inset: 0 } : { left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      {children}
    </div>
  );
});
