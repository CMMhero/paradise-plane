import { useEffect, useState, useSyncExternalStore, type PointerEvent } from "react";

/** The mouse rests on a choice this long before it shows, so a list scrolling under it redraws nothing. */
export const HOVER_MS = 45;
/** Off a choice, the next one has this long to take over before the draft comes back. */
export const LEAVE_MS = 110;
/** A locked choice that was tapped shows this long: a finger has no way to move off it. */
const TAP_MS = 2_500;

export type HoverHandlers = {
  onPointerEnter: (event: PointerEvent) => void;
  onPointerLeave: () => void;
  onPointerDown: (event: PointerEvent) => void;
};

/**
 * What the mouse is over, as a preview: `get` gives it while the mouse rests on a choice, null again once it
 * leaves them. Only ever a picture; picking is the choice's own business. A finger never previews by touching.
 * It is a store, read with `useShown` by the stage alone, so trying a tile on draws no grid again.
 */
export type HoverPreview<T> = {
  get: () => T | null;
  subscribe: (listener: () => void) => () => void;
  /** Put these on a choice. `make` builds its preview when it is first needed. */
  on: (make: () => T) => HoverHandlers;
  /** Shows one at once: a choice reached by keyboard, or a locked one just pressed. */
  show: (value: T) => void;
  /** Back to the draft at once: something was picked, or the choices went away. */
  clear: () => void;
  /** Whether the last press was a finger, whose focus must not open a preview. */
  touched: () => boolean;
};

function createHoverPreview<T>(): HoverPreview<T> {
  let shown: T | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let touch = false;
  const listeners = new Set<() => void>();
  const put = (value: T | null) => {
    clearTimeout(timer);
    if (value === shown) return;
    shown = value;
    for (const listener of listeners) listener();
  };
  const later = (make: () => T | null, ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => put(make()), ms);
  };
  return {
    get: () => shown,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear: () => put(null),
    touched: () => touch,
    show: (value) => {
      put(value);
      if (touch) later(() => null, TAP_MS);
    },
    on: (make) => ({
      onPointerEnter: (event) => {
        if (event.pointerType !== "touch") later(make, HOVER_MS);
      },
      onPointerLeave: () => later(() => null, LEAVE_MS),
      onPointerDown: (event) => {
        touch = event.pointerType === "touch";
      },
    }),
  };
}

/** A panel's hover preview. Reading what shows is `useShown`'s job: this never draws the panel again. */
export function useHoverPreview<T>(): HoverPreview<T> {
  const [preview] = useState(createHoverPreview<T>);
  useEffect(() => () => preview.clear(), [preview]);
  return preview;
}

export const useShown = <T>(preview: HoverPreview<T>): T | null =>
  useSyncExternalStore(preview.subscribe, preview.get, preview.get);
