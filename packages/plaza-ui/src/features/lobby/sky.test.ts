import { afterEach, describe, expect, test } from "vite-plus/test";
import { officeHour, skyAt, skyBucket } from "./sky";

/** The instant it is `hour` o'clock in the office (UTC+7) on 21 Dec 2026. */
const office = (hour: number) => Date.UTC(2026, 11, 21, 0, 0) + (hour - 7) * 3_600_000;

describe("officeHour", () => {
  test("reads the office clock, not the device's", () => {
    expect(officeHour(Date.UTC(2026, 11, 21, 5, 0))).toBe(12);
    expect(officeHour(Date.UTC(2026, 11, 21, 17, 30))).toBe(0.5);
    expect(officeHour(new Date("2026-12-21T12:00:00+07:00"))).toBe(12);
  });
});

describe("skyAt", () => {
  test("noon: sun high and white, short shadows, no lamps, no tint", () => {
    const sky = skyAt(office(12));
    expect(sky.phase).toBe("noon");
    expect(sky.sunAngle).toBeGreaterThan(1.2);
    expect(sky.sunStrength).toBe(1);
    expect(sky.shadowLength).toBeLessThan(0.5);
    expect(Math.abs(sky.sunDir.x)).toBeLessThan(0.1);
    expect(sky.lampsOn).toBe(false);
    expect(sky.isNight).toBe(false);
    expect(sky.ambientAlpha).toBe(0);
  });
  test("dawn: low warm sun from the east, long shadows falling west to east", () => {
    const sky = skyAt(office(6.1));
    expect(sky.phase).toBe("dawn");
    expect(sky.sunAngle).toBeGreaterThan(0);
    expect(sky.sunAngle).toBeLessThan(0.2);
    expect(sky.sunDir.x).toBeGreaterThan(0.9);
    expect(sky.shadowLength).toBeGreaterThan(2);
    expect(sky.lampsOn).toBe(true);
    const [r, , b] = [1, 3, 5].map((i) => Number.parseInt(sky.sunColor.slice(i, i + 2), 16));
    expect(r!).toBeGreaterThan(b! + 60);
  });
  test("golden hour and dusk: sun to the west, lamps on at dusk", () => {
    const golden = skyAt(office(17));
    expect(golden.phase).toBe("golden");
    expect(golden.sunDir.x).toBeLessThan(-0.7);
    expect(golden.sunStrength).toBeGreaterThan(0.5);
    const dusk = skyAt(office(17.8));
    expect(dusk.phase).toBe("dusk");
    expect(dusk.lampsOn).toBe(true);
    expect(dusk.sunStrength).toBeLessThan(golden.sunStrength);
  });
  test("night: no sun, stars out, lamps on, blue tint", () => {
    for (const hour of [21, 0, 3]) {
      const sky = skyAt(office(hour));
      expect(sky.phase).toBe("night");
      expect(sky.isNight).toBe(true);
      expect(sky.sunStrength).toBe(0);
      expect(sky.night).toBe(1);
      expect(sky.lampsOn).toBe(true);
      expect(sky.ambientAlpha).toBeGreaterThan(0.2);
    }
  });
  test("clouds dim the sun and gray the sky", () => {
    const clear = skyAt(office(12));
    const overcast = skyAt(office(12), { cloud: 1 });
    expect(overcast.sunStrength).toBeCloseTo(0.2);
    expect(overcast.skyTop).not.toBe(clear.skyTop);
    expect(overcast.cloud).toBe(1);
  });
  test("is continuous through the day (no jumps between keyframes)", () => {
    let last = skyAt(office(0));
    for (let m = 5; m < 24 * 60; m += 5) {
      const sky = skyAt(office(m / 60));
      expect(Math.abs(sky.sunStrength - last.sunStrength)).toBeLessThan(0.15);
      expect(Math.abs(sky.ambientAlpha - last.ambientAlpha)).toBeLessThan(0.05);
      last = sky;
    }
  });
});

describe("time zone independence", () => {
  const original = process.env.TZ;
  afterEach(() => {
    process.env.TZ = original;
  });
  test("the same instant gives the same sky on any device time zone", () => {
    const at = office(16.25);
    const results = ["UTC", "America/Los_Angeles", "Asia/Tokyo", "Asia/Jakarta", "Pacific/Kiritimati"].map((tz) => {
      process.env.TZ = tz;
      return JSON.stringify(skyAt(new Date(at)));
    });
    expect(new Set(results).size).toBe(1);
  });
});

describe("skyBucket", () => {
  test("changes every ten office minutes and with the weather, not in between", () => {
    const at = office(9);
    expect(skyBucket(at + 9 * 60_000)).toBe(skyBucket(at));
    expect(skyBucket(at + 10 * 60_000)).not.toBe(skyBucket(at));
    expect(skyBucket(at, { cloud: 0.9 })).not.toBe(skyBucket(at));
  });
});
