import { doorAt, roomById } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import {
  DOOR_ASK_RANGE,
  JOURNEY_MAX_MS,
  cancelJourney,
  journeyAction,
  journeyNow,
  startJourney,
  type Journey,
} from "./map-journey";

afterEach(() => cancelJourney());

const trip = (room: Parameters<typeof startJourney>[1], to: Journey["target"], now = 0): Journey => {
  expect(startJourney(to, room, now)).toBe(true);
  return journeyNow()!;
};

describe("a journey from the map", () => {
  test("starts only when there is a way, and can be cancelled", () => {
    expect(startJourney({ room: "gym", at: null, label: "Gym" }, "hallway", 0)).toBe(true);
    expect(journeyNow()?.target.room).toBe("gym");
    cancelJourney();
    expect(journeyNow()).toBeNull();
  });

  test("walks to the next door first, asks for it standing at it, and waits while a request is out", () => {
    const journey = trip("office", { room: "library", at: null, label: "Library" });
    const door = roomById("office").doors.find((d) => d.to === "library")!;
    const far = { x: 700, y: 500 };
    const walk = journeyAction(journey, { room: "office", pos: far, now: 100, travelling: false });
    expect(walk).toMatchObject({ kind: "walk" });
    if (walk.kind === "walk") expect(doorAt(roomById("office"), walk.to)?.id).toBe(door.id);
    const at = { x: door.x + door.w / 2, y: door.y + door.h / 2 };
    expect(journeyAction(journey, { room: "office", pos: at, now: 200, travelling: false })).toEqual({
      kind: "door",
      door,
    });
    // A request in flight (or the fade): nothing is asked, so a refused or slow answer is not spammed.
    expect(journeyAction(journey, { room: "office", pos: at, now: 210, travelling: true })).toEqual({ kind: "none" });
    expect(DOOR_ASK_RANGE).toBeGreaterThan(0);
  });

  test("a lift leg walks to the lift and rides it to the floor", () => {
    const journey = trip("hallway", { room: "gym", at: null, label: "Gym" });
    const lift = roomById("hallway").objects.find((o) => o.kind === "lift")!;
    const first = journeyAction(journey, { room: "hallway", pos: { x: 300, y: 600 }, now: 0, travelling: false });
    expect(first).toMatchObject({ kind: "walk", to: lift.stand });
    expect(journeyAction(journey, { room: "hallway", pos: lift.stand, now: 10, travelling: false })).toEqual({
      kind: "lift",
      object: lift.id,
      floor: "l3",
    });
  });

  test("in the target room it walks to the spot and finishes there", () => {
    const at = { x: 400, y: 400 };
    const journey = trip("library", { room: "library", at, label: "Spot" });
    expect(
      journeyAction(journey, { room: "library", pos: { x: 100, y: 100 }, now: 0, travelling: false }),
    ).toMatchObject({ kind: "walk", to: at });
    expect(journeyAction(journey, { room: "library", pos: { x: 405, y: 402 }, now: 0, travelling: false })).toEqual({
      kind: "done",
    });
  });

  test("being moved to another room re-plans from there instead of getting lost", () => {
    const journey = trip("hallway", { room: "gym", at: null, label: "Gym" });
    const action = journeyAction(journey, { room: "rest", pos: { x: 500, y: 500 }, now: 0, travelling: false });
    // From the rest area the gym is one door away.
    expect(action).toMatchObject({ kind: "walk" });
  });

  test("a journey nobody finished is dropped after its time", () => {
    const journey = trip("hallway", { room: "gym", at: null, label: "Gym" }, 0);
    expect(
      journeyAction(journey, { room: "hallway", pos: { x: 1, y: 1 }, now: JOURNEY_MAX_MS + 1, travelling: false }),
    ).toEqual({ kind: "cancel" });
  });
});
