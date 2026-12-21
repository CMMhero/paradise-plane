import { describe, expect, test } from "vite-plus/test";
import {
  blurSteps,
  coast,
  coastSpeed,
  coastStopsAt,
  cradle,
  easeInOutCubic,
  easeOutBack,
  glide,
  lavaBlob,
  motionClock,
  noise1,
  pendulum,
  pingPong,
  smoothDamp,
  snowFlake,
  spinState,
  spring,
  stepSpin,
  stepSpring,
  sweep,
  type Blob,
  type Flake,
  type Glide,
} from "./procedural";

const run = (steps: number, dt: number, fn: () => void) => {
  for (let i = 0; i < steps; i++) fn();
  return dt * steps;
};

describe("springs and smoothing", () => {
  test("a damped spring settles on its target at any frame rate", () => {
    for (const fps of [30, 60, 144]) {
      const s = spring(0);
      run(fps * 3, 1 / fps, () => stepSpring(s, 10, 120, 14, 1 / fps));
      expect(s.x).toBeCloseTo(10, 2);
      expect(Math.abs(s.v)).toBeLessThan(0.01);
    }
  });

  test("an underdamped spring overshoots, a critically damped one does not", () => {
    const loose = spring(0);
    const firm = spring(0);
    let peakLoose = 0;
    let peakFirm = 0;
    for (let i = 0; i < 240; i++) {
      stepSpring(loose, 1, 200, 6, 1 / 60);
      stepSpring(firm, 1, 100, 20, 1 / 60);
      peakLoose = Math.max(peakLoose, loose.x);
      peakFirm = Math.max(peakFirm, firm.x);
    }
    expect(peakLoose).toBeGreaterThan(1.2);
    expect(peakFirm).toBeLessThanOrEqual(1.0001);
  });

  test("a huge frame gap is capped, so nothing flies off", () => {
    const s = spring(0);
    stepSpring(s, 1, 400, 40, 5);
    expect(Math.abs(s.x)).toBeLessThan(2);
  });

  test("smoothDamp reaches the target without overshoot and the same way at 30 and 120 fps", () => {
    const a = spring(0);
    const b = spring(0);
    let peak = 0;
    for (let i = 0; i < 30; i++) smoothDamp(a, 5, 0.3, 1 / 30);
    for (let i = 0; i < 120; i++) {
      smoothDamp(b, 5, 0.3, 1 / 120);
      peak = Math.max(peak, b.x);
    }
    expect(a.x).toBeCloseTo(5, 1);
    expect(b.x).toBeCloseTo(a.x, 1);
    expect(peak).toBeLessThanOrEqual(5.0001);
  });
});

describe("spinning things", () => {
  test("a fan spins up toward its top speed and coasts to a stop when switched off", () => {
    const fan = spinState();
    stepSpin(fan, true, 40, 0.8, 0.6, 2, 0.1);
    const early = fan.speed;
    run(60, 0.1, () => stepSpin(fan, true, 40, 0.8, 0.6, 2, 0.1));
    expect(early).toBeLessThan(10);
    expect(fan.speed).toBeCloseTo(40, 1);
    const speeds: number[] = [];
    run(200, 0.1, () => speeds.push(stepSpin(fan, false, 40, 0.8, 0.6, 2, 0.1).speed));
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]!).toBeLessThanOrEqual(speeds[i - 1]!);
    expect(fan.speed).toBe(0);
  });

  test("friction decays a flicked spinner to rest at the time it predicts", () => {
    const stop = coastStopsAt(30, 0.25, 1.5);
    expect(stop).toBeGreaterThan(5);
    expect(coastSpeed(30, stop + 0.01, 0.25, 1.5)).toBe(0);
    expect(coastSpeed(30, stop / 2, 0.25, 1.5)).toBeGreaterThan(0);
    const out = spinState();
    const late = coast(out, stop + 10, 30, 0.25, 1.5).angle;
    expect(coast(spinState(), stop, 30, 0.25, 1.5).angle).toBeCloseTo(late, 6);
    // The angle only ever moves forward.
    let last = -1;
    for (let t = 0; t < stop; t += 0.1) {
      const angle = coast(out, t, 30, 0.25, 1.5).angle;
      expect(angle).toBeGreaterThanOrEqual(last);
      last = angle;
    }
  });

  test("motion blur needs more copies the faster it turns", () => {
    expect(blurSteps(0.5, 1 / 60, 3)).toBe(1);
    expect(blurSteps(60, 1 / 60, 3)).toBeGreaterThan(2);
  });
});

