import { describe, expect, test } from "vite-plus/test";
import { DEFAULT_VOLUMES, noiseSamples, parseVolumes, storageKey } from "./ambient";

describe("saved volumes", () => {
  test("round-trip", () => {
    expect(parseVolumes(JSON.stringify({ rain: 10, fan: 0, brown: 100 }))).toEqual({ rain: 10, fan: 0, brown: 100 });
  });

  test("fall back to the defaults when nothing or junk is stored", () => {
    expect(parseVolumes(null)).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes("not json")).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes("[1,2]")).toEqual(DEFAULT_VOLUMES);
    expect(parseVolumes('"loud"')).toEqual(DEFAULT_VOLUMES);
  });

  test("clamp to 0 to 100 and keep the default for a field that is not a number", () => {
    expect(parseVolumes(JSON.stringify({ rain: 400, fan: -5, brown: "x" }))).toEqual({
      rain: 100,
      fan: 0,
      brown: DEFAULT_VOLUMES.brown,
    });
  });

  test("are kept per person", () => {
    expect(storageKey("ana")).not.toBe(storageKey("budi"));
  });
});

describe("noise", () => {
  const steady = () => {
    let i = 0;
    return () => (i++ * 0.6180339887) % 1;
  };

  test.each(["white", "pink", "brown"] as const)("%s stays inside a safe range and is not silent", (kind) => {
    const samples = noiseSamples(kind, 20_000, steady());
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(peak).toBeGreaterThan(0.01);
    expect(peak).toBeLessThan(1.5);
  });

  test("brown moves more slowly than white", () => {
    const roughness = (samples: Float32Array) => {
      let total = 0;
      for (let i = 1; i < samples.length; i++) total += Math.abs(samples[i]! - samples[i - 1]!);
      return total / samples.length;
    };
    expect(roughness(noiseSamples("brown", 20_000, steady()))).toBeLessThan(
      roughness(noiseSamples("white", 20_000, steady())),
    );
  });
});
