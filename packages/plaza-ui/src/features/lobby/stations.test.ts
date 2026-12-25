import {
  DEFAULT_AVATAR,
  LOBBY_ROOMS,
  inUseRange,
  roomById,
  type LobbyRoomDef,
  type ObjectUse,
  type RoomObject,
} from "@plaza/contracts";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { BELT_PER_STRIDE, grind, press, punch, runningFoot, stroke } from "./gym-props";
import { ARM_REACH, drawFigure, drawnHands, restPose, SHOULDER_X, withinReach } from "./figure-draw";
import type { DrawPerson } from "./lobby-draw";
import { clearJumps, startJump } from "./jump";
import { heardPanelStation, keyX, notesOf, packNotes, resetPanelStations, unpackNotes } from "./panel-stations";
import { FAR_KEYS } from "./prop-desk";
import { deskEdge } from "./room-art";
import { PRAYER, prayerAt, PRAYER_S } from "./seat-stations";
import {
  needsSpot,
  placeOnStations,
  resetStations,
  stationNow,
  stationOf,
  stepAside,
  takenByOther,
  toRoom,
  useSpot,
} from "./stations";
import { foosBall, paddleAt, rallyBall, rodX } from "./table-stations";
import { noteTouch, touchUses } from "./touch";
import "./world-objects";

const gym = roomById("gym");
const lounge = roomById("lounge");
const T0 = 1_000_000;
const STEP = 1000 / 60;

type Who = {
  sub: string;
  x: number;
  y: number;
  walking?: boolean;
  status?: "workout" | "playing" | null;
  seat?: string;
};

/** A person as the canvas draws them; `who` is read again each frame. */
const person = (who: Who): DrawPerson =>
  ({
    entry: {
      person: {
        sub: who.sub,
        avatar: DEFAULT_AVATAR,
        seat: who.seat ?? null,
        status: who.status ? { kind: who.status, until: new Date(9e12).toISOString() } : null,
      },
      typing: null,
    },
    pos: { x: who.x, y: who.y },
    isYou: false,
    walking: who.walking ?? false,
    facing: "up",
  }) as unknown as DrawPerson;

function frames(
  room: LobbyRoomDef,
  whos: (ms: number) => Who[],
  ms: number,
  each: (people: DrawPerson[], ms: number) => void = () => {},
  options: { objects?: Map<string, ObjectUse>; from?: number; reduced?: boolean } = {},
) {
  let last: DrawPerson[] = [];
  for (let at = options.from ?? 0; at < (options.from ?? 0) + ms; at += STEP) {
    last = whos(at).map(person);
    const now = T0 + at;
    placeOnStations(last, {
      room,
      objects: options.objects,
      now,
      clock: now,
      dtMs: STEP,
      reducedMotion: options.reduced ?? false,
    });
    each(last, at);
  }
  return last;
}

const machines = gym.objects.filter((object) => object.kind === "exercise");
const machine = (bind: string): RoomObject => machines.find((object) => object.bind === bind)!;

beforeEach(() => {
  resetStations();
  resetPanelStations();
  clearJumps();
});

