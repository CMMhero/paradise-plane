import { useCallback, useEffect, useState, type RefObject } from "react";

/**
 * Full screen for one element. Uses the browser's Fullscreen API where it exists; on a phone browser that has none
 * for elements (iPhone Safari) it falls back to filling the viewport with a fixed layer (`fake`). Esc leaves both.
 *
 * Something else may hold full screen already (the lobby puts the whole page in it while the pack stage sits in its
 * side panel). The stage then goes full screen on top of it, and leaving gives the page back its own full screen:
 * only a full screen that is this element's is ever exited here.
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
    // Capture, and handled: Esc leaves the stage's full screen without also closing the panel it sits in.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setFake(false);
    };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [fake]);

  // Leave full screen when the stage goes away (the next pack, a page change, the panel closing): only its own.
  useEffect(() => {
    // Read at mount: by cleanup React has already cleared the ref.
    const element = ref.current;
    return () => {
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, [ref]);

  const toggle = useCallback(() => {
    if (fake) return setFake(false);
    const element = ref.current;
    if (!element) return;
    if (document.fullscreenElement === element) return void document.exitFullscreen().catch(() => {});
    if (typeof element.requestFullscreen !== "function") return setFake(true);
    element.requestFullscreen().catch(() => setFake(true));
  }, [fake, ref]);

  return { active: native || fake, fake, toggle };
}
