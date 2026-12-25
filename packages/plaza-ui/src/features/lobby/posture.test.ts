import { describe, expect, test } from "vite-plus/test";
import { isBlocked, LOBBY_ROOMS, WALK_SPEED, type LobbyPerson } from "@plaza/contracts";
import { animateFigure, animInput, bodyShift, type RestSpot } from "./figure-anim";
import { applyEvent, createLobbyState, guessSeat, GUESS_MS, settleSeat } from "./lobby-state";
import { lainAt, RISE_MS } from "./posture";
import { besideSeat } from "./seat-way";

const BED: RestSpot = { x: 100, y: 200, kind: "bed", index: 0, side: 1 };
type Shot = { t: number; x: number; y: number; sit: number; lie: number; up: number; stride: number };

/** Someone on a seat until `leave`, walking right at full speed from then on (or staying put). */
function rise(fps: number, kind: "seat" | "bed", walks: boolean, back = Infinity): Shot[] {
  const key = `rise-${Math.random()}`;
  const dt = 1000 / fps;
  const out: Shot[] = [];
  for (let t = -100; t < 1_600; t += dt) {
    const on = t < 0 || t >= back;
    const input = animInput(100 + (walks && t > 0 ? (WALK_SPEED * t) / 1000 : 0), 200, t + 1_000, dt, false);
    input.seated = on && kind === "seat";
    input.rest = on && kind === "bed" ? BED : null;
    input.seat = on ? "a" : null;
    input.walking = walks && t > 0;
    const a = animateFigure(key, input);
    const lain = a.out ? 0 : lainAt("bed", a.up, a.side).x;
    out.push({ t, x: a.x + lain, y: a.y, sit: a.pose.sit, lie: a.lie, up: a.up, stride: a.pose.stride });
  }
  return out;
}

describe("getting up", () => {
  for (const fps of [30, 60, 120])
    for (const kind of ["seat", "bed"] as const) {
      test(`${kind} at ${fps} fps: moves in the first frame, on their feet in time, no jump between frames`, () => {
        const shots = rise(fps, kind, true);
        const first = shots.find((s) => s.t >= 0)!;
        expect(first.up).toBeGreaterThan(0);
        const stood = shots.find((s) => s.up >= 1)!;
        expect(stood.t).toBeLessThan(RISE_MS[kind] + 60);
        // The first step comes before they are quite up, and they walk by then.
        expect(shots.find((s) => s.t >= 0 && s.stride > 0.02)!.t).toBeLessThan(kind === "seat" ? 170 : 330);
        const step = WALK_SPEED / fps;
        for (let i = 1; i < shots.length; i++) {
          const [a, b] = [shots[i - 1]!, shots[i]!];
          // Never back, never much faster than a walk.
          expect(b.x - a.x).toBeGreaterThan(-0.3);
          expect(b.x - a.x).toBeLessThan(step * 1.5);
          expect(Math.abs(b.sit - a.sit)).toBeLessThan(0.36 * (60 / fps));
        }
        const last = shots.at(-1)!;
        expect(last.x).toBeCloseTo(100 + (WALK_SPEED * last.t) / 1000, -0.5);
      });
    }

  test("out of bed and one step aside: over the edge and on, never back into the bed", () => {
    const key = `aside-${Math.random()}`;
    let last = -Infinity;
    for (let t = -100; t < 1_500; t += 16) {
      const input = animInput(100 + Math.min(50, Math.max(0, (WALK_SPEED * t) / 1000)), 200, t + 1_000, 16, false);
      input.rest = t < 0 ? BED : null;
      input.seat = t < 0 ? "a" : null;
      input.walking = t > 0 && t < 214;
      const a = animateFigure(key, input);
      const x = a.x + (a.out ? 0 : lainAt("bed", a.up, a.side).x);
      // The name tag hangs over the body, all the way.
      expect(input.x + bodyShift(key).x, `tag at ${t}`).toBeCloseTo(x, 5);
      expect(x - last, `at ${t}`).toBeGreaterThan(-1);
      if (last > -Infinity) expect(x - last, `at ${t}`).toBeLessThan(6.5);
      last = x;
    }
    expect(last).toBeCloseTo(150, 0);
  });

  test("into a bed or hammock and out again: the body and its tag never jump", () => {
    for (const kind of ["bed", "hammock"] as const) {
      const key = `inout-${Math.random()}`;
      const rest: RestSpot = { ...BED, kind };
      let last: { x: number; y: number } | null = null;
      for (let t = 0; t < 2_400; t += 16) {
        const input = animInput(100, 200, t + 1_000, 16, false);
        const on = t > 100 && t < 1_300;
        input.rest = on ? rest : null;
        input.seat = on ? "a" : null;
        const a = animateFigure(key, input);
        const at = { x: a.bodyX, y: a.bodyY };
        if (last) expect(Math.hypot(at.x - last.x, at.y - last.y), `${kind} at ${t}`).toBeLessThan(7);
        expect(bodyShift(key).x).toBeCloseTo(at.x - 100, 5);
        last = at;
      }
    }
  });

  test("the same time at 30 and 120 fps", () => {
    const at = (fps: number) => rise(fps, "seat", false).find((s) => s.up >= 1)!.t;
    expect(Math.abs(at(30) - at(120))).toBeLessThan(40);
  });

  test("sitting down again half way turns round from where the body is", () => {
    const shots = rise(60, "seat", false, 120);
    let last = shots[0]!;
    let highest = 0;
    for (const s of shots) {
      expect(Math.abs(s.up - last.up)).toBeLessThan(0.12);
      highest = Math.max(highest, s.up);
      last = s;
    }
    expect(highest).toBeLessThan(0.8);
    expect(last.sit).toBe(1);
  });
});

