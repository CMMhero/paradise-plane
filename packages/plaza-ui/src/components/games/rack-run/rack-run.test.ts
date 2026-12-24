import {
  buildWarehouse,
  dockPose,
  overlap,
  PuzzleDate,
  TRUCK_BODY,
  TRUCK_SPEED,
  type RackRunLoad,
  type RackRunMove,
  type RackRunToday,
} from "@plaza/contracts";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { debrief, placeOf } from "./debrief";
import { KNOCK_SPEED, newTruck, STEP_S, stepTruck, stickControls, topSpeed, wrap, type Controls } from "./drive";
import { createSession, type Answer, type SessionEvent } from "./session";

/** A browser's storage, without a browser. */
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
});

const IDLE: Controls = { throttle: 0, steer: 0 };
const run = (truck: ReturnType<typeof newTruck>, controls: Controls, seconds: number, solids = NOTHING) => {
  let hit = 0;
  for (let t = 0; t < seconds; t += STEP_S) hit = Math.max(hit, stepTruck(truck, controls, solids, "none"));
  return hit;
};
const NOTHING: { x: number; y: number; w: number; h: number }[] = [];

describe("driving", () => {
  test("gathers speed, coasts to a stop and brakes harder than it coasts", () => {
    const truck = newTruck({ x: 0, y: 0, h: 0 });
    run(truck, { throttle: 1, steer: 0 }, 2);
    expect(truck.v).toBeCloseTo(TRUCK_SPEED);
    const braking = { ...truck };
    run(truck, IDLE, 0.3);
    run(braking, { throttle: -1, steer: 0 }, 0.3);
    expect(truck.v).toBeGreaterThan(braking.v);
    run(truck, IDLE, 2);
    expect(truck.v).toBe(0);
  });

  test("steers with the rear wheels: the front turns in while the tail swings out", () => {
    const truck = newTruck({ x: 0, y: 0, h: 0 });
    const tail = () => truck.y - Math.sin(truck.h) * 54;
    run(truck, { throttle: 0.4, steer: 1 }, 0.5);
    expect(truck.h).toBeGreaterThan(0.1);
    expect(tail()).toBeLessThan(-3);
  });

  test("backing up with the wheel to the right turns the other way", () => {
    const truck = newTruck({ x: 0, y: 0, h: 0 });
    run(truck, { throttle: -1, steer: 1 }, 0.6);
    expect(truck.h).toBeLessThan(-0.1);
  });

  test("crawls with the forks up", () => {
    const truck = newTruck({ x: 0, y: 0, h: 0 });
    truck.mast = 2;
    expect(topSpeed(truck, true)).toBeLessThan(TRUCK_SPEED / 2);
  });

  test("stops at a wall, never inside it, and only a fast hit is a knock", () => {
    const wall = [{ x: 100, y: -100, w: 50, h: 200 }];
    const fast = newTruck({ x: 0, y: 0, h: 0 });
    expect(run(fast, { throttle: 1, steer: 0 }, 2, wall)).toBeGreaterThan(KNOCK_SPEED);
    expect(Math.abs(overlap(fast, TRUCK_BODY, wall[0]!)?.x ?? 0)).toBeLessThan(1);
    const slow = newTruck({ x: 70, y: 0, h: 0 });
    expect(run(slow, { throttle: 0.2, steer: 0 }, 2, wall)).toBeLessThan(KNOCK_SPEED);
  });

  test("slides along a rack it touches at an angle", () => {
    const rack = [{ x: -500, y: 40, w: 2000, h: 50 }];
    const truck = newTruck({ x: 0, y: 0, h: 0.35 });
    run(truck, { throttle: 1, steer: 0 }, 2, rack);
    expect(truck.x).toBeGreaterThan(60);
    expect(
      rack.every((rect) => Math.hypot(...Object.values(overlap(truck, TRUCK_BODY, rect) ?? { x: 0, y: 0 })) < 0.5),
    ).toBe(true);
  });

  test("the stick turns the truck to where it points, and backs up when that is behind", () => {
    for (const angle of [-3, -2, -1, 0, 1, 2, 3]) {
      const truck = newTruck({ x: 0, y: 0, h: 0 });
      let reversing = false;
      for (let t = 0; t < 4; t += STEP_S) {
        const wish = stickControls(truck.h, angle, 1, reversing);
        reversing = wish.reversing;
        stepTruck(truck, wish, NOTHING, "none");
      }
      expect(Math.abs(wrap(Math.atan2(truck.y, truck.x) - angle)), `stick at ${angle}`).toBeLessThan(0.5);
    }
  });
});

