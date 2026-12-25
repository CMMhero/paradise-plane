import {
  DEFAULT_AVATAR,
  forFeet,
  inUseRange,
  isBlocked,
  LOBBY_ROOMS,
  objectKind,
  roomById,
  standingSpot,
  useMs,
  VACUUM_CYCLE_MS,
  VACUUM_DOCKS,
  vacuumAt,
  type LobbyRoomDef,
  type ObjectUse,
  type Point,
  type RoomObject,
  type VacuumState,
} from "@plaza/contracts";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import type { DrawPerson } from "./lobby-draw";
import { detour, goRound } from "./npc-way";
import { petsInRoom, planOf } from "./pets";
import { createSquirrel, SQUIRRELS, squirrelInto } from "./squirrels";
import { dayOf, STAFF } from "./staff";
import { needsSpot, placeOnStations, resetStations, stationNow, useSpot } from "./stations";
import { noteTouch } from "./touch";
import "./world-objects";

/**
 * Nobody's body is ever inside something solid: not while they use a thing, from whatever side they came, not as they
 * walk off in the middle of it, and not on anybody's round through the room. Every room and object is walked through
 * here, so a new one cannot break it unseen.
 */

const STEP = 33;
const T0 = 1_000_000_000_000;
type Who = Point & { sub: string; walking?: boolean };

const person = (who: Who, object: RoomObject): DrawPerson => {
  const status = object.kind === "exercise" ? "workout" : object.kind === "play" ? "playing" : null;
  return {
    entry: {
      person: {
        sub: who.sub,
        avatar: DEFAULT_AVATAR,
        seat: null,
        status: status && { kind: status, until: new Date(9e12).toISOString() },
      },
      typing: null,
    },
    pos: { x: who.x, y: who.y },
    isYou: false,
    walking: who.walking ?? false,
    facing: "up",
  } as unknown as DrawPerson;
};

/** `whos` all use `object` at 0; `each` sees where they are drawn. */
function use(
  room: LobbyRoomDef,
  object: RoomObject,
  whos: (ms: number) => Who[],
  ms: number,
  each: (people: DrawPerson[], at: number) => void,
) {
  resetStations();
  const { mode, choices, states } = objectKind(object.kind);
  const choice = choices?.[0]?.id ?? states?.[0];
  const uses = new Map<string, ObjectUse>();
  for (let at = -STEP; at < ms; at += STEP) {
    const now = T0 + at;
    const people = whos(at).map((who) => person(who, object));
    if (at === 0) {
      if (mode === "server") uses.set(object.id, { by: "a", until: now + useMs(object.kind, choice), choice });
      for (const { entry } of people) noteTouch(entry.person.sub, object, now, "seed");
    }
    placeOnStations(people, { room, objects: uses, now, clock: now, dtMs: STEP, reducedMotion: false });
    each(people, at);
  }
}

/** The block `p` is well inside of, unless `from` is in it too. */
const inside = (room: LobbyRoomDef, p: Point, from?: Point) =>
  room.blocks!.find((b) => {
    const has = (q: Point, by: number) =>
      q.x > b.x + by && q.x < b.x + b.w - by && q.y > b.y + by && q.y < b.y + b.h - by;
    return has(p, 1) && !(from && has(from, 0));
  });
const where = (p: Point) => `${Math.round(p.x)},${Math.round(p.y)}`;

/** The places somebody can use `object` from: its spots, and round about its stand. */
function placesFor(room: LobbyRoomDef, object: RoomObject): Point[] {
  if (object.spots || object.kind === "exercise") return [...(object.spots ?? [object.stand])];
  const { x, y } = object.stand;
  const around = [
    [0, 0],
    [-44, 0],
    [44, 0],
    [0, -44],
    [0, 44],
    [-30, -30],
    [30, -30],
    [30, 30],
  ].map(([dx, dy]) => ({ x: x + dx!, y: y + dy! }));
  return around.filter((p) => {
    const spot = standingSpot(room, p);
    return inUseRange(object, p) && spot.x === p.x && spot.y === p.y;
  });
}
beforeEach(() => resetStations());

