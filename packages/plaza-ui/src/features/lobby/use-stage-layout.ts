import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

/** Below this stage width the panel is a sheet over the room; at or above it, a column beside it. */
const SIDE_MIN_WIDTH = 900;
const MIN_HEIGHT = 360;
const BOTTOM_GAP = 16;

export type StageLayout = {
  /** The panel sits beside the room (wide screens, and phones held sideways). */
  side: boolean;
  /** A touch screen: show the joystick and don't grab keyboard focus. */
  coarse: boolean;
  /** Stage height that fills the window below where the stage starts. */
  fillHeight: number;
};

/** Wide, or a phone on its side (short and wider than tall): the room keeps its height, so the panel goes beside it. */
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

export function useStageLayout(ref: RefObject<HTMLElement | null>): StageLayout {
  const coarse = useMedia("(pointer: coarse)");
  const [size, setSize] = useState({ width: 0, height: 0, fill: 560 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const fixed = element.dataset.fullscreen !== undefined;
      // The stage fills the window from where it starts down; full screen is the whole window.
      const fill = Math.max(MIN_HEIGHT, Math.round(window.innerHeight - Math.max(0, rect.top) - BOTTOM_GAP));
      setSize((previous) => ({
        width: Math.round(rect.width),
        height: Math.round(fixed ? window.innerHeight : rect.height),
        fill: fixed ? previous.fill : fill,
      }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref]);

  return { side: size.width > 0 && sideBySide(size.width, size.height), coarse, fillHeight: size.fill };
}
