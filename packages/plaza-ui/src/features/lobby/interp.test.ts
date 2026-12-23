import { WALK_SPEED } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  createTimeline,
  createTrack,
  currentDelay,
  EXTRAPOLATE_MS,
  insertSample,
  MAX_DELAY_MS,
  MIN_DELAY_MS,
  observe,
  poseAt,
  renderTime,
  sampleAt,
  type Sample,
} from "./interp";

const FRAME_MS = 1000 / 60;
const TICK_MS = 1000 / 15;
/** The server's clock runs this far from the browser's; only differences may matter. */
const SKEW = 1_234_567;

function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Someone walking right at full speed from x=100 for `walkMs`, then standing; their x at server time `t`. */
const truthX = (t: number, walkMs: number) => 100 + (WALK_SPEED * Math.min(Math.max(t, 0), walkMs)) / 1000;

type Delivery = { base?: number; jitter?: number; loss?: number; stall?: [number, number] | null; reorder?: boolean };

/**
 * Server ticks (15 a second, only while the person moves plus one standing tick) delivered with
 * `delivery`, drawn at 60 frames a second. Returns each frame's server render time and drawn x.
 */
function watch(seed: number, walkMs: number, delivery: Delivery, runMs = walkMs + 2500) {
  const { base = 150, jitter = 100, loss = 0.03, stall = null, reorder = true } = delivery;
  const random = rng(seed);
  const timeline = createTimeline();
  // The snapshot, which arrives over the same line.
  const first: Sample = { t: SKEW, x: 100, y: 300, f: "right" };
  const track = createTrack(first);
  observe(timeline, first.t, base + random() * jitter);
  const inbox: { at: number; sample: Sample; moving: boolean }[] = [];
  let lastAt = 0;
  // Every tick: positions while walking (and once standing), an empty keepalive otherwise.
  for (let t = TICK_MS; t <= runMs; t += TICK_MS) {
    if (random() < loss) continue;
    let at = t + base + random() * jitter;
    if (stall && at >= stall[0] && t < stall[1]) at = stall[1] + random() * 30;
    if (!reorder) at = Math.max(at, lastAt);
    lastAt = at;
    const moving = t <= walkMs + TICK_MS;
    inbox.push({ at, sample: { t: SKEW + t, x: truthX(t, walkMs), y: 300, f: "right" }, moving });
  }
  const frames: { renderT: number; x: number; y: number; delay: number }[] = [];
  for (let now = 0; now <= runMs; now += FRAME_MS) {
    for (const message of inbox.filter((m) => m.at <= now)) {
      inbox.splice(inbox.indexOf(message), 1);
      observe(timeline, message.sample.t, message.at);
      if (message.moving) insertSample(track, message.sample, timeline.renderT);
    }
    const renderT = renderTime(timeline, now);
    const pose = poseAt(track, renderT, FRAME_MS);
    frames.push({ renderT: renderT - SKEW, x: pose.x, y: pose.y, delay: currentDelay(timeline) });
  }
  return frames;
}

describe("others, drawn in the past", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    test(`150-250 ms delay, 100 ms jitter, reordering and 3% loss (seed ${seed}): even pace, never backwards`, () => {
      const frames = watch(seed, 3000, {});
      const walking = frames.filter((f) => f.renderT > 300 && f.renderT < 2900);
      expect(walking.length).toBeGreaterThan(100);
      for (let i = 1; i < frames.length; i++) {
        if (frames[i]!.renderT < 300) continue;
        const step = frames[i]!.x - frames[i - 1]!.x;
        expect(step, `frame ${i}`).toBeGreaterThanOrEqual(-0.01);
        // At most a fifth faster than walking: the render clock only speeds up a little.
        expect(step, `frame ${i}`).toBeLessThan(((WALK_SPEED * FRAME_MS) / 1000) * 1.25);
      }
      for (const frame of walking) {
        expect(Math.abs(frame.x - truthX(frame.renderT, 3000)), `at ${frame.renderT}`).toBeLessThan(32);
        expect(frame.y).toBe(300);
      }
      expect(frames.at(-1)!.x).toBeCloseTo(truthX(3000, 3000), 3);
    });
  }

  test("the render delay follows the jitter: about 100 ms on a steady line, more on a jittery one", () => {
    const steady = watch(9, 3000, { base: 80, jitter: 0, loss: 0 });
    expect(steady.at(-1)!.delay).toBeGreaterThanOrEqual(MIN_DELAY_MS);
    expect(steady.at(-1)!.delay).toBeLessThan(MIN_DELAY_MS + 1);
    const jittery = watch(9, 3000, { base: 80, jitter: 200, loss: 0 });
    expect(jittery.at(-1)!.delay).toBeGreaterThan(200);
    expect(jittery.at(-1)!.delay).toBeLessThanOrEqual(MAX_DELAY_MS);
  });

  test("a one second stall: carries on for a moment, waits, then catches up without a jump", () => {
    const frames = watch(3, 4000, { stall: [1500, 2500], loss: 0, reorder: false });
    let biggest = 0;
    for (let i = 1; i < frames.length; i++) {
      const step = frames[i]!.x - frames[i - 1]!.x;
      // A late burst may run the walk a little backwards for a few frames while it fades in.
      biggest = Math.max(biggest, Math.abs(step));
    }
    expect(biggest).toBeLessThan(((WALK_SPEED * FRAME_MS) / 1000) * 2.5);
    expect(frames.at(-1)!.x).toBeCloseTo(truthX(4000, 4000), 3);
  });
});