describe("using a thing", () => {
  for (const room of LOBBY_ROOMS)
    test(`${room.name}: nobody is drawn in or on anything, nor in the wall`, () => {
      const wrong = new Set<string>();
      for (const object of room.objects) {
        for (const from of placesFor(room, object))
          use(
            room,
            object,
            () => [{ sub: "a", ...from }],
            1_000,
            ([one]) => {
              const { x, y } = one!.pos;
              const { minY, maxY, minX, maxX } = room.walk;
              const out = x < minX - 1 || x > maxX + 1 || y < minY - 1 || y > maxY + 1;
              // On a bench or a stool they are where it is.
              const onto = one!.station?.def.onto === true;
              if (out || (!onto && inside(room, one!.pos, from)))
                wrong.add(`${object.id} from ${where(from)} at ${where(one!.pos)}`);
            },
          );
      }
      expect([...wrong]).toEqual([]);
    });

  test("walking off in the middle goes on from there, without a jump, and nothing pulls them back", () => {
    for (const [id, name] of [
      ["cafe", "piggy"],
      ["gym", "water"],
      ["pantry", "coffee"],
      ["pantry", "sink"],
      ["lounge", "jukebox"],
    ] as const) {
      const room = roomById(id);
      const object = room.objects.find((one) => one.id === name)!;
      const from = object.stand;
      let last: Point | null = null;
      let most = 0;
      // Down and away for half a second from 600 ms on, and there they stop.
      const at = (ms: number): Who => {
        const gone = Math.min(12, Math.max(0, Math.floor((ms - 600) / STEP)));
        return { sub: "a", x: from.x, y: Math.min(room.walk.maxY, from.y + gone * 5), walking: gone > 0 && gone < 12 };
      };
      use(
        room,
        object,
        (ms) => [at(ms)],
        2_400,
        ([one], ms) => {
          if (last && ms > 600) most = Math.max(most, Math.hypot(one!.pos.x - last.x, one!.pos.y - last.y));
          last = one!.pos;
        },
      );
      // Their own walk and the step back at once: a run, no jump.
      expect(most, name).toBeLessThan(24);
      expect(last, name).toEqual({ x: from.x, y: at(9_999).y });
      expect(stationNow("a"), name).toBeNull();
    }
  });

  test("two at one thing stand side by side, whoever is drawn first", () => {
    for (const [id, name] of [
      ["cafe", "piggy"],
      ["gym", "water"],
      ["hallway", "phone"],
    ] as const) {
      const room = roomById(id);
      const object = room.objects.find((one) => one.id === name)!;
      const { x, y } = object.stand;
      const ends = [
        ["a", "b"],
        ["b", "a"],
      ].map((order) => {
        const spots: Record<string, Point> = {};
        use(
          room,
          object,
          () => order.map((sub) => ({ sub, x, y })),
          1_200,
          (people) => {
            for (const one of people) spots[one.entry.person.sub] = one.pos;
          },
        );
        return spots;
      });
      expect(Math.abs(ends[0]!.a!.x - ends[0]!.b!.x), name).toBeGreaterThan(26);
      expect(ends[0], name).toEqual(ends[1]);
    }
  });
});

describe("walking up to a thing", () => {
  test("somebody at it already: beside them, on free floor and in reach", () => {
    let beside = 0;
    for (const room of LOBBY_ROOMS)
      for (const object of room.objects) {
        const spot = useSpot(object, room.spawn, [object.stand], room);
        if (object.spots || needsSpot(object)) continue;
        expect(inUseRange(object, spot), `${room.id} ${object.id}`).toBe(true);
        expect(isBlocked(room, spot), `${room.id} ${object.id}`).toBe(false);
        if (spot !== object.stand) beside += 1;
      }
    expect(beside).toBeGreaterThan(100);
  });

  test("somebody drawn up at it, off their place, still counts as standing there", () => {
    const room = roomById("gym");
    const object = room.objects.find((one) => one.id === "water")!;
    let seen: Point = object.stand;
    use(
      room,
      object,
      () => [{ sub: "a", ...object.stand }],
      900,
      ([one]) => (seen = one!.pos),
    );
    expect(Math.hypot(seen.x - object.stand.x, seen.y - object.stand.y)).toBeGreaterThan(30);
    expect(useSpot(object, room.spawn, [seen], room)).not.toEqual(object.stand);
    // The one at it stays where they are.
    expect(useSpot(object, object.stand, [], room)).toEqual(object.stand);
  });
});

