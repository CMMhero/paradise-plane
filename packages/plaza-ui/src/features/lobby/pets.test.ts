import { forFeet, isBlocked, roomById, SEASON_IDS } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  clearLine,
  createPetState,
  hashSeed,
  PET_AREAS,
  PET_SEASON_ACCESSORY,
  PET_SPEED,
  petAccessory,
  petClearOfBlocks,
  petMayStand,
  petSpotOk,
  petStateAt,
  planSegment,
  rand,
  restingSpot,
  ROOM_PETS,
  routeBetween,
  SEGMENT_MS,
  stateInPlan,
  waypointOf,
} from "./pets";

/** A Wednesday in 2026, on the server clock. */
const T0 = Date.UTC(2026, 11, 16, 3, 0, 0);
const SEGMENTS = 240;
const k0 = Math.floor(T0 / SEGMENT_MS);

/** Within reach of a seat this pet's room has a nap on: it hops on and off there. */
const byNapSeat = (pet: (typeof ROOM_PETS)[number], p: { x: number; y: number }, reach = 60) =>
  PET_AREAS[pet.room]!.naps.some((nap) => nap.kind === "seat" && Math.hypot(nap.x - p.x, nap.y - p.y) < reach);

describe("pet table", () => {
  test("ids are unique and every pet's room has an area", () => {
    expect(new Set(ROOM_PETS.map((pet) => pet.id)).size).toBe(ROOM_PETS.length);
    for (const pet of ROOM_PETS) expect(PET_AREAS[pet.room], pet.id).toBeDefined();
  });

  test("roam zones lie inside the room's walls and each holds a spot a pet may stop on", () => {
    for (const [id, area] of Object.entries(PET_AREAS)) {
      const room = roomById(id as never);
      for (const zone of area!.roam) {
        expect(zone.x >= room.walk.minX && zone.x + zone.w <= room.walk.maxX, `${id} zone x`).toBe(true);
        expect(zone.y >= room.walk.minY && zone.y + zone.h <= room.walk.maxY, `${id} zone y`).toBe(true);
      }
      // The fallback spot (the first zone's middle) must itself be fine.
      const first = area!.roam[0]!;
      expect(petSpotOk(room, { x: Math.round(first.x + first.w / 2), y: Math.round(first.y + first.h / 2) }), id).toBe(
        true,
      );
    }
  });

  test("nap spots are off blocks and doors, and seat spots name a real seat", () => {
    for (const [id, area] of Object.entries(PET_AREAS)) {
      const room = roomById(id as never);
      for (const spot of area!.naps) {
        // A nap on a sofa is on the sofa, which is solid to walkers.
        if (spot.kind !== "seat")
          expect(petSpotOk(room, spot, { seats: false }), `${id} nap ${spot.x},${spot.y}`).toBe(true);
        if (spot.kind === "seat") {
          const seat = room.seats.find((candidate) => candidate.id === spot.seat);
          expect(seat, `${id} seat ${spot.seat}`).toBeDefined();
          expect(Math.hypot(seat!.x - spot.x, seat!.y - spot.y)).toBeLessThan(1);
        }
      }
    }
  });

  test("every season dresses the pets", () => {
    for (const season of SEASON_IDS) expect(PET_SEASON_ACCESSORY[season].kind).toBeTruthy();
    expect(petAccessory(null)).toBeNull();
    expect(petAccessory("christmas")).toEqual({ kind: "santa-hat" });
  });
});

describe("seeded randomness", () => {
  test("the same inputs give the same numbers, in [0, 1)", () => {
    const seed = hashSeed("plaza-pet:mochi");
    expect(seed).toBe(hashSeed("plaza-pet:mochi"));
    for (let k = 0; k < 500; k++) {
      const value = rand(seed, k0 + k, 7);
      expect(value).toBe(rand(seed, k0 + k, 7));
      expect(value >= 0 && value < 1).toBe(true);
    }
  });

  test("indices past 2^32 still differ", () => {
    const seed = hashSeed("x");
    expect(rand(seed, 2 ** 32 + 5, 1)).not.toBe(rand(seed, 5, 1));
  });
});

