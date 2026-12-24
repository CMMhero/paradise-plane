import { Toast } from "radix-ui";
import { useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";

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
  "pointer-events-none fixed right-0 bottom-0 z-50 flex max-h-dvh w-full max-w-sm flex-col justify-end gap-2 overflow-hidden p-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]" +
  " pointer-coarse:inset-x-0 pointer-coarse:top-0 pointer-coarse:bottom-auto pointer-coarse:mx-auto pointer-coarse:grid pointer-coarse:p-2 pointer-coarse:pt-[max(0.375rem,env(safe-area-inset-top))]" +
  // Below the header of a lobby panel, never over its close button.
  " pointer-coarse:[body:has([data-lobby-sheet],[data-look-studio])_&]:pt-[calc(5rem+env(safe-area-inset-top))]";

/** The classes every toast body uses: wraps long names, never wider than the dock. */
export const TOAST_ROOT_CLASS =
  "pointer-events-auto flex w-full min-w-0 items-center gap-3 rounded-xl bg-surface-1 p-4 text-primary shadow-overlay-100 [overflow-wrap:anywhere]" +
  " pointer-coarse:[grid-area:1/1] pointer-coarse:gap-2 pointer-coarse:px-3 pointer-coarse:py-2";

export const TOAST_SLOTS = [1, 2, 3, 4, 5] as const;
export type ToastSlot = (typeof TOAST_SLOTS)[number];
/** Front to back in the touch deck: coins (6 s), XP (6 s), badges (8 s), new looks (9 s), packs (10 s). */
const DECK_Z: Record<ToastSlot, number> = { 5: 5, 2: 4, 3: 3, 4: 2, 1: 1 };

/** Hidden until it holds a toast (`li`), so empty slots add no gap to the column. In a deck they share a cell. */
const SLOT_CLASS =
  "hidden w-full min-w-0 flex-col gap-2 has-[li]:flex pointer-coarse:z-(--deck-z) pointer-coarse:[grid-area:1/1]";

/** The dock, created once, with one child per slot so toasters keep a fixed top-to-bottom order. */
function slotElement(order: ToastSlot): HTMLElement {
  let dock = document.getElementById(DOCK_ID);
  if (!dock) {
    dock = document.createElement("div");
    dock.id = DOCK_ID;
    dock.className = TOAST_DOCK_CLASS;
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
      className={cn("m-0 flex w-full min-w-0 list-none flex-col gap-2 p-0 outline-none pointer-coarse:grid", className)}
    />,
    slot,
  );
}
