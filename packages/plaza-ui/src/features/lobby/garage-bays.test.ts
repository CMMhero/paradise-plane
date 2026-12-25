import {
  CHARGE_MS,
  FLIP_BACK,
  LIFT_MOVE_MS,
  LOBBY_ROOMS,
  LIFT_UP_MS,
  PLUG_MS,
  roomById,
  SHINE_MS,
  UNPLUG_MS,
  WASH_MS,
  type ObjectUse,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { plugAt, roofLine } from "./garage-bays";
import { chargeAt, lanceAt, LIFT_PRESS, liftAt, PLUG, UNPLUG, WASH, washAt } from "./garage-beats";
import { recordingPaint, type PaintCall } from "./room-art-kit";
import { paintObject } from "./room-art-world";
import { objectVerb } from "./world-objects";
import { resetPlay, setPlayFrame } from "./world-play";

afterEach(resetPlay);
const T = 1_000_000;
const use = (ms: number, choice?: string) => ({ until: T + ms, choice });
/** The biggest change of `read` between two frames over `ms`. */
function jump(ms: number, read: (now: number) => number) {
  let most = 0;
  for (let t = 0; t < ms; t += 16) most = Math.max(most, Math.abs(read(T + t + 16) - read(T + t)));
  return most;
}

describe("the charger", () => {
  test("the cable goes over, power comes on once it is in, the battery fills", () => {
    const plug = use(CHARGE_MS);
    expect(chargeAt(plug, T)).toMatchObject({ plug: 0, on: 0 });
    expect(chargeAt(plug, T + PLUG.in)).toMatchObject({ plug: 1, on: 0 });
    expect(chargeAt(plug, T + PLUG_MS).on).toBe(1);
    expect(chargeAt(plug, T + CHARGE_MS / 2).level).toBeGreaterThan(0.5);
    expect(chargeAt(plug, T + CHARGE_MS - 1).level).toBeCloseTo(1, 3);
  });

  test("it never jumps: plugging in, unplugging, or going home by itself when full", () => {
    expect(jump(PLUG_MS, (now) => chargeAt(use(CHARGE_MS), now).plug)).toBeLessThan(0.03);
    expect(jump(UNPLUG_MS + 500, (now) => chargeAt(use(UNPLUG_MS, FLIP_BACK), now).plug)).toBeLessThan(0.03);
    expect(jump(3_000, (now) => chargeAt(use(500), now).plug)).toBeLessThan(0.03);
    expect(chargeAt(use(UNPLUG_MS, FLIP_BACK), T + UNPLUG.home).plug).toBe(0);
    expect(chargeAt(use(500), T + 5_000).plug).toBe(0);
    expect(chargeAt(null, T).plug).toBe(0);
  });

  test("the plug starts on its holster and ends in the socket", () => {
    const a = { ...plugAt(0) };
    const b = { ...plugAt(1) };
    expect(b.x).toBeGreaterThan(a.x + 30);
    expect(b.y).toBeLessThan(a.y);
  });
});

describe("the wash", () => {
  const wash = use(WASH_MS + SHINE_MS);
  test("dirty, foam over it, rinsed, shiny for everyone, dull again", () => {
    expect(washAt(null, T)).toMatchObject({ ms: null, dirt: 1, foam: 0, shine: 0 });
    expect(washAt(wash, T)).toMatchObject({ dirt: 1, dirtFrom: 0, foam: 0 });
    expect(washAt(wash, T + WASH.foamed)).toMatchObject({ foam: 1, dirt: 0 });
    expect(washAt(wash, T + WASH.rinsed)).toMatchObject({ foam: 0, dirt: 0 });
    // Someone walking in later sees it clean, with nobody at it.
    expect(washAt(wash, T + WASH_MS + 60_000)).toMatchObject({ ms: null, dirt: 0, shine: 1, foam: 0 });
    expect(washAt(wash, T + WASH_MS + SHINE_MS)).toMatchObject({ dirt: 1, shine: 0 });
  });

  test("the stream follows the foam's edge both ways", () => {
    for (let ms = WASH.foam + 50; ms < WASH.foamed; ms += 200) {
      expect(lanceAt(ms).flow).toBe(1);
      expect(lanceAt(ms).at).toBeCloseTo(washAt(wash, T + ms).foam, 6);
    }
    for (let ms = WASH.rinse + 50; ms < WASH.rinsed; ms += 200) {
      expect(lanceAt(ms).flow).toBe(2);
      expect(lanceAt(ms).at).toBeCloseTo(washAt(wash, T + ms).foam, 6);
    }
    expect(jump(WASH_MS, (now) => lanceAt(now - T).at)).toBeLessThan(0.01);
  });

  test("the roof line stays on the car", () => {
    for (let x = -97; x <= 97; x += 3) {
      expect(roofLine(x)).toBeLessThan(-20);
      expect(roofLine(x)).toBeGreaterThanOrEqual(-69);
    }
  });
});

describe("the lift", () => {
  test("up after the button, stays, down on the next use, and by itself at the end", () => {
    const up = use(LIFT_UP_MS);
    expect(liftAt(up, T + LIFT_PRESS)).toEqual({ up: 0, moving: false });
    expect(liftAt(up, T + LIFT_MOVE_MS / 2).moving).toBe(true);
    expect(liftAt(up, T + LIFT_MOVE_MS + 500)).toEqual({ up: 1, moving: false });
    const down = use(LIFT_MOVE_MS, FLIP_BACK);
    expect(liftAt(down, T).up).toBe(1);
    expect(liftAt(down, T + LIFT_MOVE_MS).up).toBe(0);
    expect(liftAt(up, T + LIFT_UP_MS).up).toBe(1);
    expect(liftAt(up, T + LIFT_UP_MS + LIFT_MOVE_MS).up).toBe(0);
    expect(jump(LIFT_MOVE_MS + 800, (now) => liftAt(up, now).up)).toBeLessThan(0.02);
    expect(jump(LIFT_MOVE_MS + 800, (now) => liftAt(down, now).up)).toBeLessThan(0.02);
  });
});

test("the prompt says what a press does now", () => {
  const room = roomById("garage");
  const verb = (id: string) => objectVerb(room.objects.find((o) => o.id === id)!);
  const frame = (objects: ReadonlyMap<string, ObjectUse>) =>
    setPlayFrame({
      room,
      you: "ana",
      self: null,
      moving: false,
      facing: "up",
      people: [],
      objects,
      now: T,
      reducedMotion: false,
      font: "sans-serif",
      scale: 1,
    });
  frame(new Map());
  expect([verb("charger"), verb("carlift"), verb("carwash")]).toEqual([
    "Plug in the car",
    "Raise the car",
    "Wash the car",
  ]);
  frame(
    new Map([
      ["charger", { by: "budi", until: T + 9_000 }],
      ["carlift", { by: "budi", until: T + 9_000 }],
    ]),
  );
  expect([verb("charger"), verb("carlift")]).toEqual(["Unplug the car", "Lower the car"]);
});

test("every object's art stands on its own spot, not on another's", () => {
  for (const room of LOBBY_ROOMS)
    for (const object of room.objects) {
      const calls: PaintCall[] = [];
      paintObject(recordingPaint(calls), object);
      if (calls.length === 0) continue;
      const { x, y, w, h } = object;
      const own = calls.some((c) => c.x < x + w + 8 && c.x + c.w > x - 8 && c.y < y + h + 8 && c.y + c.h > y - 8);
      expect(own, `${room.id} ${object.id}`).toBe(true);
    }
});
