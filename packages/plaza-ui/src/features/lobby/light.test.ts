import { LOBBY_ROOMS, type LobbyRoomDef } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  apart,
  baseOf,
  beamPoint,
  ceilingGrid,
  heightOf,
  hull,
  lampCast,
  lampFrom,
  panesOf,
  patchOf,
  shadowOf,
  shadowParts,
  sunAt,
  sunOf,
  type Sun,
} from "./light";
import { grown, litBoxes } from "./light-bake";
import { lightPlan, windowsOf } from "./room-art";
import { OUTDOOR } from "./room-art-world";
import { skyAt } from "./sky";

const jakarta = (h: number) => Date.UTC(2026, 11, 24, 0, 0, 0) + (h - 7) * 3_600_000;
const rooms: LobbyRoomDef[] = Object.values(LOBBY_ROOMS);
const cast = () => ({ x: 0, y: 0, strength: 0 });

describe("the sun", () => {
  test("shadows lean right in the morning, left in the evening, and are shortest at noon", () => {
    const [seven, noon, five] = [7, 11.83, 17].map((h) => sunOf(skyAt(jakarta(h))));
    expect(seven!.x).toBeGreaterThan(1);
    expect(Math.abs(noon!.x)).toBeLessThan(0.05);
    expect(five!.x).toBeLessThan(-1);
    expect(noon!.y).toBeLessThan(seven!.y);
    expect(noon!.y).toBeLessThan(five!.y);
  });

  test("moves in small steps and always down the screen", () => {
    let last = sunOf(skyAt(jakarta(6)));
    for (let h = 6; h < 17.8; h += 0.05) {
      const sun = sunOf(skyAt(jakarta(h)));
      expect(sun.y).toBeGreaterThan(0.4);
      expect(Math.hypot(sun.x - last.x, sun.y - last.y)).toBeLessThan(0.08);
      expect(Math.abs(sun.strength - last.strength)).toBeLessThan(0.1);
      last = sun;
    }
  });

  test("is faint under cloud, gone in rain, and leaves a faint moon at night", () => {
    const clear = sunOf(skyAt(jakarta(9))).strength;
    const cloudy = sunOf(skyAt(jakarta(9), { cloud: 0.8 })).strength;
    expect(cloudy).toBeLessThan(clear * 0.5);
    expect(cloudy).toBeGreaterThan(0);
    expect(sunOf(skyAt(jakarta(9), { cloud: 0.7, rain: 0.6 })).strength).toBe(0);
    const moon = sunOf(skyAt(jakarta(23))).strength;
    expect(moon).toBeGreaterThan(0.05);
    expect(moon).toBeLessThan(0.2);
    expect(sunOf(skyAt(jakarta(23), { cloud: 0.9, rain: 0.6 })).strength).toBe(0);
  });
});

describe("window patches", () => {
  const win = { x: 200, y: 12, w: 72, h: 34 };
  const floor = 70;
  const sun = { x: 1, y: 0.8 };

  test("a pane's patch is its shape, slid and stretched along the sun", () => {
    const [left] = panesOf(win, floor);
    const p = patchOf(left!, floor, sun);
    // Both edges keep the pane's width; the far edge is pushed further along the sun.
    expect(p[2]! - p[0]!).toBeCloseTo(left!.x1 - left!.x0);
    expect(p[4]! - p[6]!).toBeCloseTo(left!.x1 - left!.x0);
    expect(p[6]! - p[0]!).toBeCloseTo(sun.x * (left!.hi - left!.lo));
    expect(p[7]! - p[1]!).toBeCloseTo(sun.y * (left!.hi - left!.lo));
    expect(p[1]!).toBeGreaterThan(floor);
  });

  test("the light is full inside a patch, none on the bar between the panes' far sides, and soft at the edge", () => {
    const panes = panesOf(win, floor);
    const p = patchOf(panes[0]!, floor, sun);
    const mid = { x: (p[0]! + p[4]!) / 2, y: (p[1]! + p[5]!) / 2 };
    expect(sunAt(panes, floor, sun, mid.x, mid.y)).toBe(1);
    expect(sunAt(panes, floor, sun, mid.x - 200, mid.y)).toBe(0);
    let last = 0;
    for (let x = mid.x - 60; x < mid.x; x += 0.5) {
      const k = sunAt(panes, floor, sun, x, mid.y);
      expect(Math.abs(k - last)).toBeLessThan(0.12);
      last = k;
    }
  });

  test("a beam starts at the glass and ends in the patch", () => {
    const pane = panesOf(win, floor)[0]!;
    const at = { x: 0, y: 0 };
    expect(beamPoint(floor, sun, pane.x0, pane.hi, 0, at)).toEqual({ x: pane.x0, y: floor - pane.hi });
    beamPoint(floor, sun, (pane.x0 + pane.x1) / 2, (pane.lo + pane.hi) / 2, (pane.lo + pane.hi) / 2, at);
    expect(sunAt([pane], floor, sun, at.x, at.y)).toBe(1);
  });
});

