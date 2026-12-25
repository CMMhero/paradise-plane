import { roomById, WELL_FLIGHTS, WELL_FLOORS, type LobbyRoomId } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { roomRoute } from "./map-model";
import { stepLift } from "./stairs";

const well = roomById("stairwell");

describe("people on the fire stairs", () => {
  test("rise and settle once a step, by where they stand alone; the landings are flat", () => {
    for (const { foot, end, steps } of WELL_FLIGHTS) {
      let tops = 0;
      let last = 0;
      let rising = true;
      for (let y = foot.y; y > end.y; y -= 0.5) {
        const lift = stepLift(well, { x: foot.x, y });
        expect(Math.abs(lift - last)).toBeLessThan(0.6);
        if (rising && lift < last) tops += 1;
        rising = lift >= last;
        last = lift;
      }
      expect(tops).toBe(steps);
    }
    for (const { y } of WELL_FLOORS) expect(stepLift(well, { x: 200, y: y + 50 })).toBe(0);
    expect(stepLift(roomById("hallway"), { x: 300, y: 684 })).toBe(0);
  });
});

describe("the shortest way", () => {
  const way = (from: LobbyRoomId, to: LobbyRoomId, at?: { x: number; y: number }) =>
    roomRoute(from, to, at)!.map((hop) => (hop.kind === "lift" ? "lift" : hop.to));

  test("a floor or two by the fire stairs when you stand by their door", () => {
    expect(way("garage", "office", { x: 100, y: 265 })).toEqual(["stairwell", "office"]);
    expect(way("garage", "lounge", { x: 100, y: 265 })).toEqual(["stairwell", "lounge"]);
  });

  test("the lift from beside the lift, and for the long way up", () => {
    expect(way("hallway", "rest", { x: 960, y: 180 })).toEqual(["lift"]);
    expect(way("hallway", "gym", { x: 960, y: 180 })).toEqual(["lift", "garden", "gym"]);
  });

  test("every room still leads to every other", () => {
    const ids: LobbyRoomId[] = ["garden", "archive", "server", "restroom-women", "stairwell", "pantry"];
    for (const from of ids) for (const to of ids) expect(roomRoute(from, to), `${from} to ${to}`).not.toBeNull();
  });
});
