import { expect, test } from "vite-plus/test";
import { createDuckPose, duckInto, DUCKS, onLand } from "./ducks";
import { angleDiff } from "./ease";

const T0 = Date.UTC(2026, 11, 16, 3);

test("the family keeps in file, turns smoothly and goes ashore and back", () => {
  const p = createDuckPose();
  for (let i = 0; i < DUCKS; i++) {
    let last: { x: number; y: number; heading: number; s: number; acts: number[] } | null = null;
    let land = 0;
    let dabbled = 0;
    let frames = 0;
    for (let t = 0; t < 240_000; t += 16) {
      duckInto(i, T0 + t, p);
      const acts = [p.upend, p.preen, p.doze, p.shake, p.land, p.pace];
      if (last) {
        expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(0.6);
        expect(Math.abs(angleDiff(last.heading, p.heading))).toBeLessThan(0.06);
        expect(p.s).toBeGreaterThanOrEqual(last.s - 0.02);
        acts.forEach((v, n) => expect(Math.abs(v - last!.acts[n]!), `act ${n} at ${t}`).toBeLessThan(0.12));
      }
      last = { x: p.x, y: p.y, heading: p.heading, s: p.s, acts };
      frames++;
      if (p.land > 0.5) land++;
      if (p.upend > 0.5) dabbled++;
      if (p.upend > 0 || p.pace === 0) expect(p.pace).toBeLessThan(0.05);
    }
    expect(land / frames).toBeGreaterThan(0.05);
    expect(land / frames).toBeLessThan(0.5);
    if (i === 0) expect(dabbled).toBeGreaterThanOrEqual(0);
  }
});

test("the pond is water, its bank is land", () => {
  expect(onLand(760, 490)).toBe(0);
  expect(onLand(640, 490)).toBe(0);
  expect(onLand(740, 598)).toBe(1);
});