describe("after a sleep or a dead line", () => {
  /** Someone walks on while this browser hears nothing from 1 s to `until`; how long after that it shows them where they are. */
  function recovery(until: number, frames: "running" | "asleep") {
    const timeline = createTimeline();
    const track = createTrack({ t: 0, x: 0, y: 0, f: "right" });
    const at = (t: number) => Math.min(t, until + 1_000) * 0.05;
    let next = 0;
    for (let now = 0; now < until + 20_000; now += FRAME_MS) {
      const stalled = now > 1_000 && now < until;
      for (; !stalled && next + 60 <= now; next += TICK_MS) {
        observe(timeline, next, now);
        insertSample(track, { t: next, x: at(next), y: 0, f: "right" }, timeline.renderT);
      }
      if (stalled && frames === "asleep") continue;
      const renderT = renderTime(timeline, now);
      const { x } = poseAt(track, renderT, FRAME_MS);
      if (now >= until && at(now) - x < 14) return now - until;
    }
    return Infinity;
  }
  test.each([
    [1_800, "running"],
    [3_000, "running"],
    [9_000, "running"],
    [61_000, "running"],
    [61_000, "asleep"],
    [3_600_000, "asleep"],
  ] as const)("silent until %i ms (frames %s): right again within about a second", (until, frames) => {
    expect(recovery(until, frames)).toBeLessThan(1_300);
  });

  test("the device's clock set back does not freeze everyone", () => {
    const timeline = createTimeline();
    for (let t = 0; t < 3_000; t += TICK_MS) {
      observe(timeline, t, t + 50);
      renderTime(timeline, t + 50);
    }
    let shown = 0;
    for (let t = 3_000; t < 4_000; t += TICK_MS) {
      observe(timeline, t, t + 50 - 30_000);
      shown = renderTime(timeline, t + 50 - 30_000);
    }
    expect(shown).toBeGreaterThan(3_500);
  });
});

describe("a track", () => {
  const sample = (t: number, x: number): Sample => ({ t, x, y: 0, f: "right" });

  test("blends between the samples around the render time", () => {
    const track = createTrack(sample(0, 0));
    insertSample(track, sample(100, 20), 0);
    expect(sampleAt(track, 50).x).toBeCloseTo(10);
    expect(sampleAt(track, 50).moving).toBe(true);
  });

  test("extrapolates the last motion for at most EXTRAPOLATE_MS, then holds", () => {
    const track = createTrack(sample(0, 0));
    insertSample(track, sample(100, 20), 0);
    expect(sampleAt(track, 150).x).toBeCloseTo(30);
    expect(sampleAt(track, 100 + EXTRAPOLATE_MS + 1).x).toBe(20);
  });

  test("a late sample from the past slots in by its time; a duplicate changes nothing", () => {
    const track = createTrack(sample(0, 0));
    insertSample(track, sample(200, 40), 0);
    insertSample(track, sample(100, 25), 0);
    expect(track.samples.map((s) => s.t)).toEqual([0, 100, 200]);
    insertSample(track, sample(100, 99), 0);
    expect(track.samples[1]!.x).toBe(25);
  });

  test("further than walking allows is a teleport: the track starts over there", () => {
    const track = createTrack(sample(0, 0));
    insertSample(track, sample(66, 400), 0);
    expect(track.samples).toHaveLength(1);
    expect(poseAt(track, 66, FRAME_MS).x).toBe(400);
  });
});
