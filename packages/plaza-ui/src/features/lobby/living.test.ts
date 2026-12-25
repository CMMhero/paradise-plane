import {
  CLEAR_WEATHER,
  LOBBY_ROOMS,
  roomById,
  type LobbyRoomId,
  type OfficeWeather,
  type RoomObject,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { drawAir, drawFireflies, MAX_DRIFT, MAX_FIREFLIES, nightAt } from "./air";
import { cloudAt, CLOUD_SPEED, FIELD, openSky, shadeAt, shadowStrength } from "./clouds";
import { beginNudges, resetNudges, stepNudge } from "./nudge";
import { answerOf, NUDGY_KINDS } from "./nudge-kinds";
import { setSkyHour } from "./sky";
import { drawLawn, resetGrass, tuftsOf, type Foot } from "./grass";
import { LAWN_END } from "./lawn-edge";
import { addMote, drawMotes, flying, MAX_MOTES, resetMotes } from "./motes";
import { POND_SHAPE } from "./prop-green";
import { gustAt, gustsInView, GUST_SPEED, windAt, windForce } from "./wind";

const NOW = Date.parse("2026-12-26T03:00:00Z");
const STORM: OfficeWeather = { ...CLEAR_WEATHER, kind: "storm", intensity: 1, windKph: 55 };
const garden = roomById("garden");
const view = { x0: 0, y0: 0, x1: garden.size.width, y1: garden.size.height };
/** A context that counts what is drawn and forgets it. */
function pen() {
  const count = { curves: 0, strokes: 0, fills: 0 };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_, key) => () => {
      if (key === "quadraticCurveTo") count.curves += 1;
      if (key === "stroke") count.strokes += 1;
      if (key === "fill") count.fills += 1;
    },
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, count };
}
afterEach(() => {
  resetMotes();
  resetGrass(garden);
});

describe("the wind", () => {
  test("is stronger outdoors, stronger still in a storm, and hardly there inside", () => {
    expect(windForce(CLEAR_WEATHER, false)).toBeLessThan(0.12);
    expect(windForce(CLEAR_WEATHER, true)).toBeGreaterThan(windForce(CLEAR_WEATHER, false) * 2);
    expect(windForce(STORM, true)).toBeGreaterThan(0.9);
    expect(windForce(STORM, false)).toBeLessThan(0.12);
  });

  test("the row worked out for a frame gives the same gusts as asking one by one", () => {
    const spots = Array.from({ length: 60 }, (_, i) => ({ x: i * 24, y: (i * 77) % 900 }));
    const alone = spots.map(({ x, y }) => gustAt(x, y, NOW));
    gustsInView({ x0: 0, y0: 0, x1: 1_440, y1: 900 }, NOW);
    spots.forEach(({ x, y }, i) => expect(gustAt(x, y, NOW)).toBeCloseTo(alone[i]!, 1));
  });

  test("a gust travels: what stands further along bows the same, later", () => {
    for (let i = 0; i < 40; i++) {
      const t = NOW + i * 1_700;
      expect(gustAt(700, 100, t + (300 / GUST_SPEED) * 1_000)).toBeCloseTo(gustAt(400, 100, t), 5);
    }
  });

  test("comes and goes, never bows anything flat, and never jumps", () => {
    let low = 1;
    let high = 0;
    for (let t = 0; t < 120_000; t += 16) {
      const g = gustAt(500, 300, NOW + t);
      low = Math.min(low, g);
      high = Math.max(high, g);
      const lean = windAt(500, 300, NOW + t, 1);
      expect(Math.abs(lean)).toBeLessThan(0.45);
      expect(Math.abs(windAt(500, 300, NOW + t + 16, 1) - lean)).toBeLessThan(0.02);
    }
    expect(low).toBeLessThan(0.05);
    expect(high).toBeGreaterThan(0.8);
  });
});

