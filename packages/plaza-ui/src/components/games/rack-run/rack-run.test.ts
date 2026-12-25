import {
  buildWarehouse,
  overlap,
  PuzzleDate,
  TRUCK_BODY,
  type RackRunLoad,
  type RackRunMove,
  type RackRunToday,
} from "@plaza/contracts";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { debrief, placeOf } from "./debrief";
import { CARRY } from "./drive";
import { neighbour, spotsOf } from "./floor-spots";
import { createSession, type Answer, type SessionEvent } from "./session";

/** A browser's storage, without a browser. */
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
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
  jobs: [],
  allowed: 5,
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

  function shift(start = day(), { reply = "ok" as Answer, still = false } = {}) {
    const events: SessionEvent["type"][] = [];
    const sent: RackRunMove[] = [];
    const ago: number[] = [];
    const session = createSession({
      today: start,
      send: async (move, since) => {
        sent.push(move);
        if (move.type === "done") ago.push(since());
        return move.type === "send" ? reply : "ok";
      },
      emit: (event) => events.push(event.type),
      still: () => still,
    });
    const seen = { moved: 0, speed: 0, back: false, mast: 0 };
    const play = async (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        const { x, y } = session.truck;
        session.frame(1 / 60);
        seen.moved = Math.max(seen.moved, Math.hypot(session.truck.x - x, session.truck.y - y));
        seen.speed = Math.max(seen.speed, session.truck.v);
        seen.back ||= session.truck.v < -20;
        seen.mast = Math.max(seen.mast, session.truck.mast);
        await Promise.resolve();
      }
    };
    const settle = async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    };
    return { session, sent, ago, events, play, settle, seen };
  }

  test("one job: the truck fetches the pallet, sets it down in its bin and backs out", async () => {
    const s = shift();
    expect(s.session.give("D1", null, "A-02-1")).toBeNull();
    await s.play(20);
    expect(s.sent).toEqual([
      { type: "send", load: "D1", from: null, bin: "A-02-1" },
      { type: "done", load: "D1", ago: 0 },
    ]);
    expect(s.session.bins.get("A-02-1")).toMatchObject({ id: "D1" });
    expect(s.session.waiting).toHaveLength(0);
    expect(s.session).toMatchObject({ carrying: null, doing: null, inside: null, busy: false });
    expect(s.events).toEqual(["queue", "lift", "set", "right"]);
    expect(s.seen.back).toBe(true);
    // Never faster on the screen than it drives: no jumps.
    expect(s.seen.moved).toBeLessThan(s.seen.speed / 60 + 2);
    expect(s.session.warehouse.solids.some((rect) => overlap(s.session.truck, TRUCK_BODY, rect))).toBe(false);
    expect(s.session.truck.v).toBe(0);
  });

  test("planned ahead, one job runs on into the next, and the lot comes from its level", async () => {
    const s = shift();
    s.session.give("O1", "A-02-2", "OUT-1");
    // The bin an order empties can be given away at once.
    expect(s.session.give("D1", null, "A-02-2")).toBeNull();
    expect(s.session.planned().get("A-02-2")).toMatchObject({ id: "D1" });
    await s.play(32);
    expect(s.sent.map((move) => `${move.type} ${move.load}`)).toEqual(["send O1", "send D1", "done O1", "done D1"]);
    expect(s.session.bins.get("OUT-1")).toMatchObject({ id: "O1" });
    expect(s.session.bins.get("A-02-2")).toMatchObject({ id: "D1" });
    expect(s.seen.mast).toBeCloseTo(1 + CARRY, 1);
  });

  test("what cannot be is said in one line and never sent", async () => {
    const s = shift();
    expect(s.session.give("D1", null, "A-02-2")).toBe("A-02-2 is full. Ship order O1 first, then it is free.");
    s.session.give("D1", null, "A-02-1");
    expect(s.session.give("D1", null, "A-02-3")).toBe("D1 is already planned.");
    expect(s.session.give("O1", "A-02-2", "A-02-1")).toBe("A-02-1 is full.");
    await s.play(18);
    expect(s.session.give("D1", null, "A-02-3")).toBe("D1 is already in its place.");
    const tried = day({ mistakes: [{ load: "D1", bin: "A-03-1", why: "bay" }] });
    expect(shift(tried).session.give("D1", null, "A-03-1")).toBe("You already tried A-03-1.");
    expect(s.sent.filter((move) => move.type === "send")).toHaveLength(1);
  });

  test("a wrong place leaves the plan and the truck where they were", async () => {
    const s = shift(day(), { reply: "wrong" });
    const { x, y } = s.session.truck;
    s.session.give("D1", null, "A-03-1");
    await s.play(3);
    expect(s.session).toMatchObject({ busy: false, truck: { x, y } });
    expect(s.session.waiting).toHaveLength(1);
    expect(s.events).toEqual(["wrong"]);
  });

  test("a planned move can be taken back, and takes along the one that needs its bin", async () => {
    const three = day({ loads: [...day().loads, load({ id: "D2", pad: 1, size: '6"', weight: 1000 })] });
    const s = shift(three);
    s.session.give("D2", null, "A-04-1");
    s.session.give("O1", "A-02-2", "OUT-1");
    s.session.give("D1", null, "A-02-2");
    await s.play(1);
    expect(s.session.doing?.load).toBe("D2");
    s.session.undo("D2");
    expect(s.session.doing?.load).toBe("D2");
    s.session.undo("O1");
    expect(s.session.queue).toHaveLength(0);
    await s.play(20);
    expect(s.sent.at(-2)).toEqual({ type: "undo", load: "O1" });
    expect(s.session.waiting.map((pad) => pad.load.id)).toEqual(["D1"]);
  });

  test("a hidden tab catches up at once, with the times the truck would have had", async () => {
    const s = shift();
    s.session.give("O1", "A-02-2", "OUT-1");
    s.session.give("D1", null, "A-02-2");
    await s.settle();
    s.session.tick(1000);
    s.session.tick(61_000);
    await s.settle();
    expect(s.session.busy).toBe(false);
    expect(s.ago).toHaveLength(2);
    expect(s.ago[0]!).toBeGreaterThan(s.ago[1]! + 6000);
    expect(s.ago[1]!).toBeGreaterThan(25_000);
  });

  test("reduced motion: the truck shows up at the next stop, without driving there", async () => {
    const s = shift(day(), { still: true });
    s.session.give("D1", null, "A-02-1");
    await s.play(12);
    expect(s.session.bins.get("A-02-1")).toMatchObject({ id: "D1" });
    expect(s.seen.speed).toBe(0);
    expect(s.session.shown).toBe(1);
  });

  test("a reload goes on with the plan from the server, and with what was on the forks", async () => {
    const jobs = [{ load: "D1", from: null, bin: "A-02-1" }];
    const first = shift();
    first.session.give("D1", null, "A-02-1");
    while (!first.session.carrying) await first.play(0.1);
    const second = shift(day({ status: "playing", jobs }));
    expect(second.session.carrying?.id).toBe("D1");
    await second.play(12);
    expect(second.sent).toEqual([{ type: "done", load: "D1", ago: 0 }]);
    store.set("plaza-rack-run-2027-03-10", "{broken");
    expect(shift(day({ status: "playing", jobs })).session).toMatchObject({
      carrying: null,
      truck: { x: 138, y: 320 },
    });
    // Saved by the version where the player drove.
    store.set("plaza-rack-run-2027-03-10", JSON.stringify({ x: 300, y: 10, h: 0, mast: 0, knocks: 2 }));
    expect(shift().session.truck).toMatchObject({ x: 138, y: 320 });
  });

  test("a load picked up before 2.48 is still on the forks and only needs its place", async () => {
    const s = shift(day({ status: "playing", carrying: "D1", allowed: 3 }));
    expect(s.session.give("O1", "A-02-2", "OUT-1")).toBe("D1 is on the forks. Place it first.");
    s.session.give("D1", null, "A-02-1");
    await s.play(12);
    expect(s.session.bins.get("A-02-1")).toMatchObject({ id: "D1" });
  });
});

describe("the arrow keys", () => {
  const session = createSession({ today: day(), send: async () => "ok", emit: () => undefined });
  const spots = spotsOf(session);
  test("reach every spot from the first, upright or not", () => {
    for (const turned of [false, true]) {
      const seen = new Set([spots[0]!.id]);
      for (const id of seen)
        for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
          const next = neighbour(spots, id, key, turned);
          if (next) seen.add(next.id);
        }
      expect(seen.size).toBe(spots.length);
    }
  });
  test("go the way they point", () => {
    expect(neighbour(spots, "A-03", "ArrowRight", false)?.id).toBe("A-04");
    expect(neighbour(spots, "A-03", "ArrowDown", false)?.id).toBe("B-03");
    expect(neighbour(spots, "A-03", "ArrowDown", true)?.id).toBe("A-04");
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
