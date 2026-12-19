/** How long after the screensaver appears that input is ignored, so a pointer move caused by the overlay itself does not close it. */
export const GRACE_MS = 500;
/** How long after waking the rest of the same gesture (mouseup, click, keyup) is swallowed. */
export const SWALLOW_MS = 400;

export type IdleState =
  | { phase: "watching"; lastInputAt: number; swallowUntil: number }
  | { phase: "showing"; shownAt: number; lastInputAt: number; swallowUntil: number };

export type IdleEvent =
  | { type: "input"; at: number }
  /** `blocked`: a video, media or fullscreen is playing. `call`: a call is on. */
  | { type: "tick"; at: number; hidden: boolean; blocked: boolean; call: boolean }
  | { type: "preview"; at: number }
  | { type: "dismiss"; at: number };

export const startIdle = (at: number): IdleState => ({ phase: "watching", lastInputAt: at, swallowUntil: 0 });

/**
 * Whether to show the screensaver, as a pure function of events and a clock the caller injects.
 * `swallow` says the caller must stop this input from reaching the page: the one that woke it,
 * and the rest of that gesture. A hidden tab, a call or playing media restart the countdown
 * rather than pause it, so the screensaver never appears the moment they end.
 */
export function idleStep(
  state: IdleState,
  event: IdleEvent,
  idleMs: number | null,
): { state: IdleState; swallow: boolean } {
  switch (event.type) {
    case "input": {
      if (state.phase === "showing") {
        if (event.at - state.shownAt < GRACE_MS) return { state, swallow: true };
        return {
          state: { phase: "watching", lastInputAt: event.at, swallowUntil: event.at + SWALLOW_MS },
          swallow: true,
        };
      }
      return { state: { ...state, lastInputAt: event.at }, swallow: event.at < state.swallowUntil };
    }
    case "tick": {
      if (state.phase === "showing") {
        // The radio may play under it; only a call takes the screen back.
        return event.call
          ? { state: { phase: "watching", lastInputAt: event.at, swallowUntil: 0 }, swallow: false }
          : { state, swallow: false };
      }
      if (event.hidden || event.blocked || event.call) {
        return { state: { ...state, lastInputAt: event.at }, swallow: false };
      }
      if (idleMs !== null && event.at - state.lastInputAt >= idleMs) {
        return {
          state: { phase: "showing", shownAt: event.at, lastInputAt: state.lastInputAt, swallowUntil: 0 },
          swallow: false,
        };
      }
      return { state, swallow: false };
    }
    case "preview":
      return {
        state: { phase: "showing", shownAt: event.at, lastInputAt: state.lastInputAt, swallowUntil: 0 },
        swallow: false,
      };
    case "dismiss":
      return { state: { phase: "watching", lastInputAt: event.at, swallowUntil: 0 }, swallow: false };
  }
}