describe("pendulums", () => {
  test("a damped pendulum never swings wider than it started", () => {
    for (let t = 0; t < 20; t += 0.05) expect(Math.abs(pendulum(t, 0.5, 1.2, 4))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(pendulum(20, 0.5, 1.2, 4))).toBeLessThan(0.01);
  });

  test("the cradle's energy stays within its decaying bound, and the end balls take turns", () => {
    const balls = new Float32Array(5);
    const a0 = 0.6;
    const decay = 9;
    let leftOut = 0;
    let rightOut = 0;
    for (let t = 0; t < 30; t += 0.013) {
      cradle(balls, t, a0, 0.9, decay);
      const bound = a0 * Math.exp(-t / decay) + 1e-6;
      for (const a of balls) expect(Math.abs(a)).toBeLessThanOrEqual(bound);
      if (t > 0.3 && t < 3) {
        if (balls[0]! < -0.2) leftOut++;
        if (balls[4]! > 0.2) rightOut++;
        // Never both ends out at once early on.
        expect(balls[0]! < -0.2 && balls[4]! > 0.2).toBe(false);
      }
    }
    expect(leftOut).toBeGreaterThan(10);
    expect(rightOut).toBeGreaterThan(10);
    cradle(balls, -1, a0, 0.9, decay);
    expect([...balls]).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("blobs, flakes and gliders", () => {
  test("lava blobs stay inside the glass and move over time", () => {
    const blob: Blob = { x: 0, y: 0, r: 0 };
    let minY = 1;
    let maxY = 0;
    for (let t = 0; t < 60; t += 0.25) {
      lavaBlob(blob, 1, t);
      expect(blob.x).toBeGreaterThan(0.2);
      expect(blob.x).toBeLessThan(0.8);
      expect(blob.y).toBeGreaterThanOrEqual(0.1);
      expect(blob.y).toBeLessThanOrEqual(0.9);
      minY = Math.min(minY, blob.y);
      maxY = Math.max(maxY, blob.y);
    }
    expect(maxY - minY).toBeGreaterThan(0.5);
  });

  test("snow flakes swirl after a shake and settle on the floor", () => {
    const flake: Flake = { x: 0, y: 0, settled: 0 };
    for (let i = 0; i < 12; i++) {
      snowFlake(flake, i, 0.2);
      expect(flake.settled).toBe(0);
      snowFlake(flake, i, 30);
      expect(flake.settled).toBe(1);
      expect(flake.y).toBeGreaterThan(0.8);
    }
  });

  test("a paper plane slows as it goes and touches down at the end", () => {
    const g: Glide = { along: 0, height: 0, pitch: 0, roll: 0 };
    let last = -1;
    let lastStep = Infinity;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      const along = glide(g, k, 3).along;
      expect(along).toBeGreaterThanOrEqual(last);
      if (last >= 0) {
        expect(along - last).toBeLessThanOrEqual(lastStep + 1e-9);
        lastStep = along - last;
      }
      last = along;
    }
    expect(glide(g, 1).along).toBeCloseTo(1, 6);
    expect(glide(g, 1).height).toBeCloseTo(0, 6);
    expect(glide(g, 0.3).height).toBeGreaterThan(0.4);
  });
});

describe("determinism and settings", () => {
  test("the same input gives the same output", () => {
    expect(noise1(3.7, 2)).toBe(noise1(3.7, 2));
    const a: Blob = { x: 0, y: 0, r: 0 };
    const b: Blob = { x: 0, y: 0, r: 0 };
    expect(lavaBlob(a, 2, 12.5)).toEqual(lavaBlob(b, 2, 12.5));
    const c1 = new Float32Array(4);
    const c2 = new Float32Array(4);
    cradle(c1, 2.2, 0.5, 1, 6);
    cradle(c2, 2.2, 0.5, 1, 6);
    expect([...c1]).toEqual([...c2]);
    for (let x = -5; x < 5; x += 0.37) expect(Math.abs(noise1(x))).toBeLessThanOrEqual(1);
  });

  test("easing lands on its ends and the sweep stays in range", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeOutBack(1)).toBeCloseTo(1, 9);
    expect(pingPong(0)).toBeCloseTo(0, 9);
    expect(pingPong(0.5)).toBeCloseTo(1, 9);
    for (let t = 0; t < 20; t += 0.3) expect(Math.abs(sweep(t, 5, 0.6))).toBeLessThanOrEqual(0.6 + 1e-9);
  });

  test("reduced motion freezes the decorative clock", () => {
    expect(motionClock(123_456, true)).toBe(0);
    expect(motionClock(123_456, false)).toBeCloseTo(123.456, 6);
  });
});