describe("placement", () => {
  test("every machine and table in the building has a station, and its spots are in use range", () => {
    for (const room of LOBBY_ROOMS)
      for (const object of room.objects) {
        if (object.kind !== "exercise" && object.kind !== "play") continue;
        expect(stationOf(object), `${room.id} ${object.id}`).not.toBeNull();
        for (const spot of [object.stand, ...(object.spots ?? [])]) {
          expect(inUseRange(object, spot), object.id).toBe(true);
          expect(spot.y).toBeLessThanOrEqual(room.walk.maxY);
          expect(spot.y).toBeGreaterThanOrEqual(room.walk.minY);
        }
      }
  });

  test("getting on, working and walking off never pops, on any machine", () => {
    for (const object of machines) {
      resetStations();
      let prev: { x: number; y: number; hx: number; hy: number; lift: number } | null = null;
      frames(
        gym,
        (ms) => {
          const off = ms > 5_000;
          const y = object.stand.y + (off ? (ms - 5_000) * 0.16 : 0);
          return [{ sub: "a", x: object.stand.x, y, walking: off, status: ms > 200 ? "workout" : null }];
        },
        6_000,
        ([a], ms) => {
          const s = a!.station;
          const at = {
            x: a!.pos.x,
            y: a!.pos.y,
            lift: s?.pose.lift ?? 0,
            hx: s?.pose.rx ?? 0,
            hy: s ? s.pose.ry * s.pose.hold : 0,
          };
          if (prev) {
            expect(Math.hypot(at.x - prev.x, at.y - prev.y), `${object.id} at ${ms}`).toBeLessThan(9);
            expect(Math.abs(at.lift - prev.lift), `${object.id} lift at ${ms}`).toBeLessThan(5);
          }
          prev = at;
        },
      );
      expect(stationNow("a"), object.id).toBeNull();
    }
  });

  test("someone already on it when you walk in is simply there; someone who starts now gets on", () => {
    const { stand } = machine("bike");
    let first = -1;
    frames(
      gym,
      () => [{ sub: "a", ...stand, status: "workout" }],
      20,
      () => (first = stationNow("a")!.k),
    );
    expect(first).toBe(1);
    resetStations();
    frames(gym, (ms) => [{ sub: "a", ...stand, status: ms > 50 ? "workout" : null }], 120);
    expect(stationNow("a")!.k).toBeLessThan(0.5);
  });

  test("one person per machine, by who the server says is using it", () => {
    const object = machine("treadmill");
    const objects = new Map([[object.id, { by: "b", until: T0 + 60_000 }]]);
    const people = () => ["a", "b"].map((sub) => ({ sub, ...object.stand, status: "workout" as const }));
    frames(gym, people, 900, undefined, { objects });
    expect(stationNow("a")).toBeNull();
    expect(stationNow("b")?.object.id).toBe(object.id);
    expect(takenByOther(object, objects.get(object.id), "a", T0)).toBe(true);
    // The one in the way is sent off it, clear of the user.
    const aside = stepAside(gym, object.stand, "a", objects, T0)!;
    expect(Math.hypot(aside.x - object.stand.x, aside.y - object.stand.y)).toBeGreaterThan(30);
    expect(stepAside(gym, object.stand, "b", objects, T0)).toBeNull();
  });

  test("when a set runs out you step off the machine; walking off yourself needs no help", () => {
    const { stand } = machine("yoga");
    frames(gym, (ms) => [{ sub: "a", ...stand, status: ms < 1_500 ? "workout" : null }], 3_000);
    expect(stationNow("a")).toBeNull();
    const aside = stepAside(gym, stand, "a", new Map(), T0 + 3_000)!;
    expect(aside.y).toBeGreaterThan(stand.y + 30);
    expect(stepAside(gym, stand, "a", new Map(), T0 + 3_000)).toBeNull();
  });

  test("a hop gets you off until you use it again", () => {
    const { stand } = machine("rower");
    const who = () => [{ sub: "a", ...stand, status: "workout" as const }];
    frames(gym, who, 1_500);
    expect(stationNow("a")!.on).toBe(true);
    startJump("a", T0 + 1_500);
    frames(gym, who, 1_500, undefined, { from: 1_500 });
    expect(stationNow("a")).toBeNull();
  });

  test("reduced motion: on it at once and still", () => {
    const { stand } = machine("squat");
    const seen = new Set<string>();
    frames(
      gym,
      () => [{ sub: "a", ...stand, status: "workout" }],
      1_000,
      ([a]) => seen.add([a!.pos.x, a!.pos.y, a!.station!.pose.crouch, a!.station!.pose.ry].join()),
      { reduced: true },
    );
    expect(seen.size).toBe(1);
  });
});

