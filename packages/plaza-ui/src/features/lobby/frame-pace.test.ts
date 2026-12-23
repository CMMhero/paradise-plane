import { describe, expect, it } from "vite-plus/test";
import { CALM_MS, everyNth, FAST_MS, FramePacer, FULL_DPR, LOW_DPR, type Want } from "./frame-pace";

/** Runs `ms` of refreshes every `refresh` ms, each `gap` apart when the page is slow; returns the draw times. */
function run(pacer: FramePacer, from: number, ms: number, refresh: number, want: Want, cost = 2): number[] {
  const drawn: number[] = [];
  for (let ts = from + refresh; ts <= from + ms; ts += refresh)
    if (pacer.due(ts, want)) {
      drawn.push(ts);
      pacer.drew(cost);
    }
  return drawn;
}
const gaps = (at: number[]) => at.slice(1).map((ts, i) => ts - at[i]!);
const phone = () => new FramePacer(() => true);

describe("frame pace", () => {
  it.each([
    [60, 60, 30],
    [90, 45, 30],
    [120, 60, 30],
    [144, 72, 29],
    [30, 30, 30],
  ])("draws evenly on a %i Hz phone: %i while moving, %i at rest", (hz, moving, calm) => {
    const refresh = 1000 / hz;
    for (const [want, fps] of [
      ["fast", moving],
      ["calm", calm],
    ] as const) {
      const pacer = phone();
      run(pacer, 1_000, 1_500, refresh, want);
      const after = gaps(run(pacer, 3_000, 1_000, refresh, want).slice(1));
      expect(Math.max(...after) - Math.min(...after)).toBeLessThan(0.01);
      expect(1000 / after[0]!).toBeCloseTo(fps, 0);
    }
  });

  it("keeps a 75 Hz desktop at 75, and always at full pace", () => {
    const pacer = new FramePacer(() => false);
    run(pacer, 1_000, 1_000, 1000 / 75, "calm");
    expect(gaps(run(pacer, 2_000, 500, 1000 / 75, "calm"))[2]).toBeCloseTo(1000 / 75, 3);
    expect(everyNth(1000 / 75, FAST_MS)).toBe(1);
  });

  it("holds the full pace through a short stop", () => {
    const pacer = phone();
    run(pacer, 1_000, 1_000, FAST_MS, "fast");
    expect(gaps(run(pacer, 2_000, 300, FAST_MS, "calm"))[0]).toBeCloseTo(FAST_MS, 3);
    expect(gaps(run(pacer, 3_000, 300, FAST_MS, "calm"))[0]).toBeCloseTo(CALM_MS, 3);
  });

  /** A phone whose drawn frames take `busy` ms: the next refresh it gets comes only after that. */
  function slow(pacer: FramePacer, from: number, ms: number, busy: number, script: number, want: Want): number {
    let draws = 0;
    for (let ts = from; ts <= from + ms;) {
      const drew = pacer.due(ts, want);
      if (drew) {
        draws += 1;
        pacer.drew(script);
      }
      ts += drew ? Math.ceil(busy / FAST_MS) * FAST_MS : FAST_MS;
    }
    return draws / (ms / 1000);
  }

  it("falls back to a steady 30 when full pace is too much, without giving up pixels, and backs off", () => {
    const pacer = phone();
    slow(pacer, 1_000, 6_000, 25, 20, "fast");
    expect(pacer.dpr(3)).toBe(FULL_DPR);
    // Held: the rhythm is every second refresh now, which 25 ms of work fits in.
    expect(slow(pacer, 7_000, 3_000, 25, 20, "fast")).toBeCloseTo(30, 0);
  });

  it("gives up pixels only when they are what is slow, once, and not in a flicker", () => {
    const script = phone();
    slow(script, 1_000, 10_000, 60, 50, "calm");
    expect(script.dpr(3)).toBe(FULL_DPR);
    const pixels = phone();
    slow(pixels, 1_000, 10_000, 60, 5, "calm");
    expect(pixels.dpr(3)).toBe(LOW_DPR);
    expect(pixels.dpr(1)).toBe(1);
    // Fast again at the lower setting: no change until the wait is over, then one more try.
    let changes = 0;
    let was = pixels.dpr(3);
    for (let at = 11_000; at < 120_000; at += 1_000) {
      slow(pixels, at, 1_000 - FAST_MS, was === LOW_DPR ? 10 : 60, 5, "calm");
      if (pixels.dpr(3) !== was) changes += 1;
      was = pixels.dpr(3);
    }
    expect(changes).toBeLessThanOrEqual(5);
  });

  it("does not judge a phone by a room's first moments or by a stall", () => {
    const pacer = phone();
    slow(pacer, 1_000, 2_000, 60, 5, "calm");
    run(pacer, 3_100, 1_000, FAST_MS, "calm");
    pacer.due(9_000, "calm");
    expect(pacer.dpr(3)).toBe(FULL_DPR);
  });

  it("only ticks over while a sheet covers the room", () => {
    const pacer = phone();
    run(pacer, 1_000, 500, FAST_MS, "covered");
    expect(run(pacer, 2_000, 1_000, FAST_MS, "covered").length).toBeLessThanOrEqual(11);
  });
});