describe("the floor beside a seat", () => {
  test("every seat of every room has a free spot near it, off every other seat", () => {
    for (const room of LOBBY_ROOMS)
      for (const seat of room.seats) {
        const at = besideSeat(room, seat);
        const d = Math.hypot(at.x - seat.x, at.y - seat.y);
        expect(isBlocked(room, at), `${room.id} ${seat.id}`).toBe(false);
        expect(d, `${room.id} ${seat.id}`).toBeGreaterThan(seat.kind === "sofa" ? 4 : 18);
        expect(d, `${room.id} ${seat.id}`).toBeLessThan(75);
      }
  });
});

describe("your own seat, shown before the server says so", () => {
  const room = LOBBY_ROOMS.find((one) => one.id === "pantry")!;
  const seat = room.seats[0]!;
  const me = (over: Partial<LobbyPerson>) =>
    ({ sub: "me", name: "Me", x: seat.x, y: seat.y, facing: "down", seat: null, bubble: null, ...over }) as LobbyPerson;
  const start = (person: LobbyPerson) => {
    const state = createLobbyState(room);
    applyEvent(state, { kind: "snapshot", you: "me", people: [person], muted_until: null } as never, 0);
    return state;
  };
  const seatNow = (state: ReturnType<typeof start>) => state.people.get("me")!.person.seat;

  test("up at once; late news of the old seat does not pull you back", () => {
    const state = start(me({ seat: seat.id }));
    guessSeat(state, null, 100);
    expect(seatNow(state)).toBeNull();
    applyEvent(state, { kind: "update", person: me({ seat: seat.id, idle: true }) }, 300);
    expect(seatNow(state)).toBeNull();
    applyEvent(state, { kind: "update", person: me({}) }, 420);
    settleSeat(state, 100 + GUESS_MS);
    expect(seatNow(state)).toBeNull();
  });

  test("the server never agreed: its word stands in the end", () => {
    const state = start(me({ seat: seat.id }));
    guessSeat(state, null, 100);
    settleSeat(state, 100 + GUESS_MS);
    expect(seatNow(state)).toBe(seat.id);
  });

  test("someone was quicker: up again at once", () => {
    const state = start(me({}));
    guessSeat(state, seat.id, 100);
    expect(seatNow(state)).toBe(seat.id);
    applyEvent(state, { kind: "seat_taken", seat: seat.id }, 200);
    expect(seatNow(state)).toBeNull();
  });
});
