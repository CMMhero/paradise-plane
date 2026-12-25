import { CLEAR_WEATHER, planPath, roomById, SIT_RANGE, type ObjectUse } from "@plaza/contracts";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import {
  covers,
  drawUmbrella,
  drawUmbrellasAbove,
  dryUnderUmbrella,
  openByItself,
  resetUmbrellas,
  umbrellaOpen,
  underUmbrella,
} from "./umbrella";
import { setWeather } from "./weather";
import { setPlayFrame, type PlayFrame } from "./world-play";

const cafe = roomById("cafe");
const garden = roomById("garden");
const one = cafe.objects.find((o) => o.id === "umbrella")!;
/** At the office (UTC+7). */
const at = (hour: number) => Date.UTC(2026, 5, 24, hour - 7);
const NOON = at(12);

const frame = (objects: Map<string, ObjectUse>, now: number, reducedMotion = false): PlayFrame => ({
  room: cafe,
  you: "ani",
  self: null,
  moving: false,
  facing: "down",
  people: [],
  objects,
  now,
  reducedMotion,
  font: "sans-serif",
  scale: 1,
});
const ctx = () =>
  new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : () => ({ addColorStop() {} })),
    set: (t, k: string, v) => {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

beforeEach(() => {
  resetUmbrellas();
  setWeather(CLEAR_WEATHER);
  setPlayFrame(frame(new Map(), NOON));
});

describe("open or shut", () => {
  test("by itself: open in the sun, shut at night and in the rain", () => {
    expect(openByItself(NOON)).toBe(true);
    for (const hour of [3, 6, 18, 22]) expect(openByItself(at(hour)), `${hour}h`).toBe(false);
    setWeather({ ...CLEAR_WEATHER, kind: "rain", intensity: 0.6 });
    expect(openByItself(NOON)).toBe(false);
  });

  test("the way somebody put it, for everyone, until that lapses", () => {
    const uses = new Map<string, ObjectUse>([["umbrella", { by: "budi", until: NOON + 60_000, choice: "closed" }]]);
    for (const you of ["ani", "budi"]) {
      setPlayFrame({ ...frame(uses, NOON), you });
      expect(umbrellaOpen(one, NOON), you).toBe(false);
      expect(umbrellaOpen({ id: "umbrella-2" }, NOON), you).toBe(true);
      expect(umbrellaOpen(one, NOON + 61_000), you).toBe(true);
    }
  });

  test("it goes up in time, and at once with reduced motion", () => {
    for (const [still, soon] of [
      [false, false],
      [true, true],
    ] as const) {
      resetUmbrellas();
      const uses = new Map<string, ObjectUse>([["umbrella", { by: "budi", until: NOON + 60_000, choice: "closed" }]]);
      setPlayFrame(frame(uses, NOON, still));
      drawUmbrella(ctx(), one, NOON);
      const dry = () => underUmbrella(cafe, one.stand.x, one.stand.y);
      expect(dry()).toBe(false);
      uses.set("umbrella", { by: "ani", until: NOON + 90_000, choice: "open" });
      drawUmbrella(ctx(), one, NOON + 100);
      expect(dry()).toBe(soon);
      for (let t = 200; t < 1_800; t += 100) drawUmbrella(ctx(), one, NOON + t);
      expect(dry()).toBe(true);
    }
  });
});

test("the cloth is drawn from the first look, open and shut, before anybody cranks it", () => {
  for (const [hour, above] of [
    [12, true],
    [22, false],
  ] as const) {
    resetUmbrellas();
    const points: number[] = [];
    const pen = new Proxy(ctx(), {
      get: (t, k: string) =>
        k === "quadraticCurveTo" ? (...at: number[]) => void points.push(...at) : Reflect.get(t, k),
    });
    setPlayFrame(frame(new Map(), at(hour)));
    if (above) drawUmbrellasAbove(pen, cafe, [], at(hour), { x0: 0, y0: 0, x1: 2_000, y1: 1_000 });
    else drawUmbrella(pen, one, at(hour));
    expect(points.length, `${hour}h`).toBeGreaterThan(40);
    expect(points.every(Number.isFinite), `${hour}h`).toBe(true);
  }
});

test("rain stays off the floor under it, and falls everywhere else", () => {
  drawUmbrella(ctx(), one, NOON);
  const [x, y] = [one.x + 10, one.y + 96];
  expect(dryUnderUmbrella(cafe, x, y - 20)).toBe(true);
  expect(dryUnderUmbrella(cafe, x, y - 130)).toBe(false);
  expect(dryUnderUmbrella(cafe, x + 90, y)).toBe(false);
  expect(dryUnderUmbrella(cafe, x, y + 70)).toBe(false);
});

describe("in nobody's way", () => {
  test("every chair round it and its crank can be reached", () => {
    for (const room of [cafe, garden]) {
      const from = { x: room.spawn.x + room.spawn.w / 2, y: room.spawn.y + room.spawn.h / 2 };
      const short = (p: { x: number; y: number }) => {
        const end = planPath(room, from, p).at(-1)!;
        return Math.hypot(end.x - p.x, end.y - p.y);
      };
      for (const seat of room.seats.filter(({ id }) => id.startsWith("terrace-")))
        expect(short(seat), `${room.id} ${seat.id}`).toBeLessThan(SIT_RANGE - 4);
      for (const o of room.objects.filter(({ kind }) => kind === "umbrella"))
        expect(short(o.stand), `${room.id} ${o.id}`).toBeLessThan(1);
    }
  });

  test("it turns see-through for whoever it hangs over, not for people clear of it", () => {
    const seat = cafe.seats.find(({ id }) => id === "terrace-2n")!;
    expect(covers(one, seat)).toBe(true);
    expect(covers(one, { x: one.x + 160, y: one.y + 96 })).toBe(false);
    expect(covers(one, { x: one.x + 10, y: one.y + 260 })).toBe(false);
  });
});