describe("bodies and machines", () => {
  test("the belt runs exactly as fast as the shoe on it, and the stride closes", () => {
    const at = (f: number) => runningFoot(f).y;
    expect((at(0.3) - at(0.1)) / 0.2).toBeCloseTo(BELT_PER_STRIDE, 6);
    expect(at(0.3999)).toBeCloseTo(at(0.4001), 1);
    expect(at(0.9999)).toBeCloseTo(at(0), 1);
    expect(runningFoot(0.2).up).toBe(0);
    expect(runningFoot(0.7).up).toBeGreaterThan(4);
  });

  test("hands stay on the pull-up bar while the body rises to it", () => {
    const object = machine("pullup");
    const lifts: number[] = [];
    frames(
      gym,
      (ms) => [{ sub: "a", ...object.stand, status: ms > 20 ? "workout" : null }],
      6_000,
      ([a], ms) => {
        if (ms < 1_500) return;
        const p = a!.station!.pose;
        lifts.push(p.lift);
        expect(toRoom(p, p.rx, p.ry).y).toBeCloseTo(object.y + 27, 3);
      },
    );
    expect(Math.max(...lifts) - Math.min(...lifts)).toBeGreaterThan(9);
  });

  test("a loaded rep: controlled down, up through a sticking point, smooth", () => {
    expect(press(0)).toBe(1);
    expect(press(0.47)).toBe(0);
    const speed = (v: number) => grind(v + 0.01) - grind(v - 0.01);
    expect(speed(0.42)).toBeLessThan(speed(0.2) * 0.75);
    expect(speed(0.42)).toBeLessThan(speed(0.7));
    for (let u = 0; u < 1; u += 0.005) expect(Math.abs(press(u + 0.005) - press(u))).toBeLessThan(0.05);
  });

  test("the rower's legs drive first and come back last; punches land at full reach", () => {
    expect(stroke(0.16).legs).toBeGreaterThan(stroke(0.16).back);
    expect(stroke(0.24).back).toBeGreaterThan(stroke(0.24).arms);
    expect(stroke(0.55).arms).toBeLessThan(stroke(0.55).legs);
    expect(punch(0.72, 1)).toBeCloseTo(1, 1);
    expect(punch(0.72, 0)).toBeLessThan(0.1);
  });

  test("two at the ping-pong table: the paddle is where the ball is met, every time", () => {
    const table = lounge.objects.find((object) => object.id === "pingpong")!;
    for (let n = 0; n < 12; n++) {
      const t = n * 0.62 + 1e-6;
      const hand = paddleAt(table, n % 2, t);
      const ball = rallyBall(table, t);
      expect(Math.abs(hand.y - ball.y), `hit ${n}`).toBeLessThan(0.6);
      expect(Math.abs(hand.x - ball.x), `hit ${n}`).toBeLessThan(6);
      expect(ball.z).toBeCloseTo(9, 1);
    }
  });

  test("the foosball stays on the table and passes between rods", () => {
    const table = lounge.objects.find((object) => object.id === "foosball")!;
    for (let t = 0; t < 20; t += 0.05) {
      const ball = foosBall(table, t);
      expect(ball.x).toBeGreaterThanOrEqual(rodX(table, 0) - 1e-6);
      expect(ball.x).toBeLessThanOrEqual(rodX(table, 3) + 1e-6);
      expect(ball.y).toBeGreaterThan(table.y + 4);
      expect(ball.y).toBeLessThan(table.y + table.h - 4);
    }
  });
});

describe("walking up", () => {
  test("machines and tables start on their spot; a table gives the nearest free place", () => {
    const table = lounge.objects.find((object) => object.id === "pingpong")!;
    const [left, right] = table.spots!;
    expect(needsSpot(table)).toBe(true);
    expect(needsSpot(machine("bike"))).toBe(true);
    expect(needsSpot(roomById("pantry").objects.find((object) => object.kind === "coffee")!)).toBe(false);
    expect(useSpot(table, { x: 500, y: 474 })).toBe(left);
    expect(useSpot(table, { x: 500, y: 474 }, [left!])).toBe(right);
    expect(useSpot(machine("bike"), { x: 0, y: 0 })).toBe(machine("bike").stand);
  });
});

