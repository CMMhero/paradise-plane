import { doorFrom, LOBBY_ROOMS, onPlan, roomById } from "@plaza/contracts";
import { expect, test } from "vite-plus/test";
import { areNeighbours, doorwayAt, lightOn, slideCamera, slideEase } from "./room-slide";

const view = { width: 1200, height: 700 };

test("the slide starts where the last room was seen and ends on the next one's own camera", () => {
  const [cafe, garden] = [roomById("cafe"), roomById("garden")];
  const from = { scale: 1.5, x: 620, y: 200 };
  const to = { scale: 1.2, x: 0, y: 260 };
  const leaving = { room: cafe, camera: from, view };
  const start = slideCamera(leaving, garden, to, view, 0);
  // The same spot of the plan is in the corner of the view.
  expect(onPlan(garden, start)!.x).toBeCloseTo(onPlan(cafe, from)!.x);
  expect(onPlan(garden, start)!.y).toBeCloseTo(onPlan(cafe, from)!.y);
  const end = slideCamera(leaving, garden, to, view, 1);
  for (const key of ["x", "y", "scale"] as const) expect(end[key]).toBeCloseTo(to[key]);
  // One way, never back.
  let last = -Infinity;
  for (let k = 0; k <= 1; k += 0.05) {
    const { x } = slideCamera(leaving, garden, { ...to, scale: 1.5 }, view, slideEase(k));
    expect(x).toBeGreaterThanOrEqual(last);
    last = x;
  }
});

test("you step out of the doorway in the wall you came through, level with where you come in", () => {
  for (const room of LOBBY_ROOMS)
    for (const door of room.doors) {
      if (!areNeighbours(room.id, door.to)) continue;
      const back = doorFrom(room, door.to)!;
      const at = doorwayAt(room, door.to, back.arrive)!;
      const tall = back.h > back.w;
      expect(tall ? at.y : at.x).toBe(tall ? back.arrive.y : back.arrive.x);
      expect(Math.hypot(at.x - back.arrive.x, at.y - back.arrive.y)).toBeLessThan(110);
    }
});

test("the patch where you stood gets the light of the floor, whatever dark sign or person stood on it", () => {
  const floor = Array.from({ length: 20 }, () => [200, 100, 80, 255]).flat();
  const evening = floor.map((v, i) => (i % 4 === 3 ? 255 : v * [0.8, 0.7, 0.9][i % 4]!));
  // The first 14 of 20 pixels are covered.
  const covered = evening.map((v, i) => (i < 56 && i % 4 !== 3 ? 20 : v));
  expect(lightOn(evening, floor)).toBe("rgb(204,179,230)");
  expect(lightOn(covered, floor)).toBe("rgb(204,179,230)");
  // A lamp's glow makes no patch brighter than the floor is painted.
  expect(
    lightOn(
      floor.map(() => 255),
      floor,
    ),
  ).toBe("rgb(255,255,255)");
});