describe("the schedule", () => {
  test("is deterministic: two independent evaluations agree at every moment", () => {
    for (const pet of ROOM_PETS) {
      for (let i = 0; i < 400; i++) {
        const t = T0 + i * 977;
        const a = stateInPlan(planSegment(pet, Math.floor(t / SEGMENT_MS)), t);
        const b = petStateAt(pet, t);
        expect([b.x, b.y, b.pose, b.facing], pet.id).toEqual([a.x, a.y, a.pose, a.facing]);
      }
    }
  });

  test("a segment starts where the previous one ended", () => {
    for (const pet of ROOM_PETS) {
      for (let k = k0; k < k0 + SEGMENTS; k++) {
        const before = planSegment(pet, k - 1);
        const after = planSegment(pet, k);
        expect(after.start, `${pet.id} k=${k}`).toEqual(before.end);
        const last = stateInPlan(before, k * SEGMENT_MS - 0.001);
        const first = stateInPlan(after, k * SEGMENT_MS);
        expect(Math.hypot(last.x - first.x, last.y - first.y), `${pet.id} seam k=${k}`).toBeLessThan(0.5);
      }
    }
  });

  test("never jumps: consecutive frames move no faster than a running pet", () => {
    const out = createPetState();
    let fastest = 0;
    for (const pet of ROOM_PETS) {
      let x = petStateAt(pet, T0, out).x;
      let y = out.y;
      for (let t = T0 + 50; t < T0 + 30 * SEGMENT_MS; t += 50) {
        petStateAt(pet, t, out);
        fastest = Math.max(fastest, Math.hypot(out.x - x, out.y - y));
        x = out.x;
        y = out.y;
      }
    }
    // A walk squeezed into its segment can pass the run speed; the rooms keep it under 15 u per 50 ms.
    expect(fastest).toBeLessThan(15);
  });

  test("stays on the floor and out of every block, with clearance", () => {
    const out = createPetState();
    const bad: string[] = [];
    for (const pet of ROOM_PETS) {
      const room = roomById(pet.room);
      for (let t = T0; t < T0 + SEGMENTS * SEGMENT_MS; t += 120) {
        const s = petStateAt(pet, t, out);
        const p = { x: s.x, y: s.y };
        if (byNapSeat(pet, p)) continue;
        if (!petMayStand(room, p) || isBlocked(forFeet(room), p) || !petClearOfBlocks(room, p))
          bad.push(`${pet.id} at ${t}: ${p.x},${p.y}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  test("every walk finds a way round the blocks, and the way is clear", () => {
    for (const pet of ROOM_PETS) {
      const room = roomById(pet.room);
      for (let k = k0; k < k0 + SEGMENTS; k++) {
        const plan = planSegment(pet, k);
        expect(plan.routed, `${pet.id} k=${k}`).toBe(true);
        for (const leg of plan.legs)
          for (let i = 1; i < leg.points.length; i++) {
            const [a, b] = [leg.points[i - 1]!, leg.points[i]!];
            if (byNapSeat(pet, a, 1) || byNapSeat(pet, b, 1)) continue;
            expect(clearLine(room, a, b), `${pet.id} k=${k}`).toBe(true);
          }
      }
    }
  });

  test("waypoints keep off doors and seats, except nap spots", () => {
    for (const pet of ROOM_PETS) {
      const room = roomById(pet.room);
      const naps = PET_AREAS[pet.room]!.naps;
      for (let k = k0; k < k0 + SEGMENTS; k++) {
        const p = waypointOf(pet, k);
        const isNap = naps.some((spot) => spot.x === p.x && spot.y === p.y);
        expect(isNap || petSpotOk(room, p), `${pet.id} k=${k}: ${p.x},${p.y}`).toBe(true);
      }
    }
  });

  test("plans cover the whole segment with legs in order", () => {
    for (const pet of ROOM_PETS) {
      for (let k = k0; k < k0 + 60; k++) {
        const { legs } = planSegment(pet, k);
        expect(legs[0]!.from).toBe(0);
        expect(legs[legs.length - 1]!.to).toBe(SEGMENT_MS);
        for (let i = 1; i < legs.length; i++) expect(legs[i]!.from).toBe(legs[i - 1]!.to);
      }
    }
  });

  test("pets do a bit of everything over an hour: walk, sit, nap, and dogs fetch", () => {
    for (const pet of ROOM_PETS) {
      const poses = new Set<string>();
      let fetched = false;
      for (let k = k0; k < k0 + 225; k++) {
        for (const leg of planSegment(pet, k).legs) {
          poses.add(leg.pose);
          if (leg.ball === "rolling") fetched = true;
        }
      }
      expect(poses.has("walk") || poses.has("run"), pet.id).toBe(true);
      expect(poses.has("sit"), pet.id).toBe(true);
      expect(poses.has("sleep"), pet.id).toBe(true);
      if (pet.species === "dog") expect(fetched, pet.id).toBe(true);
    }
  });

  test("walks go at the pet's pace unless squeezed into a run", () => {
    for (const pet of ROOM_PETS) {
      for (let k = k0; k < k0 + 60; k++) {
        for (const leg of planSegment(pet, k).legs) {
          if (leg.pose !== "walk" || leg.ball === "carried") continue;
          const speed = leg.length / ((leg.to - leg.from) / 1000);
          expect(speed, pet.id).toBeLessThanOrEqual(PET_SPEED[pet.species] + 0.5);
        }
      }
    }
  });
});

describe("routing", () => {
  test("goes round the garden pond instead of through it", () => {
    const garden = roomById("garden");
    const route = routeBetween(garden, { x: 560, y: 490 }, { x: 960, y: 490 });
    expect(route.routed).toBe(true);
    expect(route.points.length).toBeGreaterThan(2);
    for (let i = 1; i < route.points.length; i++)
      expect(clearLine(garden, route.points[i - 1]!, route.points[i]!)).toBe(true);
  });

  test("goes straight on open floor", () => {
    const lounge = roomById("lounge");
    expect(routeBetween(lounge, { x: 500, y: 500 }, { x: 800, y: 600 }).points).toHaveLength(2);
  });
});

test("the reduced-motion spot is somewhere a pet may stand", () => {
  for (const pet of ROOM_PETS) {
    const { at } = restingSpot(pet);
    expect(byNapSeat(pet, at, 1) || petMayStand(roomById(pet.room), at), pet.id).toBe(true);
  }
});

describe("smooth walking", () => {
  test("a move starts and stops slowly and still takes the same time", async () => {
    const { easedShare } = await import("./pets");
    expect(easedShare(0)).toBe(0);
    expect(easedShare(1)).toBeCloseTo(1, 10);
    expect(easedShare(0.05)).toBeLessThan(0.05);
    expect(easedShare(0.95)).toBeGreaterThan(0.95);
    let last = 0;
    for (let u = 0; u <= 1; u += 0.01) {
      const v = easedShare(u);
      expect(v).toBeGreaterThanOrEqual(last - 1e-12);
      last = v;
    }
    // Continuous where the ramps meet the steady pace.
    expect(Math.abs(easedShare(0.1 + 1e-6) - easedShare(0.1 - 1e-6))).toBeLessThan(1e-4);
    expect(Math.abs(easedShare(0.9 + 1e-6) - easedShare(0.9 - 1e-6))).toBeLessThan(1e-4);
  });

  test("a route's corners are rounded: no sudden turn between samples", () => {
    const out = createPetState();
    const plan = {
      k: 0,
      start: { x: 0, y: 0 },
      end: { x: 100, y: 100 },
      routed: true,
      legs: [
        {
          from: 0,
          to: 10_000,
          pose: "walk" as const,
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
          ],
          length: 200,
          facing: "right" as const,
          ball: "none" as const,
          ballPath: null,
        },
      ],
    };
    let px = 0;
    let py = 0;
    let turn = 0;
    let pvx = 1;
    let pvy = 0;
    for (let t = 0; t <= 10_000; t += 20) {
      stateInPlan(plan, t, out);
      const vx = out.x - px;
      const vy = out.y - py;
      if (t > 0 && Math.hypot(vx, vy) > 1e-6 && Math.hypot(pvx, pvy) > 1e-6) {
        const cos = (vx * pvx + vy * pvy) / (Math.hypot(vx, vy) * Math.hypot(pvx, pvy));
        turn = Math.max(turn, Math.acos(Math.min(1, Math.max(-1, cos))));
      }
      if (Math.hypot(vx, vy) > 1e-6) {
        pvx = vx;
        pvy = vy;
      }
      px = out.x;
      py = out.y;
    }
    // A square corner would turn 90 degrees in one sample.
    expect(turn).toBeLessThan(Math.PI / 4);
    expect(out.x).toBeCloseTo(100, 3);
    expect(out.y).toBeCloseTo(100, 3);
  });
});