const goods = { kind: "flange", material: "carbon", grade: "A105 carbon steel", rating: "Class 150" } as const;
const load = (over: Partial<RackRunLoad>): RackRunLoad => ({
  ...goods,
  name: "Weld neck flange",
  size: '3"',
  id: "D1",
  dir: "in",
  weight: 1200,
  hold: null,
  slip: null,
  pad: 0,
  placed: null,
  answer: null,
  lesson: null,
  ...over,
});
const day = (over: Partial<RackRunToday> = {}): RackRunToday => ({
  game: "rack-run",
  date: PuzzleDate.parse("2027-03-10"),
  number: 100,
  status: "new",
  share: null,
  won_label: null,
  floor: { flip: false, gap: null, columns: 0 },
  signs: {
    racks: ["Carbon flanges", "Carbon fittings", "Carbon valves", "Stainless"],
    bays: ['2"', '3"', '4"', '6"', '8"', '10"'],
    slots: ['2"', '4"', '6"', '8"'],
  },
  limits: { heavy: 900, light: 400 },
  loads: [load({}), load({ id: "O1", dir: "out", pad: null, weight: null, name: "Blind flange" })],
  stock: [{ ...goods, name: "Blind flange", size: '3"', bin: "A-02-2", weight: 600, lot: "2026-02-01" }],
  carrying: null,
  max_mistakes: 3,
  mistakes: [],
  knocks: 0,
  par: 60,
  started_at: null,
  seconds: null,
  plan: null,
  ...over,
});

