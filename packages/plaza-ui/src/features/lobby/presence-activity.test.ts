import { AWAY_AFTER_MS, PRESENCE_PULSE_MS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { createActivityTracker, type PresenceReport } from "./presence-activity";

/** A page with a hand-cranked clock and timers. */
function page() {
  const clock = { now: 1_000_000 };
  const timers = new Map<number, { at: number; fn: () => void }>();
  let nextId = 1;
  let hidden = false;
  let handlers: { input: () => void; visibility: () => void } | null = null;
  let listens = 0;
  const tracker = createActivityTracker({
    now: () => clock.now,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: clock.now + ms, fn });
      return id;
    },
    clearTimer: (handle) => void timers.delete(handle as number),
    hidden: () => hidden,
    listen: (input, visibility) => {
      listens += 1;
      handlers = { input, visibility };
      return () => {
        handlers = null;
      };
    },
  });
  const advance = (ms: number) => {
    const until = clock.now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      clock.now = due[1].at;
      due[1].fn();
    }
    clock.now = until;
  };
  return {
    tracker,
    advance,
    input: () => handlers?.input(),
    setHidden: (next: boolean) => {
      hidden = next;
      handlers?.visibility();
    },
    timers,
    listening: () => handlers !== null,
    listens: () => listens,
  };
}

describe("presence activity", () => {
  test("turns away after the quiet stretch and back on the next input", () => {
    const p = page();
    const reports: PresenceReport[] = [];
    p.tracker.subscribe((report) => reports.push(report));
    expect(p.tracker.away()).toBe(false);
    p.advance(AWAY_AFTER_MS - 1);
    expect(reports).toEqual([]);
    p.advance(1);
    expect(reports).toEqual([{ away: true }]);
    p.input();
    expect(reports).toEqual([{ away: true }, { away: false }]);
    expect(p.tracker.away()).toBe(false);
  });

  test("input pushes the quiet stretch back with one timer, not one per event", () => {
    const p = page();
    const reports: PresenceReport[] = [];
    p.tracker.subscribe((report) => reports.push(report));
    for (let i = 0; i < 4; i++) {
      p.advance(AWAY_AFTER_MS / 2);
      for (let j = 0; j < 50; j++) p.input();
      expect(p.timers.size).toBe(1);
    }
    expect(reports.some((report) => report.away)).toBe(false);
  });

  test("a hidden tab is away at once, and showing it again is back", () => {
    const p = page();
    const reports: PresenceReport[] = [];
    p.tracker.subscribe((report) => reports.push(report));
    p.setHidden(true);
    expect(reports).toEqual([{ away: true }]);
    expect(p.timers.size).toBe(0);
    // Input a hidden tab somehow gets (a stray scroll) does not bring it back.
    p.input();
    expect(reports).toEqual([{ away: true }]);
    p.setHidden(false);
    expect(reports).toEqual([{ away: true }, { away: false }]);
  });

  test("pulses at most once a minute while active, and never while quiet", () => {
    const p = page();
    const reports: PresenceReport[] = [];
    p.tracker.subscribe((report) => reports.push(report));
    p.input();
    expect(reports).toEqual([{ away: false }]);
    p.advance(PRESENCE_PULSE_MS / 2);
    p.input();
    expect(reports).toHaveLength(1);
    p.advance(PRESENCE_PULSE_MS / 2);
    p.input();
    expect(reports).toEqual([{ away: false }, { away: false }]);
  });

  test("listens to the page only while someone listens to it", () => {
    const p = page();
    const stopA = p.tracker.subscribe(() => {});
    const stopB = p.tracker.subscribe(() => {});
    expect(p.listens()).toBe(1);
    stopA();
    stopA();
    expect(p.listening()).toBe(true);
    stopB();
    expect(p.listening()).toBe(false);
    expect(p.timers.size).toBe(0);
  });

  test("a tab that is hidden when the lobby connects starts away", () => {
    const p = page();
    p.setHidden(true);
    p.tracker.subscribe(() => {});
    expect(p.tracker.away()).toBe(true);
  });
});
