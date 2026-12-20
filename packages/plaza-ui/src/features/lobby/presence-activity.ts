import { AWAY_AFTER_MS, PRESENCE_PULSE_MS } from "@plaza/contracts";

/**
 * Whether the person is at this tab: away while the tab is hidden or after `AWAY_AFTER_MS` with
 * no key, click, scroll or touch anywhere on the page (any Space page, not only the lobby).
 *
 * Listeners hear a report on every change and, while the person is active, at most once per
 * `PRESENCE_PULSE_MS` when they use the page, so the server never marks them idle. The pulse comes
 * from input, not a timer, so a quiet tab costs nothing. The page listeners and the one timer are
 * there only while someone listens.
 */

export type PresenceReport = { away: boolean };

export type ActivitySource = {
  away(): boolean;
  /** Hear reports. Returns the function that stops listening. */
  subscribe(listener: (report: PresenceReport) => void): () => void;
};

/** What the tracker needs from the page, so tests can hand in fakes. */
export type ActivityDeps = {
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  hidden?: () => boolean;
  /** Adds the page listeners; returns the function that removes them. */
  listen?: (onInput: () => void, onVisibility: () => void) => () => void;
};

const INPUT_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;

function listenToPage(onInput: () => void, onVisibility: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const options = { capture: true, passive: true } as const;
  for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, options);
  window.addEventListener("focus", onInput, options);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, options);
    window.removeEventListener("focus", onInput, options);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

export function createActivityTracker(deps: ActivityDeps = {}): ActivitySource {
  const now = deps.now ?? Date.now;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const hidden = deps.hidden ?? (() => typeof document !== "undefined" && document.hidden);
  const listen = deps.listen ?? listenToPage;

  const listeners = new Set<(report: PresenceReport) => void>();
  let lastInputAt = 0;
  let lastReportAt = 0;
  let away = false;
  let timer: unknown = null;
  let unlisten: (() => void) | null = null;

  function report() {
    lastReportAt = now();
    for (const listener of listeners) listener({ away });
  }

  /** One timer at a time, for when the quiet stretch would run out. */
  function watch() {
    if (timer !== null || away || listeners.size === 0) return;
    const left = lastInputAt + AWAY_AFTER_MS - now();
    timer = setTimer(
      () => {
        timer = null;
        if (away) return;
        if (now() - lastInputAt >= AWAY_AFTER_MS) {
          away = true;
          report();
        } else watch();
      },
      Math.max(1_000, left),
    );
  }

  function onInput() {
    if (hidden()) return;
    lastInputAt = now();
    if (away) {
      away = false;
      report();
    } else if (lastInputAt - lastReportAt >= PRESENCE_PULSE_MS) report();
    watch();
  }

  function onVisibility() {
    if (hidden()) {
      if (timer !== null) clearTimer(timer);
      timer = null;
      if (!away) {
        away = true;
        report();
      }
      return;
    }
    // Coming back to the tab counts as using it.
    onInput();
  }

  return {
    away: () => away,
    subscribe(listener) {
      listeners.add(listener);
      if (!unlisten) {
        unlisten = listen(onInput, onVisibility);
        // Nobody listened before: the page was not watched, so the quiet stretch starts now.
        lastInputAt = now();
        away = hidden();
        watch();
      }
      return () => {
        if (!listeners.delete(listener) || listeners.size > 0) return;
        unlisten?.();
        unlisten = null;
        if (timer !== null) clearTimer(timer);
        timer = null;
      };
    },
  };
}
