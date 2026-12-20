import { CLEAR_WEATHER, weatherOverride, type OfficeWeather } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { cloudCover, critterShelter, FLASH_SLOT_MS, lightningLevel, rainAmount, windLean } from "./weather";

const w = (kind: OfficeWeather["kind"], intensity = 1, windKph = 20): OfficeWeather => ({
  ...CLEAR_WEATHER,
  kind,
  intensity,
  windKph,
});

test("rain, cloud and wind grow with the weather", () => {
  expect(rainAmount(w("clear"))).toBe(0);
  expect(rainAmount(w("drizzle"))).toBeLessThan(rainAmount(w("rain")));
  expect(rainAmount(w("rain"))).toBeLessThan(rainAmount(w("storm")));
  expect(cloudCover(w("clear"))).toBe(0);
  expect(cloudCover(w("storm"))).toBeGreaterThan(0.9);
  expect(cloudCover({ ...w("clouds"), cloudCover: 0.42 })).toBe(0.42);
  expect(windLean(w("storm", 1, 300))).toBe(1);
  expect(critterShelter(w("drizzle", 0.2))).toBe(false);
  expect(critterShelter(w("rain"))).toBe(true);
});

test("lightning: storms only, never with reduced motion, at most one soft flash per slot", () => {
  const storm = w("storm");
  expect(lightningLevel(5_000, w("rain"), false)).toBe(0);
  let flashes = 0;
  for (let slot = 0; slot < 200; slot++) {
    let lit = false;
    let prev = 0;
    let peaks = 0;
    let rising = false;
    for (let t = slot * FLASH_SLOT_MS; t < (slot + 1) * FLASH_SLOT_MS; t += 20) {
      const v = lightningLevel(t, storm, false);
      expect(lightningLevel(t, storm, true)).toBe(0);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0) lit = true;
      if (v < prev && rising) peaks++;
      rising = v > prev;
      prev = v;
    }
    // One rise and one fall: no strobing inside a slot.
    expect(peaks).toBeLessThanOrEqual(1);
    if (lit) flashes++;
  }
  expect(flashes).toBeGreaterThan(80);
  expect(flashes).toBeLessThanOrEqual(200);
});

test("the dev override reads ?weather=storm and clamps its numbers", () => {
  expect(weatherOverride("?weather=storm")?.kind).toBe("storm");
  expect(weatherOverride("?weather=snow")).toBeNull();
  expect(weatherOverride("")).toBeNull();
  const o = weatherOverride("?weather=rain&intensity=4&wind=-3")!;
  expect(o.intensity).toBe(1);
  expect(o.windKph).toBe(0);
});
