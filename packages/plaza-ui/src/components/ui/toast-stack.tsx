import { Toast } from "radix-ui";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CLEAR_ALL_FROM, createAwayStack, type SwipeWay } from "../../lib/swipe-away";
import { useSwipeAway } from "../../lib/use-swipe-away";
import { cn } from "../../lib/utils";
import { Button } from "./button";
import { DismissButton } from "./dismiss-button";
import "./motion.css";

const DOCK_ID = "plaza-toast-dock";

/**
 * The one corner every Plaza toaster shares. Each toaster keeps its own Radix provider, but their
 * viewports all mount into this single fixed column, so a badge, an XP gain and a pack toast stack
 * one above the other instead of landing on the same spot (they used to sit at hard-coded bottom
 * offsets and overlapped as soon as one held two toasts). Capped to the viewport and the safe area.
 *
 * On a touch screen the thumbs own the bottom and the room the middle, so the dock moves to the top
 * edge and becomes a deck: small toasts in one cell, one on top of the other, the shortest-lived in
 * front (`DECK_Z`), so each is seen as the one before it goes.
 */
export const TOAST_DOCK_CLASS =
  "pointer-events-none fixed right-0 bottom-0 z-50 flex max-h-dvh w-full max-w-sm flex-col justify-end overflow-hidden p-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]" +
  " pointer-coarse:inset-x-0 pointer-coarse:top-0 pointer-coarse:bottom-auto pointer-coarse:mx-auto pointer-coarse:grid pointer-coarse:grid-cols-1 pointer-coarse:p-2 pointer-coarse:pt-[max(0.375rem,env(safe-area-inset-top))]" +
  // Below the header of a lobby panel, never over its close button.
  " pointer-coarse:[body:has([data-lobby-sheet],[data-look-studio])_&]:pt-[calc(5rem+env(safe-area-inset-top))]";

/**
 * The classes every toast body uses: wraps long names, never wider than the dock. The space between two
 * toasts is this margin, not a gap, so it closes with the toast that leaves (use-swipe-away.ts).
 */
export const TOAST_ROOT_CLASS =
  "pointer-events-auto mb-2 flex w-full min-w-0 items-center gap-3 rounded-xl bg-surface-1 p-4 text-primary shadow-overlay-100 [overflow-wrap:anywhere]" +
  " pointer-coarse:[grid-area:1/1] pointer-coarse:gap-2 pointer-coarse:px-3 pointer-coarse:py-2";

export const TOAST_SLOTS = [1, 2, 3, 4, 5] as const;
export type ToastSlot = (typeof TOAST_SLOTS)[number];
/** Front to back in the touch deck: coins (6 s), XP (6 s), badges (8 s), new looks (9 s), packs (10 s). */
const DECK_Z: Record<ToastSlot, number> = { 5: 5, 2: 4, 3: 3, 4: 2, 1: 1 };

/** Hidden until it holds a toast (`li`), so empty slots add no gap to the column. In a deck they share a cell. */
const SLOT_CLASS =
  "hidden w-full min-w-0 flex-col has-[li]:flex pointer-coarse:z-(--deck-z) pointer-coarse:[grid-area:1/1]";

/**
 * "Clear all": above the column, and still in sight when the column is taller than the screen (`sticky`); under
 * the deck on a touch screen.
 */
const CLEAR_CLASS =
  "sticky top-0 z-10 shrink-0 self-end pointer-coarse:static pointer-coarse:[grid-area:2/1] pointer-coarse:justify-self-center";

/** The dock, created once, with one child per slot so toasters keep a fixed top-to-bottom order. */
function slotElement(order: ToastSlot | "clear"): HTMLElement {
  let dock = document.getElementById(DOCK_ID);
  if (!dock) {
    dock = document.createElement("div");
    dock.id = DOCK_ID;
    dock.className = TOAST_DOCK_CLASS;
    const clear = document.createElement("div");
    clear.dataset["toastSlot"] = "clear";
    clear.className = CLEAR_CLASS;
    dock.append(clear);
    for (const slot of TOAST_SLOTS) {
      const child = document.createElement("div");
      child.dataset["toastSlot"] = String(slot);
      child.className = SLOT_CLASS;
      child.style.setProperty("--deck-z", String(DECK_Z[slot]));
      dock.append(child);
    }
    document.body.append(dock);
  }
  return dock.querySelector<HTMLElement>(`[data-toast-slot="${order}"]`) ?? dock;
}

/**
 * A toaster's viewport, mounted into the shared dock. `order` places the toaster in the column:
 * a lower number sits higher. Renders nothing on the server, which is fine because a toast only
 * opens after data arrives in the browser.
 */
export function ToastStackViewport({ order, className }: { order: ToastSlot; className?: string }) {
  // Created on the client's first render; on the server there is no document, so nothing renders.
  const [slot] = useState<HTMLElement | null>(() => (typeof document === "undefined" ? null : slotElement(order)));
  if (!slot) return null;
  return createPortal(
    <Toast.Viewport
      className={cn("m-0 flex w-full min-w-0 list-none flex-col p-0 outline-none pointer-coarse:grid", className)}
    />,
    slot,
  );
}

/** Every toast that is up, whichever toaster it came from. */
const toastStack = createAwayStack();

/** At the top of a touch screen it leaves up or to a side, in the corner of a desk right or down. */
const dockWays = (): readonly SwipeWay[] =>
  window.matchMedia?.("(pointer: coarse)").matches ? ["up", "left", "right"] : ["right", "down"];

/**
 * One toast. It goes away by a swipe (use-swipe-away.ts), by its close button, by Escape and when its time is
 * up; `onGone` takes it out of the toaster's list. That only clears the screen: what it told about stays yours.
 */
export function StackToast({
  onGone,
  children,
  "data-testid": testId,
}: {
  onGone: () => void;
  children: ReactNode;
  "data-testid"?: string;
}) {
  const { ref, away } = useSwipeAway<HTMLLIElement>({ ways: dockWays, onAway: onGone });
  useEffect(() => toastStack.add(away), [away]);
  return (
    <Toast.Root
      ref={ref}
      // Open until it has left: Radix would take it off in one frame.
      open
      onOpenChange={(open) => !open && away()}
      // Radix has a swipe of its own, one way only; this keeps it out (it skips a handled move).
      onPointerMove={(event) => event.preventDefault()}
      className={TOAST_ROOT_CLASS}
      data-testid={testId}
    >
      {children}
      <Toast.Close asChild>
        <DismissButton className="-my-1.5 -mr-2 self-start" />
      </Toast.Close>
    </Toast.Root>
  );
}

/** Puts every toast away at once, from three of them on. Mount it once, next to the toasters. */
export function ClearToasts() {
  const count = useSyncExternalStore(toastStack.subscribe, toastStack.count, () => 0);
  if (count < CLEAR_ALL_FROM) return null;
  return createPortal(
    <Button
      variant="ghost"
      onClick={() => toastStack.clear()}
      className="pointer-events-auto mb-2 h-9 rounded-full bg-surface-1 px-4 text-primary shadow-overlay-100 pointer-coarse:h-11"
    >
      Clear all
    </Button>,
    slotElement("clear"),
  );
}
