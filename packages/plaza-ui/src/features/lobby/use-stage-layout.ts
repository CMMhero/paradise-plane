import { useLayoutEffect, useState, useSyncExternalStore, type RefObject } from "react";

/** Below this stage width the panel is a sheet over the room; at or above it, a column at its side. */
const SIDE_MIN_WIDTH = 900;
/** Shorter than this the room is not worth showing; the page scrolls instead. */
const MIN_HEIGHT = 160;
const BOTTOM_GAP = 12;
const SHORT_HEIGHT = 480;

export type StageLayout = {
  /** The panel sits at the side of the room. Not on a phone held sideways: there it is a drawer over the whole height. */
  side: boolean;
  /** A touch screen: show the joystick, hide key hints and don't grab keyboard focus. */
  coarse: boolean;
  /** Stage height that fills what is visible of its scroller below where the stage starts. */
  fillHeight: number;
  /** Too short for a sheet over part of the room: panels take the whole stage above the bar. */
  short: boolean;
  /** The stage's size in CSS pixels (the window's height in full screen); 0 before the first measure. */
  width: number;
  height: number;
};

/** Wide, or a phone on its side (short and wider than tall): the room keeps its height, so the panel goes at the side. */
export const sideBySide = (width: number, height: number) =>
  width >= SIDE_MIN_WIDTH || (height < 520 && width > height * 1.3 && width >= 600);

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The nearest ancestor that scrolls (Space's content area), or null when the page itself scrolls. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

/**
 * Where the visible area ends, in viewport pixels: the bottom of the scroller the stage lives in
 * (in Space, the content area above its bottom navigation bar), or of the visual viewport (the
 * part of the window not covered by an on-screen keyboard or browser bars).
 */
export function visibleBottom(element: HTMLElement): number {
  const viewport = window.visualViewport;
  const windowBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  const scroller = scrollerOf(element);
  return scroller ? Math.min(windowBottom, scroller.getBoundingClientRect().bottom) : windowBottom;
}

/** The stage's height so all of it, its action bar included, fits on screen from `top` down. */
export const fitHeight = (top: number, bottom: number) =>
  Math.max(MIN_HEIGHT, Math.round(bottom - Math.max(0, top) - BOTTOM_GAP));

export function useStageLayout(ref: RefObject<HTMLElement | null>): StageLayout {
  const coarse = useMedia("(pointer: coarse)");
  const [size, setSize] = useState({ width: 0, height: 0, fill: 560 });

  // Before the first paint: measured after it, the bar and the card jumped to their places in view.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const fixed = element.dataset.fullscreen !== undefined;
      setSize((previous) => {
        const fill = fixed ? previous.fill : fitHeight(rect.top, visibleBottom(element));
        // The stage is about to be `fill` tall. Its height until now would leave the card in it short until the
        // next measure, which waits behind the first painting of the room.
        return { width: Math.round(rect.width), height: fixed ? window.innerHeight : fill, fill };
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [ref]);

  return {
    side: size.width > 0 && sideBySide(size.width, size.height) && !(coarse && size.height < SHORT_HEIGHT),
    coarse,
    fillHeight: size.fill,
    short: size.height > 0 && size.height < SHORT_HEIGHT,
    width: size.width,
    height: size.height,
  };
}
