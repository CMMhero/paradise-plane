import { useCallback, useEffect, useState, type RefObject } from "react";

/**
 * Full screen for one element. Uses the browser's Fullscreen API where it exists; on a phone browser that has none
 * for elements (iPhone Safari) it falls back to filling the viewport with a fixed layer (`fake`). Esc leaves both.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [native, setNative] = useState(false);
  const [fake, setFake] = useState(false);

  useEffect(() => {
    const onChange = () => setNative(document.fullscreenElement !== null && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [ref]);

  useEffect(() => {
    if (!fake) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setFake(false);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [fake]);

  // Leave full screen when the stage goes away (the next pack, a page change).
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    },
    [],
  );

  const toggle = useCallback(() => {
    if (fake) return setFake(false);
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {});
    const element = ref.current;
    if (!element) return;
    if (typeof element.requestFullscreen !== "function") return setFake(true);
    element.requestFullscreen().catch(() => setFake(true));
  }, [fake, ref]);

  return { active: native || fake, fake, toggle };
}