describe("the lawn", () => {
  /** A corner of it is enough to step. */
  const patch = { x0: 440, y0: 600, x1: 700, y1: 760 };
  const foot = (x: number, y: number, walking = true): Foot => ({ x, y, walking, reach: 19 });
  const run = (feet: readonly Foot[], from: number, ms: number, still = false) => {
    const { ctx, count } = pen();
    for (let t = 0; t <= ms; t += 16) drawLawn(ctx, garden, feet, null, from + t, 0.2, still, patch);
    return count;
  };

  test("grows on the grass only: not in the pond, on the golf course or through the hedge", () => {
    const tufts = tuftsOf(garden);
    expect(tufts.length).toBeGreaterThan(200);
    for (const { x, y } of tufts) {
      expect(x).toBeLessThan(LAWN_END);
      expect(Math.hypot((x - POND_SHAPE.cx) / POND_SHAPE.rx, (y - POND_SHAPE.cy) / POND_SHAPE.ry)).toBeGreaterThan(1);
      expect(y).toBeLessThan(garden.size.height - 28);
    }
  });

  test("parts round a foot, away from it, and stands up again some seconds later", () => {
    const tufts = tuftsOf(garden);
    const near = tufts.find((t) => t.x > 500 && t.x < 640 && t.y > 640 && t.y < 740)!;
    const left = foot(near.x - 5, near.y);
    run([left], NOW, 500);
    expect(near.bend.x).toBeGreaterThan(0.5);
    expect(near.press).toBeGreaterThan(0.8);
    run([], NOW + 516, 1_500);
    // Still a trail to see, but on its way up.
    expect(near.press).toBeGreaterThan(0.2);
    expect(near.press).toBeLessThan(0.75);
    run([], NOW + 2_100, 9_000);
    expect(near.press).toBeLessThan(0.05);
    expect(Math.abs(near.bend.x)).toBeLessThan(0.2);
  });

  test("a walk kicks up a few blades, standing none; reduced motion none and nothing sways", () => {
    const spot = tuftsOf(garden).find((t) => t.x > 500 && t.x < 640 && t.y > 640 && t.y < 740)!;
    run([foot(spot.x, spot.y, false)], NOW, 3_000);
    expect(flying("garden", NOW + 3_000)).toBe(0);
    run([foot(spot.x, spot.y)], NOW + 4_000, 3_000);
    expect(flying("garden", NOW + 7_000)).toBeGreaterThan(0);
    resetMotes();
    run([foot(spot.x, spot.y)], NOW + 20_000, 3_000, true);
    expect(flying("garden", NOW + 23_000)).toBe(0);
  });

  test("steps only what is in sight, and springs only what somebody stirred", () => {
    const tufts = tuftsOf(garden);
    const spot = tufts.find((t) => t.x > 500 && t.x < 640 && t.y > 640 && t.y < 740)!;
    run([foot(spot.x, spot.y)], NOW, 200);
    const outside = (t: { x: number; y: number }) =>
      t.x < patch.x0 - 14 || t.x > patch.x1 + 14 || t.y < patch.y0 - 2 || t.y > patch.y1 + 14;
    expect(tufts.filter((t) => outside(t) && (t.stirred || t.bend.x !== 0))).toEqual([]);
    const stirred = tufts.filter((t) => t.stirred);
    expect(stirred).toContain(spot);
    expect(stirred.length).toBeLessThan(8);
    run([], NOW + 216, 14_000);
    expect(tufts.filter((t) => t.stirred)).toEqual([]);
  });
});

describe("motes", () => {
  test("are capped, belong to their room, and are gone when their time is up", () => {
    for (let i = 0; i < 300; i++) addMote("leaf", "garden", i, 100, NOW, { floor: 130 });
    expect(flying("garden", NOW + 10)).toBe(MAX_MOTES);
    expect(flying("office", NOW + 10)).toBe(0);
    const { ctx, count } = pen();
    drawMotes(ctx, "office", NOW + 10, view);
    expect(count.fills).toBe(0);
    drawMotes(ctx, "garden", NOW + 10, view);
    expect(count.fills).toBe(MAX_MOTES);
    expect(flying("garden", NOW + 5_000)).toBe(0);
  });

  test("off screen they cost nothing", () => {
    addMote("petal", "garden", 1_000, 500, NOW);
    const { ctx, count } = pen();
    drawMotes(ctx, "garden", NOW + 100, { x0: 0, y0: 0, x1: 300, y1: 300 });
    expect(count.fills).toBe(0);
  });
});

describe("things that answer", () => {
  const office = roomById("office");
  const painting = roomById("hallway").objects.find((o) => o.bind === "painting")!;
  const walk = (o: RoomObject, still = false) => {
    beginNudges(roomById("hallway"), NOW);
    let most = 0;
    let last = 0;
    let jump = 0;
    let t = 0;
    for (; t < 1_000; t += 16) {
      const x = o.x - 160 + t * 0.32;
      last = stepNudge(
        o,
        [{ pos: { x, y: roomById("hallway").walk.minY + 12 }, walking: true }],
        NOW + t,
        0.016,
        still,
      );
      most = Math.max(most, Math.abs(last));
    }
    let end = last;
    for (; t < 9_000; t += 16) {
      const next = stepNudge(o, [], NOW + t, 0.016, still);
      jump = Math.max(jump, Math.abs(next - end));
      end = next;
    }
    return { most, end, jump };
  };
  afterEach(resetNudges);

  test("at least twenty kinds of thing do, and every one of them stands somewhere", () => {
    expect(NUDGY_KINDS.length).toBeGreaterThanOrEqual(20);
    const there = new Set(LOBBY_ROOMS.flatMap((room) => room.objects.map((o) => `${o.kind}:${o.bind}`)));
    expect(NUDGY_KINDS.filter((kind) => !there.has(kind))).toEqual([]);
  });

  test("a painting swings as somebody passes, without a jump, and comes to rest", () => {
    const { most, end, jump } = walk(painting);
    expect(most).toBeGreaterThan(0.03);
    expect(most).toBeLessThan(0.2);
    expect(jump).toBeLessThan(0.03);
    expect(end).toBe(0);
  });

  test("whatever hangs on a wall answers from the floor under it, in every room", () => {
    const deaf: string[] = [];
    for (const room of LOBBY_ROOMS)
      for (const o of room.objects) {
        if (answerOf(o)?.from !== "top") continue;
        resetNudges();
        beginNudges(room, NOW);
        const under = [{ pos: { x: o.x + o.w / 2, y: Math.max(room.walk.minY, o.y + o.h) + 12 }, walking: true }];
        let most = 0;
        for (let t = 0; t < 400; t += 16) most = Math.max(most, Math.abs(stepNudge(o, under, NOW + t, 0.016, false)));
        if (most === 0) deaf.push(`${room.id}:${o.id}`);
      }
    expect(deaf).toEqual([]);
  });

  test("standing beside it, or reduced motion, leaves it alone", () => {
    beginNudges(office, NOW);
    const by = [{ pos: { x: painting.x, y: painting.y + painting.h + 20 }, walking: false }];
    for (let t = 0; t < 2_000; t += 16) expect(stepNudge(painting, by, NOW + t, 0.016, false)).toBe(0);
    expect(walk(painting, true).most).toBe(0);
  });
});

