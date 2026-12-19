import { describe, expect, test } from "vite-plus/test";
import { GRACE_MS, SWALLOW_MS, idleStep, startIdle, type IdleEvent, type IdleState } from "./idle";

const MIN = 60_000;
const IDLE = 5 * MIN;
const tick = (at: number, over: Partial<Extract<IdleEvent, { type: "tick" }>> = {}): IdleEvent => ({
  type: "tick",
  at,
  hidden: false,
  blocked: false,
  call: false,
  ...over,
});

function run(state: IdleState, events: IdleEvent[], idleMs: number | null = IDLE) {
  let swallowed: boolean[] = [];
  for (const event of events) {
    const result = idleStep(state, event, idleMs);
    state = result.state;
    swallowed.push(result.swallow);
  }
  return { state, swallowed };
}

describe("idle state machine", () => {
  test("shows after the quiet time and not a moment before", () => {
    expect(run(startIdle(0), [tick(IDLE - 1)]).state.phase).toBe("watching");
    expect(run(startIdle(0), [tick(IDLE)]).state.phase).toBe("showing");
  });

  test("input restarts the countdown", () => {
    const { state } = run(startIdle(0), [{ type: "input", at: 4 * MIN }, tick(IDLE)]);
    expect(state.phase).toBe("watching");
    expect(run(state, [tick(4 * MIN + IDLE)]).state.phase).toBe("showing");
  });

  test("never shows with the setting off", () => {
    expect(run(startIdle(0), [tick(99 * MIN)], null).state.phase).toBe("watching");
  });

  test("a hidden tab restarts the countdown instead of pausing it", () => {
    const hidden = run(startIdle(0), [tick(IDLE, { hidden: true })]);
    expect(hidden.state.phase).toBe("watching");
    expect(run(hidden.state, [tick(IDLE + 1000)]).state.phase).toBe("watching");
    expect(run(hidden.state, [tick(2 * IDLE)]).state.phase).toBe("showing");
  });

  test("playing media or a call blocks it the same way", () => {
    for (const over of [{ blocked: true }, { call: true }]) {
      const blocked = run(startIdle(0), [tick(IDLE, over), tick(IDLE + 1000)]);
      expect(blocked.state.phase).toBe("watching");
    }
  });

  test("the first input only wakes it, and the rest of that gesture is swallowed too", () => {
    const shown = run(startIdle(0), [tick(IDLE)]).state;
    const at = IDLE + GRACE_MS + 10;
    const woken = run(shown, [
      { type: "input", at },
      { type: "input", at: at + 100 },
      { type: "input", at: at + SWALLOW_MS + 1 },
    ]);
    expect(woken.swallowed).toEqual([true, true, false]);
    expect(woken.state.phase).toBe("watching");
  });

  test("input right after it appears does not close it, but is still kept from the page", () => {
    const shown = run(startIdle(0), [tick(IDLE)]).state;
    const result = run(shown, [{ type: "input", at: IDLE + GRACE_MS - 1 }]);
    expect(result.state.phase).toBe("showing");
    expect(result.swallowed).toEqual([true]);
  });

  test("ordinary input never counts as swallowed", () => {
    expect(run(startIdle(0), [{ type: "input", at: 5 }]).swallowed).toEqual([false]);
  });

  test("media under the screensaver does not close it, a call does", () => {
    const shown = run(startIdle(0), [tick(IDLE)]).state;
    expect(run(shown, [tick(IDLE + 5000, { blocked: true, hidden: true })]).state.phase).toBe("showing");
    expect(run(shown, [tick(IDLE + 5000, { call: true })]).state.phase).toBe("watching");
  });

  test("preview shows it at once, with the setting off too, and dismiss closes it", () => {
    const previewed = run(startIdle(0), [{ type: "preview", at: 10 }], null);
    expect(previewed.state.phase).toBe("showing");
    expect(run(previewed.state, [{ type: "dismiss", at: 20 }]).state.phase).toBe("watching");
  });
});
