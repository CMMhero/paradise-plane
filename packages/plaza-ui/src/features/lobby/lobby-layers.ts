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
  if (element && element !== element.ownerDocument.body && !stage.contains(element)) return null;
  return element && isTyping(element) ? "leave-field" : "close";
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
