import { LOBBY_ROOMS, roomById, SIT_RANGE, stepMotion, type MotionStep } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { createControls, intentOf, steerWalk, walkTo, walkToSeat } from "./lobby-canvas";

const hallway = roomById("hallway");

/** Frames of the canvas loop that matter for walking: steer, then walk this frame's intent. */
function run(controls: ReturnType<typeof createControls>, room = hallway, from = { x: 400, y: 200 }, frames = 2000) {
  let pos = from;
  let now = 0;
  for (let i = 0; i < frames && controls.target; i++) {
    steerWalk(controls, room, pos, now);
    const intent = intentOf(controls);
    if (!intent || !("tx" in intent)) break;
    const step: MotionStep = { ms: 16, tx: intent.tx, ty: intent.ty };
    pos = stepMotion(room, pos, step);
    now += 16;
  }
  return pos;
}

describe("tapped walks follow a route", () => {
  test("intent aims at the route's next waypoint, not straight at the goal", () => {
    const controls = createControls();
    walkTo(controls, { x: 920, y: 200 });
    steerWalk(controls, hallway, { x: 400, y: 200 }, 0);
    const intent = intentOf(controls);
    expect(intent && "tx" in intent && intent.ty).toBeGreaterThan(280);
  });

  test("walks round the reception desk to the goal, then stops", () => {
    const controls = createControls();
    walkTo(controls, { x: 920, y: 200 });
    expect(run(controls)).toEqual({ x: 920, y: 200 });
    steerWalk(controls, hallway, { x: 920, y: 200 }, 0);
    expect(controls.target).toBeNull();
    expect(intentOf(controls)).toBeNull();
  });

  test("keys still beat a tapped walk", () => {
    const controls = createControls();
    walkTo(controls, { x: 920, y: 200 });
    steerWalk(controls, hallway, { x: 400, y: 200 }, 0);
    controls.keys.add("arrowleft");
    expect(intentOf(controls)).toMatchObject({ dx: -1 });
  });

  test("a seat across the desk is walked up to as near as it is solid, near enough to be claimed", () => {
    const controls = createControls();
    const seat = hallway.seats.find((s) => s.y > 330 && s.x > 830) ?? hallway.seats[0]!;
    walkToSeat(controls, seat);
    expect(controls.pendingSeat).toBe(seat.id);
    const end = run(controls);
    expect(controls.target).toBeNull();
    expect(Math.hypot(end.x - seat.x, end.y - seat.y)).toBeLessThan(SIT_RANGE - 2);
    expect(controls.pendingSeat).toBe(seat.id);
  });

  test("every seat in the building is claimed at the end of a tapped walk", () => {
    for (const room of LOBBY_ROOMS)
      for (const seat of room.seats) {
        const controls = createControls();
        walkToSeat(controls, seat);
        const { x, y, w, h } = room.spawn;
        run(controls, room, { x: x + w / 2, y: y + h / 2 });
        expect(controls.target, `${room.id} ${seat.id}`).toBeNull();
        expect(controls.pendingSeat, `${room.id} ${seat.id}`).toBe(seat.id);
      }
  });

  test("an unreachable goal ends the walk and drops the seat it was for", () => {
    const walled = { ...hallway, blocks: [...(hallway.blocks ?? []), { x: 1300, y: 0, w: 20, h: 2000 }] };
    const controls = createControls();
    controls.pendingSeat = "nowhere";
    controls.target = { x: 1600, y: 400 };
    const end = run(controls, walled);
    expect(end.x).toBeLessThanOrEqual(1300);
    expect(controls.target).toBeNull();
    expect(controls.pendingSeat).toBeNull();
  });

  test("a target set directly (pets, mini golf) is routed too", () => {
    const controls = createControls();
    controls.target = { x: 920, y: 200 };
    steerWalk(controls, hallway, { x: 400, y: 200 }, 0);
    expect(controls.route?.path.length).toBeGreaterThan(1);
  });
});
