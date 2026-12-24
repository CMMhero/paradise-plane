import { useCallback, useEffect, useRef, type PointerEvent } from "react";

/** Held this long, the bubble or the wheel opens. */
export const HOLD_MS = 250;

/** A tick under the thumb where the phone has one. */
export const tick = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Not allowed here: it is only a nicety.
  }
};

export const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Handlers = {
  /** The hold time is up with the finger down at (`x`, `y`). Return true when something opened: the rest of this press then goes to it. */
  onHold: (x: number, y: number) => boolean;
  /** The finger moved, after something opened. */
  onMove: (x: number, y: number) => void;
  /** The finger lifted, after something opened. */
  onRelease: (x: number, y: number) => void;
  /** A short press that ended on the button. */
  onTap: () => void;
  /** The browser took the press away (a sheet opened, a call came in). */
  onAbort: () => void;
};

/**
 * Press, hold, slide, release for one finger on a button, by pointer id with capture, so it keeps
 * working while the other thumb steers. Spread the result on the button. A press that was held but
 * opened nothing ends as nothing, not as a tap; one let go off the button is a change of mind.
 */
export function useHoldPress(handlers: Handlers, holdMs = HOLD_MS) {
  const hold = useRef<{ id: number; timer: number; x: number; y: number; opened: boolean } | null>(null);
  const live = useRef(handlers);
  live.current = handlers;

  const drop = useCallback(() => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }, []);
  // Taken away mid-hold (a sheet opened): nothing fires later.
  useEffect(() => drop, [drop]);

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      // The room keeps the keys and focus.
      event.preventDefault();
      if (hold.current || (event.pointerType === "mouse" && event.button !== 0)) return;
      const { pointerId, clientX, clientY } = event;
      try {
        event.currentTarget.setPointerCapture(pointerId);
      } catch {
        // The moves over the button still arrive.
      }
      const press = { id: pointerId, timer: 0, x: clientX, y: clientY, opened: false };
      press.timer = window.setTimeout(() => {
        if (hold.current !== press) return;
        press.opened = live.current.onHold(press.x, press.y);
      }, holdMs);
      hold.current = press;
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const press = hold.current;
      if (press?.id !== event.pointerId) return;
      press.x = event.clientX;
      press.y = event.clientY;
      if (press.opened) live.current.onMove(event.clientX, event.clientY);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const press = hold.current;
      if (press?.id !== event.pointerId) return;
      drop();
      if (press.opened) return live.current.onRelease(event.clientX, event.clientY);
      // Slid off it before letting go: a change of mind.
      const box = event.currentTarget.getBoundingClientRect();
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      if (inside) live.current.onTap();
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      if (hold.current?.id !== event.pointerId) return;
      drop();
      live.current.onAbort();
    },
  };
}
