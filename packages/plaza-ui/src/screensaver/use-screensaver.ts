import { useCallback, useEffect, useRef, useState } from "react";
import { SWALLOW_MS, idleStep, startIdle, type IdleEvent, type IdleState } from "./idle";
import { idleMsOf, useScreensaverSettings } from "./settings";

const TICK_MS = 5000;
const PREVIEW_EVENT = "paradise:screensaver-preview";

/** The "Preview now" button. The screensaver itself lives in the host's layout, so it listens for this. */
export const requestScreensaverPreview = () => window.dispatchEvent(new Event(PREVIEW_EVENT));

/** Events that count as a person being there. Pointer move and wheel never need to be stopped, so they stay passive. */
const PASSIVE = ["pointermove", "wheel", "touchstart", "touchmove"] as const;
const SWALLOWABLE = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "touchend",
  "keydown",
  "keyup",
] as const;

/** Something is playing that a person is watching: fullscreen, a `<video>`, or a page that set `mediaSession`. */
export function mediaIsPlaying(): boolean {
  if (document.fullscreenElement) return true;
  if ("mediaSession" in navigator && navigator.mediaSession.playbackState === "playing") return true;
  return [...document.querySelectorAll("video")].some(
    (video) => !video.paused && !video.ended && video.readyState > 2 && !video.closest("[data-screensaver]"),
  );
}

/**
 * Drives the screensaver for a host. `available` is whether Plaza and its Display are on for this
 * person; `callActive` is the host's own call state. The input listeners and the timer exist only
 * while the setting is on or the screensaver is showing; with it off, only the preview listener runs.
 */
export function useScreensaver({ available, callActive }: { available: boolean; callActive: boolean }) {
  const settings = useScreensaverSettings();
  const idleMs = idleMsOf(settings);
  const [showing, setShowing] = useState(false);
  /** True for a moment after waking, so the rest of the gesture is still swallowed with the setting off. */
  const [tail, setTail] = useState(false);
  const call = useRef(callActive);
  call.current = callActive;
  const machine = useRef<IdleState>(startIdle(Date.now()));
  const previousIdleMs = useRef<number | null | undefined>(undefined);
  const idleMsRef = useRef(idleMs);
  idleMsRef.current = idleMs;

  const send = useCallback((event: IdleEvent) => {
    const result = idleStep(machine.current, event, idleMsRef.current);
    const changed = result.state.phase !== machine.current.phase;
    machine.current = result.state;
    if (changed) {
      setShowing(result.state.phase === "showing");
      if (result.state.phase === "watching") setTail(true);
    }
    return result.swallow;
  }, []);

  useEffect(() => {
    if (!tail) return;
    const id = setTimeout(() => setTail(false), SWALLOW_MS + 100);
    return () => clearTimeout(id);
  }, [tail]);

  useEffect(() => {
    if (!available) return;
    const onPreview = () => send({ type: "preview", at: Date.now() });
    window.addEventListener(PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(PREVIEW_EVENT, onPreview);
  }, [available, send]);

  useEffect(() => {
    if (!available) {
      machine.current = startIdle(Date.now());
      setShowing(false);
      return;
    }
    if (previousIdleMs.current !== idleMs) {
      previousIdleMs.current = idleMs;
      if (machine.current.phase !== "showing") machine.current = startIdle(Date.now());
    }
    if (idleMs === null && !showing && !tail) return;
    const onInput = (event: Event) => {
      if (event instanceof PointerEvent && event.type === "pointermove" && !event.movementX && !event.movementY) return;
      if (send({ type: "input", at: Date.now() })) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    };
    for (const name of PASSIVE) window.addEventListener(name, onInput, { capture: true, passive: true });
    for (const name of SWALLOWABLE) window.addEventListener(name, onInput, { capture: true });
    const timer = setInterval(
      () =>
        send({
          type: "tick",
          at: Date.now(),
          hidden: document.visibilityState === "hidden",
          blocked: mediaIsPlaying(),
          call: call.current,
        }),
      TICK_MS,
    );
    return () => {
      clearInterval(timer);
      for (const name of PASSIVE) window.removeEventListener(name, onInput, { capture: true });
      for (const name of SWALLOWABLE) window.removeEventListener(name, onInput, { capture: true });
    };
  }, [available, idleMs, showing, tail, send]);

  return { showing, settings };
}