describe("the air", () => {
  const drawn = (room: LobbyRoomId, hour: number, box = view, still = false) => {
    setSkyHour(hour);
    const { ctx, count } = pen();
    drawAir(ctx, roomById(room), undefined, NOW, still, box);
    drawFireflies(ctx, roomById(room), NOW, still, box);
    setSkyHour(null);
    return count.fills;
  };

  test("fireflies come out after dark in the garden, and only there", () => {
    expect(nightAt(NOW)).toBe(0);
    const day = drawn("garden", 12);
    expect(day).toBeLessThanOrEqual(MAX_DRIFT);
    expect(drawn("garden", 22)).toBeGreaterThan(day);
    expect(drawn("garden", 22)).toBeLessThanOrEqual(MAX_DRIFT + MAX_FIREFLIES * 2);
    expect(drawn("lounge", 22)).toBe(0);
  });

  test("nothing drifts under reduced motion, nor off screen", () => {
    expect(drawn("garden", 12, view, true)).toBe(0);
    expect(drawn("garden", 22, { x0: -900, y0: -900, x1: -500, y1: -500 })).toBe(0);
  });
});

describe("cloud shadows", () => {
  const cafe = roomById("cafe");
  const cloudy: OfficeWeather = { ...CLEAR_WEATHER, kind: "clouds", intensity: 0.5 };
  const gray: OfficeWeather = { ...CLEAR_WEATHER, kind: "clouds", intensity: 1, cloudCover: 1 };

  test("one field: what is over a spot moves on with the wind, across the edge of a room too", () => {
    for (let i = 0; i < 30; i++) {
      const t = NOW + i * 4_000;
      const later = t + 10_000;
      expect(shadeAt(garden, 900 + CLOUD_SPEED.x * 10, 400 + CLOUD_SPEED.y * 10, later)).toBeCloseTo(
        shadeAt(garden, 900, 400, t),
        6,
      );
      // The cafe's outer edge is the garden's.
      expect(shadeAt(cafe, cafe.size.width, 300, t)).toBeCloseTo(shadeAt(garden, 0, 300, t), 6);
    }
  });

  test("repeats without a seam, with soft edges and both light and shade in it", () => {
    let low = 1;
    let high = 0;
    for (let i = 0; i <= 400; i++) {
      const u = i / 400;
      expect(cloudAt(u, 0)).toBeCloseTo(cloudAt(u, 1), 6);
      expect(cloudAt(0, u)).toBeCloseTo(cloudAt(1, u), 6);
      const here = cloudAt(u, 0.37);
      low = Math.min(low, here);
      high = Math.max(high, here);
      // No edge sharper than some 40 units.
      expect(Math.abs(here - cloudAt(u + 10 / FIELD, 0.37))).toBeLessThan(0.26);
    }
    expect(low).toBe(0);
    expect(high).toBeGreaterThan(0.8);
  });

  test("plain to see in the sun, a little less under gray, none under a closed sky or at night", () => {
    setSkyHour(12);
    const clear = shadowStrength(CLEAR_WEATHER, NOW);
    expect(clear).toBeGreaterThan(0.18);
    expect(clear).toBeLessThan(0.24);
    expect(shadowStrength(cloudy, NOW)).toBeLessThan(clear);
    expect(shadowStrength(cloudy, NOW)).toBeGreaterThan(clear * 0.7);
    expect(shadowStrength(gray, NOW)).toBe(0);
    setSkyHour(23);
    expect(shadowStrength(cloudy, NOW)).toBe(0);
    setSkyHour(null);
  });

  test("falls on what is open to the sky: all of the garden, the garage's lane, no closed room", () => {
    expect(openSky(garden)).toMatchObject({ x: 0, y: 0, w: garden.size.width });
    expect(openSky(roomById("garage"))!.y).toBeGreaterThan(700);
    expect(openSky(roomById("office"))).toBeNull();
    // The cafe's terrace, not the cafe.
    expect(openSky(cafe)!.x).toBeGreaterThan(1_000);
  });
});
