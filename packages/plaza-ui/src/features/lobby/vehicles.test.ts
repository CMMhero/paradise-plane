import { GARAGE_BLOCKS, isBlocked, roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { receptionistPose } from "./reception-draw";
import {
  CRATES,
  CYCLE_S,
  deliveryTruck,
  forklift,
  LANE_Y,
  LENGTH,
  nextDeliveries,
  parkedVehicles,
  TRUCK_TAIL_X,
  vehiclesIn,
  yardStatus,
} from "./vehicles";

const cycle = 4_000 * CYCLE_S * 1000;
const at = (s: number) => cycle + s * 1000;

describe("the garage's deliveries", () => {
  test("the same instant gives the same yard everywhere; only the garage has vehicles", () => {
    expect(vehiclesIn("garage", at(70))).toEqual(vehiclesIn("garage", at(70)));
    expect(vehiclesIn("hallway", at(70))).toEqual([]);
    const ys = vehiclesIn("garage", at(70)).map((v) => v.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });

  test("a truck reverses in, parks with its tail at the dock lane, unloads and drives out", () => {
    expect(deliveryTruck(at(10))).toBeNull();
    const coming = deliveryTruck(at(50))!;
    expect(coming.reversing).toBe(true);
    expect(coming.speed).toBeLessThan(0);
    const parked = deliveryTruck(at(80))!;
    expect(parked.x - LENGTH.boxtruck / 2).toBeCloseTo(TRUCK_TAIL_X);
    expect(parked.speed).toBe(0);
    expect(parked.doors).toBeGreaterThan(0);
    const leaving = deliveryTruck(at(140))!;
    expect(leaving.reversing).toBe(false);
    expect(leaving.speed).toBeGreaterThan(0);
    expect(leaving.load).toBe(0);
    expect(deliveryTruck(at(CYCLE_S - 1))).toBeNull();
  });

  test("the forklift carries every crate and ends up parked again", () => {
    let carried = 0;
    let wasLoaded = false;
    for (let s = 60; s < 140; s += 0.25) {
      const loaded = forklift(at(s)).load > 0;
      if (loaded && !wasLoaded) carried++;
      wasLoaded = loaded;
    }
    expect(carried).toBe(CRATES);
    expect(forklift(at(10))).toEqual(forklift(at(200)));
    expect(forklift(at(10)).speed).toBe(0);
  });

  test("parked vehicles stand on the room's blocks; the lane is the dock's keep-clear box", () => {
    const garage = roomById("garage");
    for (const v of parkedVehicles(at(0))) expect(isBlocked(garage, { x: v.x, y: v.y - 10 }), v.id).toBe(true);
    const dock = GARAGE_BLOCKS[GARAGE_BLOCKS.length - 1]!;
    expect(LANE_Y).toBeGreaterThan(dock.y);
    expect(LANE_Y).toBeLessThanOrEqual(dock.y + dock.h);
  });

  test("the delivery board lists the coming arrivals in order and says what the yard is doing", () => {
    const list = nextDeliveries(at(10), 3);
    expect(list).toHaveLength(3);
    expect(list[0]!.at).toBeGreaterThan(at(10));
    expect(list[1]!.at - list[0]!.at).toBe(CYCLE_S * 1000);
    expect(yardStatus(at(80))).toBe("Unloading at the dock");
  });
});

describe("the receptionist", () => {
  test("types and looks round on a loop, waves at someone at the desk, keeps still with reduced motion", () => {
    expect(receptionistPose(1_000, [], false)).toMatchObject({ typing: true, facing: "down" });
    expect(receptionistPose(9_000, [], false).facing).toBe("left");
    expect(receptionistPose(11_000, [], false).facing).toBe("right");
    expect(receptionistPose(70, [{ x: 500, y: 340 }], false)).toMatchObject({ typing: false, facing: "left" });
    expect(receptionistPose(70, [{ x: 500, y: 340 }], true)).toEqual({ facing: "down", typing: false, wave: 0 });
  });
});