describe("a shift", () => {
  beforeEach(() => store.clear());

  function shift(start: RackRunToday, reply: (move: RackRunMove) => { answer: Answer; today: RackRunToday | null }) {
    const events: SessionEvent["type"][] = [];
    const said: string[] = [];
    const send = vi.fn(async (move: RackRunMove) => reply(move));
    const session = createSession({
      today: start,
      send,
      say: (text) => said.push(text),
      emit: (e) => events.push(e.type),
    });
    const wait = async (seconds: number, controls = IDLE) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        session.frame(1 / 60, controls);
        await Promise.resolve();
      }
    };
    const stand = (stop: Parameters<typeof dockPose>[0], back: number) =>
      Object.assign(session.truck, dockPose(stop, back), { v: 0 });
    return { session, send, events, said, wait, stand };
  }

  test("picks a delivery up, carries it and puts it in the bin and level the forks are at", async () => {
    const start = day();
    const carrying = day({ status: "playing", carrying: "D1" });
    const placed = day({ status: "playing", loads: [load({ placed: "A-02-1" }), start.loads[1]!] });
    const s = shift(start, (move) => ({ answer: "ok", today: move.type === "place" ? placed : carrying }));
    s.session.act();
    expect(s.said).toEqual(["Drive the forks up to a load"]);
    s.stand(s.session.waiting[0]!, 40);
    await s.wait(0.1);
    expect(s.session.hud).toMatchObject({ ready: true, action: "Pick up", look: "D1" });
    s.session.act();
    await s.wait(3);
    expect(s.session.carrying?.id).toBe("D1");
    const bay = buildWarehouse(start.floor).bays.find((entry) => entry.code === "A-02")!;
    s.stand(bay, 60);
    await s.wait(0.1);
    expect(s.session.hud.action).toBe("Put in A-02-1");
    s.session.act();
    await s.wait(3);
    expect(s.send.mock.calls.map(([move]) => move)).toEqual([
      { type: "pick", load: "D1" },
      { type: "place", load: "D1", bin: "A-02-1", knocks: 0 },
    ]);
    expect(s.session.carrying).toBeNull();
    expect(s.session.bins.get("A-02-1")).toMatchObject({ id: "D1" });
    expect(s.events).toContain("right");
    expect(s.session.op).toBeNull();
  });

  test("a wrong bin leaves the load on the forks, clear of the rack; a full one is never sent", async () => {
    const carrying = day({ status: "playing", carrying: "D1" });
    const wrong = { ...carrying, mistakes: [{ load: "D1", bin: "A-02-3", why: "level" as const }] };
    const s = shift(carrying, () => ({ answer: "wrong", today: wrong }));
    const bay = s.session.warehouse.bays.find((entry) => entry.code === "A-02")!;
    s.stand(bay, 60);
    s.session.level(2);
    await s.wait(1);
    s.session.act();
    expect(s.said).toEqual(["A-02-2 is full"]);
    s.session.level(3);
    await s.wait(1);
    s.session.act();
    await s.wait(3);
    expect(s.session.carrying?.id).toBe("D1");
    expect(s.session.op).toBeNull();
    await s.wait(0.5);
    s.session.act();
    expect(s.said.at(-1)).toBe("Already tried A-02-3");
    expect(s.send).toHaveBeenCalledTimes(1);
  });

  test("takes an ordered pallet from its bin and leaves the rest of the stock alone", async () => {
    const start = day();
    const s = shift(start, () => ({ answer: "ok", today: day({ status: "playing", carrying: "O1", stock: [] }) }));
    const bay = s.session.warehouse.bays.find((entry) => entry.code === "A-02")!;
    s.stand(bay, 50);
    s.session.level(2);
    await s.wait(1);
    expect(s.session.hud.action).toBe("Take from A-02-2");
    s.session.act();
    await s.wait(3);
    expect(s.send).toHaveBeenCalledWith({ type: "take", bin: "A-02-2" });
    expect(s.session.carrying?.id).toBe("O1");
    expect(s.session.bins.has("A-02-2")).toBe(false);
  });

  test("a reload puts the truck back where it was, with what the server says it carries", async () => {
    const carrying = day({ status: "playing", carrying: "D1" });
    const reply = () => ({ answer: "ok" as const, today: null });
    const first = shift(carrying, reply);
    Object.assign(first.session.truck, { x: 400, y: 160, h: 0, v: 0 });
    await first.wait(0.6);
    const second = shift(carrying, reply);
    expect(second.session.truck).toMatchObject({ x: 400, y: 160, h: 0 });
    expect(second.session.carrying?.id).toBe("D1");
    localStorage.setItem("plaza-rack-run-2027-03-10", JSON.stringify({ x: 300, y: 10, h: 0, mast: 0, knocks: 2 }));
    const inside = shift(carrying, reply);
    expect(inside.session.warehouse.solids.some((rect) => overlap(inside.session.truck, TRUCK_BODY, rect))).toBe(false);
    expect(inside.session.hud.knocks).toBe(2);
    localStorage.setItem("plaza-rack-run-2027-03-10", "{broken");
    expect(shift(carrying, reply).session.truck).toMatchObject({ x: 150, y: 320 });
  });
});

describe("the end screen", () => {
  const done = day({
    status: "won",
    seconds: 80,
    loads: [load({ placed: "A-02-1", answer: "A-02-1", lesson: "level" })],
    plan: { best: ["D1"], extra_s: 0 },
  });
  test("says what was right, what was wrong and why", () => {
    expect(debrief(done)).toMatch(/^1 of 1 load right first time\./);
    const slip = { ...done, mistakes: [{ load: "D1", bin: "A-02-3", why: "level" as const }] };
    expect(debrief(slip)).toBe(
      '0 of 1 load right first time. 3" weld neck flange Class 150 did not belong in A-02-3. Heavy goods go low: the rack stays stable, the upper beams are not overloaded and the truck does not tip.',
    );
    expect(debrief({ ...done, plan: { best: ["O1", "D1"], extra_s: 12 } })).toContain("saves about 12 seconds: O1, D1");
  });
  test("explains each bin by its rules", () => {
    const text = placeOf(done.loads[0]!, done, buildWarehouse(done.floor));
    expect(text).toMatch(/^A-02-1: Rack A is carbon flanges, 3" is bay 02, 1200 kg is over 900, so level 1\./);
  });
});