describe("hands on things", () => {
  const pantry = roomById("pantry");
  const coffee = pantry.objects.find((object) => object.kind === "coffee")!;

  test("a server use puts the user's hand on it and lets go after; old uses do nothing", () => {
    const objects = new Map<string, ObjectUse>();
    const who = () => [{ sub: "a", ...coffee.stand }];
    touchUses(objects, pantry.objects, T0);
    frames(pantry, who, 100, undefined, { objects });
    objects.set(coffee.id, { by: "a", until: T0 + 4_100 });
    touchUses(objects, pantry.objects, T0 + 100);
    const [mid] = frames(pantry, who, 900, undefined, { objects, from: 100 });
    expect(mid!.pos.y).toBeLessThan(coffee.stand.y - 20);
    expect(mid!.station!.pose.hands).toBe(true);
    const [after] = frames(pantry, who, 5_000, undefined, { objects, from: 1_000 });
    expect(after!.pos).toEqual(coffee.stand);
    resetStations();
    // Someone who walks in while it brews: the machine steams, nobody lunges at it.
    touchUses(new Map(objects), pantry.objects, T0);
    frames(pantry, who, 200);
    expect(stationNow("a")).toBeNull();
  });

  test("walking off takes the hand back at once", () => {
    noteTouch("a", coffee, T0);
    frames(pantry, () => [{ sub: "b", x: 500, y: 500 }], 20);
    let gone = Infinity;
    frames(
      pantry,
      (ms) => [{ sub: "a", x: coffee.stand.x + Math.max(0, ms - 600) * 0.16, y: coffee.stand.y, walking: ms > 600 }],
      1_500,
      (_people, ms) => {
        if (ms > 600 && !stationNow("a")) gone = Math.min(gone, ms);
      },
    );
    expect(gone).toBeLessThan(1_100);
  });
});

describe("the keyboard and the arcade", () => {
  const piano = lounge.objects.find((object) => object.id === "piano")!;

  test("a phrase fits the relay's seed and comes back as the same notes", () => {
    const notes = [0, 4, 7, 12, 23, 22, 21, 20].map((key, i) => ({ key, at: 5_000 + i * 140 }));
    const seed = packNotes(notes);
    expect(seed.length).toBeLessThanOrEqual(64);
    expect(seed).toMatch(/^[\w:.-]*$/);
    expect(unpackNotes(seed, 5_000)).toEqual(notes);
    expect(unpackNotes("n.99_0-x_y-3_9000", 0)).toEqual([]);
  });

  test("on, notes and off put a player at the keys for everyone and take them away", () => {
    const who = () => [{ sub: "a", ...piano.stand }];
    frames(lounge, who, 50);
    expect(heardPanelStation(piano, "a", "on", T0)).toBe(true);
    expect(heardPanelStation(piano, "a", "n.2_0", T0 + 700)).toBe(true);
    expect(notesOf("a")).toHaveLength(1);
    const [a] = frames(lounge, who, 850, undefined, { from: 50 });
    const p = a!.station!.pose;
    const hands = [toRoom(p, p.lx, p.ly).x, toRoom(p, p.rx, p.ry).x];
    expect(Math.min(...hands.map((x) => Math.abs(x - keyX(piano, 2))))).toBeLessThan(4);
    heardPanelStation(piano, "a", "off", T0 + 900);
    frames(lounge, who, 900, undefined, { from: 900 });
    expect(stationNow("a")).toBeNull();
    // An ordinary play of the arcade (its combo) is not one of ours.
    expect(heardPanelStation(piano, "a", "1700000", T0)).toBe(false);
  });
});

