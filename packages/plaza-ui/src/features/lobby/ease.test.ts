import { describe, expect, it } from "vite-plus/test";
import {
  angleDiff,
  clampDt,
  dampAngle,
  dampTo,
  follower,
  followTo,
  gaitPhase,
  MAX_DT_MS,
  moveHeading,
  speedOf,
} from "./ease";

describe("clampDt", () => {
  it("keeps a frame finite, non-negative and short", () => {
    expect(clampDt(16)).toBe(16);
    expect(clampDt(-5)).toBe(0);
    expect(clampDt(Number.NaN)).toBe(0);
    expect(clampDt(Infinity)).toBe(0);
    expect(clampDt(60_000)).toBe(MAX_DT_MS);
  });
});

describe("dampTo", () => {
  it("covers the same ground at 30 and 144 frames a second", () => {
    let a = 0;
    let b = 0;
    for (let i = 0; i < 30; i++) a = dampTo(a, 1, 6, 1000 / 30);
    for (let i = 0; i < 144; i++) b = dampTo(b, 1, 6, 1000 / 144);
    expect(a).toBeCloseTo(b, 3);
  });
  it("does not blow up after a long stall", () => {
    const v = dampTo(0, 1, 6, 600_000);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThanOrEqual(1);
  });
});

describe("angles", () => {
  it("turns the short way across the wrap", () => {
    expect(angleDiff(3.0, -3.0)).toBeCloseTo(2 * Math.PI - 6, 5);
    expect(angleDiff(-3.0, 3.0)).toBeCloseTo(6 - 2 * Math.PI, 5);
    expect(angleDiff(0, 0)).toBe(0);
  });
  it("never takes the long way round", () => {
    let a = 3.0;
    const before = a;
    a = dampAngle(a, -3.0, 10, 16);
    expect(a).toBeGreaterThan(before);
    for (let i = 0; i < 200; i++) a = dampAngle(a, -3.0, 10, 16);
    expect(Math.abs(angleDiff(a, -3.0))).toBeLessThan(1e-3);
  });
});

describe("followTo", () => {
  it("arrives without overshooting", () => {
    const f = follower(0, 0);
    let max = 0;
    for (let i = 0; i < 240; i++) {
      followTo(f, 100, 0, 0.3, 1000 / 60);
      max = Math.max(max, f.x);
    }
    expect(max).toBeLessThanOrEqual(100.0001);
    expect(f.x).toBeCloseTo(100, 1);
    expect(speedOf(f)).toBeLessThan(0.1);
  });
  it("lands in the same place at any frame rate", () => {
    const a = follower(0, 0);
    const b = follower(0, 0);
    for (let i = 0; i < 30; i++) followTo(a, 50, 20, 0.5, 1000 / 30);
    for (let i = 0; i < 120; i++) followTo(b, 50, 20, 0.5, 1000 / 120);
    expect(a.x).toBeCloseTo(b.x, 0);
    expect(a.y).toBeCloseTo(b.y, 0);
  });
  it("carries its velocity when the target moves: no kink", () => {
    const f = follower(0, 0);
    for (let i = 0; i < 20; i++) followTo(f, 100, 0, 0.3, 16);
    const v = f.vx;
    followTo(f, -100, 0, 0.3, 16);
    expect(f.vx).toBeGreaterThan(0);
    expect(f.vx).toBeLessThan(v);
  });
  it("caps its pace", () => {
    const f = follower(0, 0);
    for (let i = 0; i < 30; i++) followTo(f, 10_000, 0, 0.2, 16, 80);
    expect(speedOf(f)).toBeLessThanOrEqual(81);
  });
  it("survives a stalled frame and bad input", () => {
    const f = follower(0, 0);
    followTo(f, 10, 10, 0.3, 120_000);
    followTo(f, 10, 10, 0.3, Number.NaN);
    expect(Number.isFinite(f.x) && Number.isFinite(f.y)).toBe(true);
    expect(f.x).toBeLessThanOrEqual(10);
  });
});

describe("gaitPhase and moveHeading", () => {
  it("turns once per stride length walked, whatever the pace", () => {
    let p = 0;
    for (let i = 0; i < 10; i++) p = gaitPhase(p, 3, 30);
    expect(p).toBeCloseTo(2 * Math.PI, 5);
    expect(gaitPhase(1, 0, 30)).toBe(1);
    expect(gaitPhase(1, -4, 30)).toBe(1);
  });
  it("holds the heading for a tiny move", () => {
    expect(moveHeading(0.01, 0.01, 1.2)).toBe(1.2);
    expect(moveHeading(0, 5, 1.2)).toBeCloseTo(Math.PI / 2, 5);
  });
});
