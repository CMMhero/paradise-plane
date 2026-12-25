import { GARAGE_BLOCKS, isBlocked, roomById, SOLE } from "@plaza/contracts";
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
  type VehiclePose,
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

  test("nothing jolts: every vehicle's spot, tilt, bounce, doors and forks move a little every frame", () => {
    const last = new Map<string, VehiclePose>();
    const most = { x: 5, pitch: 0.004, bob: 0.75, doors: 0.05, lift: 0.05 };
    const jolts: string[] = [];
    for (let s = 0; s < CYCLE_S; s += 1 / 60) {
      for (const v of vehiclesIn("garage", at(s))) {
        const was = last.get(v.id);
        last.set(v.id, v);
        // Out of sight past the wall it may start over.
        if (!was || v.x <= 0 || was.x <= 0 || v.x >= 1_700) continue;
        for (const [key, limit] of Object.entries(most) as [keyof typeof most, number][])
          if (Math.abs(v[key] - was[key]) > limit) jolts.push(`${v.id} ${key} at ${s.toFixed(2)}`);
      }
    }
    expect(jolts).toEqual([]);
  });

  test("parked vehicles stand on the room's blocks; the lane is the dock's keep-clear box", () => {
    const garage = roomById("garage");
    for (const v of parkedVehicles(at(0))) expect(isBlocked(garage, { x: v.x, y: v.y - SOLE - 4 }), v.id).toBe(true);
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
    expect(receptionistPose(70, [{ x: 500, y: 340 }], true)).toMatchObject({ facing: "down", typing: false, wave: 0 });
  });

  test("has tea, writes and stretches in turn, one thing at a time, and leaves it at once for a visitor", () => {
    const did = new Set<string>();
    for (let now = 0; now < 56_000; now += 100) {
      const pose = receptionistPose(now, [], false);
      if (pose.act) {
        did.add(pose.act);
        expect(pose).toMatchObject({ typing: false, wave: 0, facing: "down" });
      }
      expect(receptionistPose(now, [{ x: 640, y: 330 }], false, 5_000).act).toBeNull();
    }
    expect([...did].sort()).toEqual(["stretch", "tea", "write"]);
  });

  test("she notices first, waves, then listens, and looks up at someone further off without stopping", () => {
    const visitor = [{ x: 640, y: 330 }];
    expect(receptionistPose(5_000, visitor, false, 100)).toMatchObject({ typing: false, wave: 0 });
    expect(receptionistPose(5_000, visitor, false, 1_000).wave).toBeGreaterThan(0);
    expect(receptionistPose(5_000, visitor, false, 4_000)).toMatchObject({ typing: false, wave: 0 });
    expect(receptionistPose(5_000, visitor, false, 12_000).wave).toBeGreaterThan(0);
    expect(receptionistPose(5_000, [{ x: 420, y: 330 }], false)).toMatchObject({ typing: true, facing: "left" });
    // On the line between two ways of facing she keeps the one she has.
    expect(receptionistPose(5_000, [{ x: 610, y: 330 }], false, 0, "left").facing).toBe("left");
    expect(receptionistPose(5_000, [{ x: 610, y: 330 }], false, 0, "down").facing).toBe("down");
  });
});
