import { useEffect, type RefObject } from "react";

/** Where typing and selecting must keep working. */
const FIELDS = "input, textarea, select, [contenteditable='true']";

/**
 * The pack experience is a thing to handle, not a text to read: nothing in `ref` can be selected or dragged out, by a
 * double or triple click, a drag across, a long press or Ctrl+A. One listener set on the shared stage root, with
 * `.tcg-nosel` for the styles; React has no `onSelectStart`. Clicks, focus and screen readers are untouched.
 */
export function useNoSelect(ref: RefObject<HTMLElement | null>, wholeScreen: boolean) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const inField = (event: Event) => (event.target as Element | null)?.closest?.(FIELDS) != null;
    const stop = (event: Event) => {
      if (!inField(event)) event.preventDefault();
    };
    // The second and third press of a double or triple click start a selection in some browsers whatever the CSS says.
    const press = (event: MouseEvent) => {
      if (event.detail > 1) stop(event);
    };
    const selectAll = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "a" || inField(event)) return;
      if (wholeScreen || root.contains(event.target as Node | null)) event.preventDefault();
    };
    root.addEventListener("selectstart", stop);
    root.addEventListener("dragstart", stop);
    root.addEventListener("mousedown", press);
    document.addEventListener("keydown", selectAll);
    return () => {
      root.removeEventListener("selectstart", stop);
      root.removeEventListener("dragstart", stop);
      root.removeEventListener("mousedown", press);
      document.removeEventListener("keydown", selectAll);
    };
  }, [ref, wholeScreen]);
}
