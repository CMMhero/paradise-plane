import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

const keyOf = (sub: string) => `plaza-lobby:${sub}:fullscreen`;

function remember(sub: string | null, on: boolean) {
  if (!sub) return;
  try {
    window.localStorage.setItem(keyOf(sub), on ? "1" : "0");
  } catch {
    // Only a convenience.
  }
}

function remembered(sub: string): boolean {
  try {
    return window.localStorage.getItem(keyOf(sub)) === "1";
  } catch {
    return false;
  }
}

type KeyboardLock = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };
const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

type OrientationLock = ScreenOrientation & { lock?: (orientation: string) => Promise<void> };

/**
 * Full screen for the lobby stage. The stage becomes a fixed layer over the whole window (CSS),
 * and the browser's Fullscreen API hides the browser's own bars where it is allowed. The API is
 * asked for the whole page, not the stage: menus, popovers and dialogs from the panels render in
 * a portal at the end of <body>, and they would vanish under a fullscreen stage element. Where the
 * API is missing or refused (iOS Safari), the fixed layer alone does the job. The choice is
 * remembered per person; on the next visit the fixed layer comes back (browsers only allow the
 * API after a tap).
 *
 * Esc belongs to the topmost open layer first (a panel, a menu), and leaves full screen only when
 * none is open. In the API's full screen the browser keeps Esc for itself, so it is asked to hand the
 * key over (Keyboard Lock: Chrome and Edge, where holding Esc still leaves). Elsewhere (Firefox, Safari)
 * Esc ends the API's full screen whatever we do: `closeTop` then closes the layer, and the fixed layer
 * stays up. It returns whether something was open.
 */
export function useFullscreen(sub: string | null, closeTop: () => boolean) {
  const [on, setOn] = useState(false);
  const native = useRef(false);
  const latestCloseTop = useRef(closeTop);
  useLayoutEffect(() => {
    latestCloseTop.current = closeTop;
  });

  useEffect(() => {
    if (sub && remembered(sub)) setOn(true);
  }, [sub]);

  const exit = useCallback(() => {
    setOn(false);
    remember(sub, false);
    if (native.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    native.current = false;
    keyboard()?.unlock?.();
    (screen.orientation as OrientationLock | undefined)?.unlock?.();
  }, [sub]);

  const enter = useCallback(() => {
    setOn(true);
    remember(sub, true);
    const root = document.documentElement;
    if (!document.fullscreenElement && root.requestFullscreen)
      root
        .requestFullscreen({ navigationUI: "hide" })
        .then(() => {
          native.current = true;
          void keyboard()
            ?.lock?.(["Escape"])
            .catch(() => {});
          // Phones play better sideways; ignored where locking is not allowed.
          if (window.matchMedia("(pointer: coarse)").matches)
            void (screen.orientation as OrientationLock | undefined)?.lock?.("landscape").catch(() => {});
        })
        .catch(() => {});
  }, [sub]);

  // Esc (or the browser's own exit) leaves the API's full screen: leave ours too.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && native.current) {
        native.current = false;
        keyboard()?.unlock?.();
        if (latestCloseTop.current()) return;
        setOn(false);
        remember(sub, false);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [sub]);

  // Nothing behind the layer scrolls while it is up.
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, [on]);

  // Leaving the lobby page ends the API's full screen, not the remembered choice.
  useEffect(
    () => () => {
      keyboard()?.unlock?.();
      if (native.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    },
    [],
  );

  const toggle = useCallback(() => (on ? exit() : enter()), [on, enter, exit]);
  return useMemo(() => ({ on, enter, exit, toggle }), [on, enter, exit, toggle]);
}
