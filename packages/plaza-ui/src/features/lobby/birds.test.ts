import { expect, test } from "vite-plus/test";
import { birdGoal, createBirdPose, SLOT_MS } from "./birds";
import { createSquirrel, SQUIRRELS, squirrelInto } from "./squirrels";
import { angleDiff } from "./ease";

const T0 = Math.ceil(Date.UTC(2026, 11, 16, 3) / SLOT_MS) * SLOT_MS;

test("birds fly off as a flock, land by the end of the slot, and never jump", () => {
  const p = createBirdPose();
  let flights = 0;
  for (let i = 0; i < 6; i++) {
    let last: { x: number; y: number; face: number; pitch: number; fly: number } | null = null;
    for (let t = 0; t < SLOT_MS * 6; t += 16) {
      birdGoal(i, T0 + t, false, p);
      if (last) {
        const at = `${i} at ${t}`;
        expect(Math.hypot(p.x - last.x, p.y - last.y), at).toBeLessThan(13);
        expect(Math.abs(p.face - last.face), `${at} face`).toBeLessThan(0.35);
        expect(Math.abs(p.pitch - last.pitch), `${at} pitch`).toBeLessThan(0.3);
        if (p.fly > 0 && last.fly === 0) flights++;
      }
      last = { ...p };
    }
    birdGoal(i, T0 + SLOT_MS - 1, false, p);
    expect(p.fly).toBe(0);
  }
  expect(flights).toBeGreaterThan(12);
});

test("a squirrel dashes from tree to tree with stops between, and turns rather than flips", () => {
  const s = createSquirrel();
  SQUIRRELS.forEach((def, i) => {
    let last: { x: number; y: number; heading: number } | null = null;
    let frozen = 0;
    for (let t = 0; t < def.seg * 6; t += 16) {
      squirrelInto(i, T0 + t, s);
      if (last) {
        expect(Math.hypot(s.x - last.x, s.y - last.y), `${i} at ${t}`).toBeLessThan(6);
        expect(Math.abs(angleDiff(last.heading, s.heading)), `${i} at ${t}`).toBeLessThan(0.25);
      }
      if (s.run === 0 && s.sit === 0) frozen++;
      last = { x: s.x, y: s.y, heading: s.heading };
    }
    expect(frozen).toBeGreaterThan(20);
  });
});
