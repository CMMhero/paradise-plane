import { isBlocked, LobbyAvatar, roomById, seatOf } from "@plaza/contracts";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { STAFF_HATS } from "./figure-staff";
import { wornOf } from "./figure-worn-art";
import { createLobbyState, takenSeats } from "./lobby-state";
import { GUARD_LOOK } from "./npc-looks";
import { dayOf, resetStaff, STAFF, staffAt, staffIn, type StaffNow } from "./staff";

const T0 = Date.UTC(2026, 11, 29, 3);
const now = (): StaffNow => ({
  x: 0,
  y: 0,
  facing: "down",
  walking: false,
  seated: true,
  act: null,
  into: 0,
  ms: 1,
});
beforeEach(resetStaff);

describe("the staff's day", () => {
  test("they work at the desk, get about and come back, never through anything or in a jump", () => {
    for (const def of STAFF) {
      const room = roomById(def.room);
      const seat = seatOf(room, def.seat)!;
      const day = dayOf(def);
      expect(day.ms, def.id).toBeLessThan(180_000);
      const at = now();
      const was = { x: seat.x, y: seat.y };
      const did = new Set<string>();
      let sat = 0;
      for (let t = 0; t < day.ms * 1.2; t += 50) {
        staffAt(def, t - def.offset, at);
        expect(Math.hypot(at.x - was.x, at.y - was.y), `${def.id} ${t}`).toBeLessThan(4);
        was.x = at.x;
        was.y = at.y;
        if (at.act) did.add(at.act);
        if (at.seated) sat += 1;
        // Off the floor only beside their own chair.
        if (isBlocked(room, at)) expect(Math.hypot(at.x - seat.x, at.y - seat.y), `${def.id} ${t}`).toBeLessThan(46);
      }
      expect(did.size, def.id).toBeGreaterThanOrEqual(5);
      expect((sat * 50) / (day.ms * 1.2), def.id).toBeGreaterThan(0.4);
    }
  });

  test("two browsers agree, and reduced motion keeps them in their chairs", () => {
    for (const def of STAFF) {
      const room = roomById(def.room);
      expect(staffAt(def, T0, now())).toEqual(staffAt(def, T0, now()));
      for (let t = 0; t < 120_000; t += 7_000) {
        const [one] = staffIn({ room, now: T0 + t, reducedMotion: true, people: [] });
        expect(one!.entry.person.seat).toBe(def.seat);
        expect(one!.pair).toBeUndefined();
      }
    }
    expect(staffIn({ room: roomById("cafe"), now: T0, reducedMotion: false, people: [] })).toEqual([]);
  });

  test("they greet somebody who comes up once, turn to them, and greet again on the next visit", () => {
    const def = STAFF[0]!;
    const room = roomById(def.room);
    const seat = seatOf(room, def.seat)!;
    // A moment in the chair.
    let t = T0;
    while (!staffAt(def, t, now()).seated || !staffAt(def, t + 12_000, now()).seated) t += 500;
    const visitor = [{ pos: { x: seat.x + 60, y: seat.y + 80 } }];
    const greets = (from: number, to: number, people: typeof visitor) => {
      let n = 0;
      let on = false;
      for (let at = from; at < to; at += 50) {
        const [one] = staffIn({ room, now: at, reducedMotion: false, people });
        const waving = one!.pair?.gesture === def.greet;
        if (waving && !on) n += 1;
        on = waving;
      }
      return n;
    };
    expect(greets(t, t + 6_000, visitor)).toBe(1);
    expect(greets(t + 6_000, t + 11_000, [])).toBe(0);
    expect(greets(t + 11_000, t + 12_000, visitor)).toBe(1);
  });
});

test("their chairs are nobody else's", () => {
  for (const def of STAFF) {
    const room = roomById(def.room);
    expect(seatOf(room, def.seat)?.staff).toBe(true);
    expect(takenSeats(createLobbyState(room)).has(def.seat)).toBe(true);
  }
});

test("the guard's cap and kit are the staff's: drawn, and in no player's wardrobe", () => {
  const refused = LobbyAvatar.safeParse(GUARD_LOOK).error?.issues.map((issue) => issue.path[0]);
  expect(refused).toEqual(expect.arrayContaining(["hat", "extra"]));
  expect(wornOf(GUARD_LOOK.extra)).not.toBeNull();
  expect(Object.keys(STAFF_HATS)).toContain(GUARD_LOOK.hat);
});