describe("prayer on a rug", () => {
  test("two rakaat in order, each with one ruku' and two sujud, then salam right and left", () => {
    const names = PRAYER.map(([p]) => (p.look ? p.look : p.sit ? (p.bow ? "sujud" : "duduk") : p.bow ? "ruku" : "up"));
    expect(names.filter((name) => name === "ruku")).toHaveLength(2);
    expect(names.filter((name) => name === "sujud")).toHaveLength(4);
    expect(names.slice(-3)).toEqual(["duduk", "right", "left"]);
    const first = names.indexOf("ruku");
    expect(names.slice(first, first + 5)).toEqual(["ruku", "up", "sujud", "duduk", "sujud"]);
    // Afterwards, and for whoever was already there, sitting quietly.
    expect(prayerAt(PRAYER_S + 60).to).toMatchObject({ sit: 1, bow: 0 });
    expect(prayerAt(Infinity).k).toBe(1);
  });

  test("they face the Kiblat wall throughout", () => {
    const room = roomById("musholla");
    const seat = room.seats[0]!;
    frames(room, () => [{ sub: "b", x: 100, y: 600 }], 20);
    frames(
      room,
      (ms) => [{ sub: "a", x: seat.x, y: seat.y, seat: ms > 40 ? seat.id : undefined }],
      9_000,
      ([a], ms) => {
        if (ms > 700) expect(a!.facing).toBe("up");
      },
    );
  });
});

describe("arms are as long as when they hang", () => {
  /** The pose's hands do not move when brought within reach again: they already are. */
  function expectInReach(a: DrawPerson, seated: boolean, name: string) {
    const p = a.station?.pose;
    if (!p?.hands) return;
    for (const slot of [0, 1] as const) {
      const hand = slot ? { x: p.rx, y: p.ry } : { x: p.lx, y: p.ly };
      const near = withinReach({ ...hand }, slot, p.facing ?? a.facing, seated || p.sit >= 0.8, p.crouch);
      expect(Math.hypot(near.x - hand.x, near.y - hand.y), name).toBeLessThan(0.01);
    }
  }

  test("no machine, table or thing you touch is reached for further off than that", () => {
    for (const room of LOBBY_ROOMS)
      for (const object of room.objects) {
        resetStations();
        const status = object.kind === "exercise" ? "workout" : object.kind === "play" ? "playing" : null;
        const at = (object.spots ?? [object.stand])[0]!;
        const objects = new Map(status ? [] : [[object.id, { by: "a", until: T0 + 60_000 } as ObjectUse]]);
        noteTouch("a", object, T0 + 50);
        frames(
          room,
          () => [{ sub: "a", ...at, status }],
          2_500,
          ([a]) => expectInReach(a!, false, object.id),
          {
            objects,
          },
        );
      }
  });

  test("nor from any seat, and at a desk both hands are over the keys", () => {
    for (const room of LOBBY_ROOMS)
      for (const seat of room.seats) {
        resetStations();
        const [a] = frames(
          room,
          () => [{ sub: "a", x: seat.x, y: seat.y, seat: seat.id }],
          1_200,
          ([one]) => expectInReach(one!, true, seat.id),
        );
        if (seat.kind !== "desk") continue;
        const p = a!.station!.pose;
        const { y, slope } = deskEdge(seat);
        // Their left hand, on our right, never leaves the keyboard.
        expect(Math.abs(p.rx - FAR_KEYS.x - 4.7), seat.id).toBeLessThan(2.5);
        expect(p.ry, seat.id).toBeGreaterThan(y - seat.y + slope * p.rx);
      }
  });

  test("and whatever else sends a hand somewhere, the figure's arm stops there", () => {
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })),
      set: (own, key, value) => ((own[key] = value), true),
    }) as unknown as CanvasRenderingContext2D;
    const pose = { ...restPose(), reach: 1, lx: -60, ly: 40, rx: 50, ry: 70 };
    const figure = { avatar: DEFAULT_AVATAR, photo: null, facing: "down", seated: false, walking: false, now: T0 };
    const more = { reducedMotion: true, font: "sans-serif", photos: { get: () => null }, seed: 1, pose };
    drawFigure(ctx, { ...figure, ...more } as unknown as Parameters<typeof drawFigure>[1]);
    for (const i of [0, 1] as const) {
      const hand = { x: drawnHands.x[i], y: drawnHands.y[i] };
      const near = withinReach({ ...hand }, i, "down", false, 0);
      expect(Math.hypot(near.x - hand.x, near.y - hand.y)).toBeLessThan(0.01);
      expect(Math.abs(hand.x)).toBeLessThan(SHOULDER_X + ARM_REACH);
    }
  });
});