describe("lamps", () => {
  const lamps = [lampFrom(100, 100, 60, "#ffcf7a", 0.4), lampFrom(700, 300, 170, "#ffffff", 0.2)];

  test("a shadow points away from the near lamp and shrinks to nothing under it", () => {
    expect(lampCast(lamps, 140, 100, 1, cast()).x).toBeGreaterThan(0.2);
    expect(lampCast(lamps, 60, 100, 1, cast()).x).toBeLessThan(-0.2);
    const under = lampCast(lamps, 100, 100, 1, cast());
    expect(Math.hypot(under.x, under.y)).toBeLessThan(0.12);
  });

  test("walking across a room never makes it jump", () => {
    for (const room of rooms) {
      const { lamps: all } = lightPlan(room);
      const last = cast();
      for (const y of [room.walk.minY + 20, (room.walk.minY + room.walk.maxY) / 2]) {
        lampCast(all, room.walk.minX, y, 1, last);
        for (let x = room.walk.minX; x < room.walk.maxX; x += 2) {
          const now = lampCast(all, x, y, 1, cast());
          expect(Math.hypot(now.x - last.x, now.y - last.y), `${room.id} ${x}`).toBeLessThan(0.12);
          Object.assign(last, now);
        }
      }
    }
  });

  test("with the switch off only the lamps count", () => {
    expect(lampCast(lamps, 700, 300, 0, cast()).strength).toBeLessThan(
      lampCast(lamps, 700, 300, 1, cast()).strength / 3,
    );
    expect(lampCast([], 0, 0, 1, cast())).toEqual({ x: 0, y: 0, strength: 0 });
  });

  test("the grid covers the floor", () => {
    for (const lamp of ceilingGrid({ walk: { minX: 0, minY: 0, maxX: 1200, maxY: 700 } })) {
      expect(lamp.ceiling).toBe(true);
      expect(lamp.x > 0 && lamp.x < 1200 && lamp.y > 0 && lamp.y < 700).toBe(true);
    }
  });
});

test("lit boxes are joined where they touch and never overlap", () => {
  const boxes = apart([
    { x: 0, y: 0, w: 10, h: 10 },
    { x: 100, y: 0, w: 10, h: 10 },
    { x: 200, y: 0, w: 10, h: 10 },
    { x: 5, y: 5, w: 100, h: 5 },
  ]);
  expect(boxes).toHaveLength(2);
  for (const room of rooms) {
    const lit = litBoxes(lightPlan(room).lamps, []);
    lit.forEach((a, i) =>
      lit.slice(i + 1).forEach((b) => {
        expect(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y, room.id).toBe(true);
      }),
    );
  }
});

describe("still shadows", () => {
  const sun: Pick<Sun, "x" | "y"> = { x: 1, y: 0.5 };

  test("a hull drops inner points", () => {
    expect(hull([0, 0, 10, 0, 10, 10, 0, 10, 5, 5])).toHaveLength(8);
    expect(grown([0, 0, 10, 0, 10, 10, 0, 10], 2).every((v) => v >= -2.001 && v <= 12.001)).toBe(true);
  });

  test("a shadow is the base swept along the light by the height", () => {
    const base = { x: 0, y: 0, w: 20, h: 10 };
    const xs = shadowOf({ base, height: 40, round: false }, sun).filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs)).toBe(60);
    const short = shadowOf({ base, height: 10, round: false }, sun).filter((_, i) => i % 2 === 0);
    expect(Math.max(...short)).toBe(30);
  });

  test("a table lets the light through between its legs; a flat thing throws nothing", () => {
    const base = { x: 0, y: 0, w: 60, h: 30 };
    const parts = shadowParts({ base, height: 20, round: false, form: "table" }, sun);
    expect(parts).toHaveLength(5);
    // The top's shadow has moved off by its whole height.
    expect(Math.min(...parts[0]!.filter((_, i) => i % 2 === 0))).toBe(20);
    expect(shadowParts({ base, height: 20, round: false, form: "bench" }, sun)).toHaveLength(6);
    expect(shadowParts({ base, height: 20, round: false }, sun)).toHaveLength(1);
    expect(heightOf({ kind: "exercise", bind: "yoga", h: 90 })).toBe(0);
    for (const room of rooms) for (const c of lightPlan(room).casters) expect(c.height, room.id).toBeGreaterThan(3);
  });

  test("a tall thing's base is the foot of what is drawn", () => {
    const base = baseOf({ x: 0, y: 0, w: 40, h: 100 }, 74);
    expect(base.y + base.h).toBe(100);
    expect(base.h).toBeLessThan(35);
  });

  test("heights come from bind, then kind, then the drawing", () => {
    expect(heightOf({ kind: "vending", h: 90 })).toBeGreaterThan(heightOf({ kind: "coffee", h: 90 }));
    expect(heightOf({ kind: "toggle", bind: "lights", h: 18 })).toBe(0);
    expect(heightOf({ kind: "prop", bind: "no-such-thing", h: 500 })).toBeLessThanOrEqual(44);
  });

  test("every room has a plan read from its own data", () => {
    for (const room of rooms) {
      const plan = lightPlan(room);
      expect(plan.panes, room.id).toHaveLength(windowsOf(room).length * 2);
      if (!OUTDOOR.has(room.id)) {
        expect(plan.lamps.length, room.id).toBeGreaterThan(0);
        // Nothing hung on the wall stands on the floor.
        for (const c of plan.casters) expect(c.base.y + c.base.h, room.id).toBeGreaterThan(plan.floor);
      }
      for (const c of plan.casters) expect(c.height > 0 && c.height < 120, room.id).toBe(true);
    }
  });
});
