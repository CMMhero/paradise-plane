import { useEffect, useState } from "react";

/** How far outside the screen a tile already counts as near, so it is drawn by the time it scrolls in. */
const MARGIN = "240px";

const waiting = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | null = null;

/**
 * Calls `near` once, when `element` first comes near the screen. Every caller shares one observer, so a grid
 * of hundreds of tiles costs one. Without IntersectionObserver (old browsers, tests) that is at once.
 * Returns a cancel.
 */
export function whenNear(element: Element, near: () => void): () => void {
  if (typeof IntersectionObserver !== "function") {
    near();
    return () => {};
  }
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        observer?.unobserve(target);
        const then = waiting.get(target);
        waiting.delete(target);
        then?.();
      }
    },
    { rootMargin: MARGIN },
  );
  waiting.set(element, near);
  observer.observe(element);
  return () => {
    waiting.delete(element);
    observer?.unobserve(element);
  };
}

/** A frame that never comes (a hidden tab) is waited for no longer than this. */
const NO_FRAME_MS = 250;

/** Runs `then` once what is on the page now has been shown, so a panel is up before its tiles are built. */
export function afterPaint(then: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const go = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    timer = setTimeout(then, 0);
  };
  const frame = requestAnimationFrame(go);
  timer = setTimeout(go, NO_FRAME_MS);
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}

/** Tiles in the first draw of a grid (about a panel of them), and in each one after. */
const FIRST = 16;
const MORE = 24;

/**
 * How many of `total` tiles to draw now: a screenful at once, the rest in the next few moments, so a grid of a
 * hundred opens without one long stop. Not a transition: the room draws every frame, and React would give a
 * transition only the crumbs between them. Tests (no IntersectionObserver) get them all.
 */
export function useGrowing(total: number, first = FIRST): number {
  const [count, setCount] = useState(() => (typeof IntersectionObserver === "function" ? first : Infinity));
  const more = count < total;
  useEffect(() => {
    if (!more) return;
    return afterPaint(() => setCount(count + MORE));
  }, [count, more]);
  return Math.min(count, total);
}
