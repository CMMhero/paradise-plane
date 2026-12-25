import { afterEach, describe, expect, test } from "vite-plus/test";
import { roomById, VACUUM_CYCLE_MS, vacuumAt, vacuumUse, type ObjectUse, type VacuumState } from "@plaza/contracts";
import "./world-objects";
import { drawVacuum, keepVacuum, picksOf, resetVacuum, stepVacuum, vacuumSpot, type VacuumFrame } from "./vacuum";

const room = roomById("hallway");
const object = room.objects.find((one) => one.kind === "vacuum")!;
const start = 21 * VACUUM_CYCLE_MS;
const blank = (): VacuumState => ({ x: 0, y: 0, angle: 0, move: "docked", homing: false, k: 0, battery: 1 });
const pure = (t: number) => {
  const out = blank();
  vacuumAt(room, t, {}, out);
  return out;
};
const run = (from: number, ms: number, more: (t: number) => Partial<VacuumFrame> = () => ({}), dt = 16) => {
  for (let t = from; t < from + ms; t += dt)
    stepVacuum({
      room,
      objects: new Map(),
      clock: t,
      now: t,
      dtMs: dt,
      people: [],
      self: null,
      still: false,
      ...more(t),
    });
};
afterEach(resetVacuum);

describe("the robot vacuum on screen", () => {
  test("alone it is exactly where the clock says, and its object goes with it", () => {
    run(start + 30_000, 2_000);
    const at = pure(start + 31_984);
    expect(vacuumSpot(room)!.x).toBeCloseTo(at.x, 3);
    expect(object.x + object.w / 2).toBeCloseTo(at.x, 3);
    expect(Math.hypot(object.stand.x - at.x, object.stand.y - at.y)).toBeLessThan(40);
  });

  test("it waits for someone in its way, gives up on them after a while, and catches up", () => {
    const from = start + 24_000;
    const ahead = pure(from + 1_500);
    const person = { pos: { x: ahead.x, y: ahead.y - 14 }, walking: false };
    run(from, 4_000, () => ({ people: [person] }));
    const held = vacuumSpot(room)!;
    expect(Math.hypot(held.x - pure(from + 4_000).x, held.y - pure(from + 4_000).y)).toBeGreaterThan(40);
    // Still there for a good while: it does not stand there for ever.
    run(from + 4_000, 30_000, (t) => ({ people: t < from + 14_000 ? [person] : [] }));
    const later = pure(from + 33_984);
    expect(Math.hypot(vacuumSpot(room)!.x - later.x, vacuumSpot(room)!.y - later.y)).toBeLessThan(6);
  });

  test("it stays put while you walk up to it and choose", () => {
    run(start + 30_000, 500);
    const seen = vacuumSpot(room)!;
    run(start + 30_500, 4_000, () => ({ sought: true }));
    const free = keepVacuum();
    run(start + 34_500, 9_000);
    const at = vacuumSpot(room)!;
    expect(Math.hypot(at.x - seen.x, at.y - seen.y)).toBeLessThan(6);
    free();
    run(start + 43_500, 30_000, () => ({}), 33);
    const now = pure(start + 73_470);
    expect(Math.hypot(vacuumSpot(room)!.x - now.x, vacuumSpot(room)!.y - now.y)).toBeLessThan(4);
  });

  test("never a jump, whoever stands about", () => {
    const people = Array.from({ length: 12 }, (_, i) => ({
      pos: { x: 300 + i * 130, y: 180 + (i % 4) * 130 },
      walking: i % 3 === 0,
    }));
    let last: { x: number; y: number } | null = null;
    for (let t = start + 3_000; t < start + 120_000; t += 33) {
      stepVacuum({ room, objects: new Map(), clock: t, now: t, dtMs: 33, people, self: null, still: false });
      const now = vacuumSpot(room)!;
      if (last) expect(Math.hypot(now.x - last.x, now.y - last.y), `at ${t - start}`).toBeLessThan(6);
      last = now;
    }
  });

  test("drawn with a heading at all times, patted or not", () => {
    run(start + 30_000, 100);
    const turned: number[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (own, key) =>
        own[key as string] ?? ((...args: number[]) => void (key === "rotate" && turned.push(args[0]!))),
      set: (own, key, value) => ((own[key as string] = value), true),
    });
    const scene = { room, now: start, reducedMotion: false, accent: "#f00", dpr: 1 };
    drawVacuum(ctx as unknown as CanvasRenderingContext2D, scene, { x0: 0, y0: 0, x1: 1_920, y1: 768 } as never);
    expect(turned).toHaveLength(1);
    expect(Number.isFinite(turned[0])).toBe(true);
  });

  test("the menu says what it would do", () => {
    run(start + 30_000, 100);
    expect(picksOf(object)!.map((one) => one.label)).toEqual(["Pat it", "Send home"]);
    resetVacuum();
    run(start + VACUUM_CYCLE_MS - 5_000, 100);
    expect(picksOf(object)!.map((one) => one.label)).toEqual(["Pat it", "Start cleaning"]);
  });

  test("an order is followed from where it is", () => {
    const from = start + 40_000;
    run(from, 1_000);
    const use = vacuumUse(room, undefined, "go", from + 1_000);
    if (!use || use === "cooldown") throw new Error("refused");
    const objects = new Map<string, ObjectUse>([[object.id, { by: "ana", ...use }]]);
    const was = vacuumSpot(room)!;
    run(from + 1_000, 64, () => ({ objects }));
    const now = vacuumSpot(room)!;
    expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(6);
    run(from + 1_064, 60_000, () => ({ objects }), 50);
    expect(picksOf(object)!.map((one) => one.label)).toContain("Start cleaning");
  });
});