describe("whoever lives here", () => {
  test("the staff walk round everything", () => {
    for (const def of STAFF) {
      const room = roomById(def.room);
      const seat = room.seats.find((one) => one.id === def.seat)!;
      for (const part of dayOf(def).parts) {
        if (part.kind === "sit") continue;
        const [a, b] = part.kind === "walk" ? [part.a, part.b] : [part.at, part.at];
        for (let i = 0; i <= 40; i++) {
          const p = { x: a.x + ((b.x - a.x) * i) / 40, y: a.y + ((b.y - a.y) * i) / 40 };
          expect(inside(room, p, seat), `${def.id} ${where(p)}`).toBeUndefined();
        }
      }
    }
  });

  test("the cats and dogs keep their paws off the furniture, but for the seat they sleep on", () => {
    const wrong = new Set<string>();
    for (const room of LOBBY_ROOMS)
      for (const pet of petsInRoom(room.id))
        for (let k = 1_000; k < 1_120; k++) {
          const { legs, start, end } = planOf(pet, k);
          const floor = forFeet(room);
          for (const { points } of legs)
            points.forEach((a, i) => {
              const b = points[i + 1] ?? a;
              for (let n = 0; n <= 20; n++) {
                const p = { x: a.x + ((b.x - a.x) * n) / 20, y: a.y + ((b.y - a.y) * n) / 20 };
                if (inside(floor, p, start) && inside(floor, p, end)) wrong.add(`${pet.id} ${where(p)}`);
              }
            });
        }
    expect([...wrong]).toEqual([]);
  });

  test("the robots and the squirrels as well", () => {
    const out = {} as VacuumState;
    for (const id of Object.keys(VACUUM_DOCKS)) {
      const room = LOBBY_ROOMS.find((one) => one.id === id)!;
      for (let t = 0; t < VACUUM_CYCLE_MS * 3; t += 250) {
        vacuumAt(room, t, {}, out);
        expect(isBlocked(forFeet(room), out), `${id} ${where(out)}`).toBe(false);
      }
    }
    const garden = forFeet(roomById("garden"));
    const one = createSquirrel();
    for (let i = 0; i < SQUIRRELS.length; i++)
      for (let t = 0; t < 72_000; t += 60) {
        squirrelInto(i, T0 + t, one);
        expect(inside(garden, one), `squirrel ${i} ${where(one)}`).toBeUndefined();
      }
  });

  test("goes round somebody standing in the way, smoothly, and is back on it afterwards", () => {
    const room = roomById("warehouse");
    for (const [y, people] of [
      [400, [{ x: 600, y: 402 }]],
      // Along the lower racks' feet: only one side is open.
      [328, [{ x: 600, y: 330 }]],
    ] as const) {
      const way = detour();
      const out = { x: 0, y: 0 };
      let near = Infinity;
      let jump = 0;
      let last: Point | null = null;
      for (let x = 400; x < 820; x += 2) {
        goRound(way, room, { x, y }, people, 34, 2 / 62, out);
        near = Math.min(near, Math.hypot(out.x - people[0].x, out.y - people[0].y));
        if (last) jump = Math.max(jump, Math.hypot(out.x - last.x, out.y - last.y));
        last = { ...out };
        expect(inside(room, out)).toBeUndefined();
      }
      expect(near).toBeGreaterThan(26);
      expect(jump).toBeLessThan(5);
      expect(Math.abs(last!.y - y)).toBeLessThan(1);
    }
  });
});
