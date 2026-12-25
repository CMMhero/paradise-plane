import { CLEAR_WEATHER, roomById, type OfficeWeather } from "@plaza/contracts";
import { afterEach, expect, test } from "vite-plus/test";
import { setWeather } from "./weather";
import {
  ambientPlan,
  drawAmbientAbove,
  drawAmbientBelow,
  MAX_RAIN,
  rainCount,
  resetAmbient,
  sparkAt,
  WASH_SCALE,
  washAt,
} from "./world-ambient";
import { skyAt } from "./sky";

const storm: OfficeWeather = { ...CLEAR_WEATHER, kind: "storm", intensity: 1, windKph: 40 };

function fakeContext() {
  const calls = { fills: 0, strokes: 0, images: 0 };
  const ctx = new Proxy({ calls } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === "fillRect" || key === "fill") return () => void calls.fills++;
      if (key === "stroke") return () => void calls.strokes++;
      if (key === "drawImage") return () => void calls.images++;
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D & { calls: typeof calls };
}

const scene = (id: Parameters<typeof roomById>[0], reducedMotion = false, people: { x: number; y: number }[] = []) => {
  const room = roomById(id);
  return {
    room,
    now: 1_766_200_000_000,
    reducedMotion,
    camera: { x: 0, y: 0, scale: 1 },
    view: { width: room.size.width, height: room.size.height },
    people: people.map((pos) => ({ pos, walking: true })),
  };
};

afterEach(() => {
  setWeather(CLEAR_WEATHER);
  resetAmbient();
});

test("particle counts are capped", () => {
  expect(rainCount(1)).toBe(MAX_RAIN);
  expect(rainCount(5)).toBe(MAX_RAIN);
  expect(rainCount(0)).toBe(0);
});

test("sparks are deterministic, rise and fade", () => {
  const a = { x: 0, y: 0, life: 0 };
  const b = { x: 0, y: 0, life: 0 };
  for (let i = 0; i < 8; i++) {
    sparkAt(i, 123_456, a);
    sparkAt(i, 123_456, b);
    expect(a).toEqual(b);
    expect(a.y).toBeLessThanOrEqual(0);
    expect(a.life).toBeGreaterThanOrEqual(0);
    expect(a.life).toBeLessThanOrEqual(1);
  }
});

test("reduced motion turns the decorative motion off but keeps the weather showing", () => {
  const moving = { ...ambientPlan("garden", storm, false) };
  const still = { ...ambientPlan("garden", storm, true) };
  expect(moving.lightning && moving.sparks && moving.steam && moving.ripples && moving.rainMoves).toBe(true);
  expect(still.lightning || still.sparks || still.steam || still.ripples || still.rainMoves).toBe(false);
  expect(still.rain).toBe(moving.rain);
  expect(still.outdoor).toBe(true);
  expect(ambientPlan("lounge", CLEAR_WEATHER, false).outdoor).toBe(false);
});

test("draws every room in clear weather and a storm without throwing, within budget", () => {
  for (const id of ["hallway", "lounge", "cafe", "garden", "office", "rest"] as const)
    for (const weather of [CLEAR_WEATHER, storm])
      for (const still of [false, true]) {
        setWeather(weather);
        const ctx = fakeContext();
        drawAmbientBelow(ctx, scene(id, still, [{ x: 470, y: 120 }]));
        drawAmbientAbove(ctx, roomById(id), scene(id).now, still);
        expect(ctx.calls.fills + ctx.calls.strokes, `${id} ${weather.kind} ${still}`).toBeLessThan(400);
      }
});

test("a storm draws rain in the garden; off camera nothing is drawn", () => {
  setWeather(storm);
  const ctx = fakeContext();
  drawAmbientBelow(ctx, scene("garden"));
  drawAmbientAbove(ctx, roomById("garden"), scene("garden").now, false);
  expect(ctx.calls.strokes).toBeGreaterThan(0);
  const off = fakeContext();
  const s = { ...scene("lounge"), camera: { x: 50_000, y: 50_000, scale: 1 } };
  drawAmbientBelow(off, s);
  expect(off.calls.fills + off.calls.strokes).toBe(0);
});

test("the day wash follows office time (Jakarta), subtle, grayer under cloud", () => {
  const noon = Date.UTC(2026, 11, 20, 5, 0); // 12:00 in the office
  const night = Date.UTC(2026, 11, 20, 16, 0); // 23:00 in the office
  expect(washAt(noon, 0).alpha).toBe(0);
  const dark = { ...washAt(night, 0) };
  expect(dark.alpha).toBeCloseTo(skyAt(night).ambientAlpha * WASH_SCALE);
  expect(dark.alpha).toBeLessThan(0.2);
  expect(washAt(noon, 1).alpha).toBeGreaterThan(0);
  expect(washAt(night, 0).colour).toBe(skyAt(night).ambient);
});
