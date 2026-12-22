import { createContext, useContext, useLayoutEffect, useState, type RefObject } from "react";

/**
 * How the Collection book lays out, from the width of the hub it sits in (not the screen): the hub is a page on a
 * desk, a 24-28rem side panel in the lobby, or a bottom sheet on a phone.
 *
 * - `single`: one page at a time, the bookmarks along the top, 2 x 2 tiles a page.
 * - `spread`: two facing pages, the bookmarks out of the right edge, 3 x 3 tiles a page.
 */
export type BookMode = "single" | "spread";

/**
 * The widest hub that still shows one page: 34rem at the default 16px. Kept in px on both sides so the script and
 * the stylesheet can never disagree: flip-book.css and daily-pack.css switch on `@container cb-hub (width <= 544px)`.
 */
export const SINGLE_MAX_PX = 544;

/** The mode for a hub this wide. Zero (not measured yet, no layout as in tests or a server render) is a spread. */
export function bookMode(width: number): BookMode {
  return width > 0 && width <= SINGLE_MAX_PX ? "single" : "spread";
}

export const perViewOf = (mode: BookMode): 1 | 2 => (mode === "single" ? 1 : 2);

/** The mode of the hub around a book. Outside a hub (a book on its own) it is a spread. */
export const BookModeContext = createContext<BookMode>("spread");
export const useBookMode = () => useContext(BookModeContext);

type Observer = Pick<ResizeObserver, "observe" | "disconnect">;
type Env = {
  ResizeObserver?: new (callback: ResizeObserverCallback) => Observer;
  requestAnimationFrame: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame: (id: number) => void;
};

/**
 * Watches `element`'s width and reports the mode only when it changes, at most once a frame. A drag of the window
 * or the panel resizes the hub every frame; the book re-renders only on the two crossings of the breakpoint.
 * Returns the stop function.
 */
export function watchBookMode(
  element: Element,
  current: BookMode,
  onChange: (mode: BookMode) => void,
  env: Env = globalThis as unknown as Env,
): () => void {
  if (!env.ResizeObserver) return () => {};
  let reported = current;
  let pending: BookMode | null = null;
  let frame = 0;
  const flush = () => {
    frame = 0;
    if (pending !== null && pending !== reported) {
      reported = pending;
      onChange(pending);
    }
    pending = null;
  };
  const observer = new env.ResizeObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    const next = bookMode(entry.contentRect.width);
    if (next === reported && pending === null) return;
    pending = next;
    if (!frame) frame = env.requestAnimationFrame(flush);
  });
  observer.observe(element);
  return () => {
    observer.disconnect();
    if (frame) env.cancelAnimationFrame(frame);
  };
}

/**
 * The mode for the hub at `ref`: measured before the first paint, then kept up to date. Give the result to
 * `BookModeContext` so every book in the hub (and its tile layout) agrees with the hub's container queries.
 */
export function useMeasuredBookMode(ref: RefObject<HTMLElement | null>): BookMode {
  const [mode, setMode] = useState<BookMode>("spread");
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const first = bookMode(element.getBoundingClientRect().width);
    setMode(first);
    return watchBookMode(element, first, setMode);
  }, [ref]);
  return mode;
}
