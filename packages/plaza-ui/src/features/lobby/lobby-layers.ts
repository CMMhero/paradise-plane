import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { isTyping } from "./shortcuts";

/**
 * How the lobby's layers (panels, sheets, the emote picker, the person card) close: Escape from
 * anywhere inside the stage, a tap outside a transient popover, and the "a panel app has the keys"
 * flag the room's key handler checks.
 */

type EscapeLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "metaKey" | "defaultPrevented"> & {
  target: EventTarget | null;
};

/**
 * What Escape does: `close` the topmost lobby layer, `leave-field` (blur the text field first, so
 * a half-typed entry is not thrown away with its panel; the next Escape closes), or nothing.
 * Nothing when a layer already used it (a Radix menu or dialog, the chat box, the emote picker
 * and the person card call `preventDefault`), or when focus is outside the stage: Space's own
 * modals and menus keep their Escape.
 */
export function escapeAction(event: EscapeLike, stage: Node): "close" | "leave-field" | null {
  if (event.key !== "Escape" || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return null;
  const target = event.target;
  const element = target && typeof (target as Element).closest === "function" ? (target as Element) : null;
  // The phone sheet is the lobby's own, in a portal outside the stage.
  const ours = !element || stage.contains(element) || element.closest("[data-lobby-sheet]") !== null;
  if (!ours && element !== element.ownerDocument.body) return null;
  return element && isTyping(element) ? "leave-field" : "close";
}

/** The lobby's own layers, in the order Escape closes them; the save question and the studio come before them (lobby-page.tsx). */
const FLOATING = ["apps", "wheel", "help", "mapDialog", "golf", "lift", "drink", "rooms", "picker", "card"] as const;
export type FloatingLayer = (typeof FLOATING)[number];
/** The docked map and the side panel lie beside each other: the one used last closes first. */
export type DockedLayer = "map" | "panel";

/** What Escape closes now, or null when nothing is open (then it leaves full screen). */
export function topLayer(
  open: Partial<Record<FloatingLayer | DockedLayer, boolean>>,
  lastUsed: DockedLayer,
): FloatingLayer | DockedLayer | null {
  const floating = FLOATING.find((layer) => open[layer]);
  if (floating) return floating;
  if (open[lastUsed]) return lastUsed;
  return open.map ? "map" : open.panel ? "panel" : null;
}

/**
 * A modal layer is open somewhere on the page (a Radix dialog or alert dialog, Space's own
 * modals and the lobby's own phone sheet included): the room never takes focus out of it. A dialog
 * marked `aria-modal="false"` (the sheet on its way out) does not count.
 */
export function modalOpen(doc: Document): boolean {
  return (
    doc.querySelector(
      "[role='dialog'][aria-modal='true'], [role='alertdialog'][aria-modal='true'], [role='alertdialog'][data-state='open'], [role='dialog'][data-state='open']:not([aria-modal='false'])",
    ) !== null
  );
}

/**
 * When the room (the lobby canvas) may take keyboard focus by itself, so the walking keys, E, Tab,
 * the shortcuts and the wheel work without a click first:
 * - `mount`: the lobby just opened. Focus anywhere but a text field (the Space nav link that
 *   opened the page, <body>) comes to the room.
 * - `lost`: a panel, sheet, popover or dialog just closed. Only when focus fell to <body> or to a
 *   node that left the page with it, so a person who moved on to another control keeps it.
 * - `room`: the room changed. Focus left on <body> or on a control inside the stage (the room
 *   chip, a panel's Go button) comes back to the room; focus outside the stage stays put.
 * Never while the person types in a field or while a modal dialog is open.
 */
const CLOSING = ["dialog", "alertdialog", "menu"].map((role) => `[role='${role}'][data-state='closed']`).join(", ");

export function mayFocusRoom(doc: Document, stage: Node | null, reason: "mount" | "lost" | "room"): boolean {
  if (!stage || modalOpen(doc)) return false;
  const active = doc.activeElement;
  // Focus left in a Radix layer playing its closing animation counts as lost too.
  const nowhere = !active || active === doc.body || !active.isConnected || active.closest(CLOSING) !== null;
  if (nowhere) return true;
  if (isTyping(active)) return false;
  if (active.tagName === "CANVAS" && stage.contains(active)) return false;
  if (reason === "lost") return false;
  if (reason === "room") return stage.contains(active);
  return true;
}

const inApp = (target: EventTarget | null) =>
  target !== null && typeof (target as Element).closest === "function"
    ? (target as Element).closest("[data-lobby-app]") !== null
    : false;

/**
 * Whether the person is using an app in a panel (`data-lobby-app`): its clicks and keys are its
 * own, even when the browser reports focus on <body>. A press anywhere decides it; focus moving
 * somewhere else (the room after a panel closes, a Space field) gives the keys back too, so the
 * character walks again without an extra click on the room.
 */
export function createAppFocus() {
  let active = false;
  return {
    pointerDown(target: EventTarget | null) {
      active = inApp(target);
      return active;
    },
    focusIn(target: EventTarget | null) {
      active = inApp(target);
      return active;
    },
    get active() {
      return active;
    },
  };
}

/**
 * Closes a transient layer on a press outside it. `ignore` matches the button that toggles it, so
 * that press toggles instead of closing and reopening. Off while `active` is false.
 */
export function useOutsideClose(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
  { active = true, ignore }: { active?: boolean; ignore?: string } = {},
) {
  const latest = useRef(onClose);
  useLayoutEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || ref.current?.contains(target)) return;
      if (target instanceof Element && ignore && target.closest(ignore)) return;
      latest.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [ref, active, ignore]);
}
