import {
  DEFAULT_AVATAR,
  LOBBY_DRINKS,
  objectKind,
  roomById,
  useMs,
  type LobbyDrink,
  type ObjectKind,
  type ObjectUse,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { drinkInHand, leaveCup, leftIn, sipAt, takeCup } from "./drink-hand";
import { placeDrinks } from "./drink-picker";
import { holdChoices } from "./interact-choices";
import type { InteractTarget } from "./interact-targets";
import { HT_KEY, HT_OFF } from "./item-toys";
import {
  coverOf,
  faceBeats,
  fingerBeats,
  firstName,
  gateOpen,
  levelAt,
  pourBeats,
  ranFor,
  scanAt,
  toppedAt,
} from "./machine-beats";
import { objectHandler } from "./world-objects";
import { bareFace } from "./world-machines";
import { resetPlay, setPlayFrame } from "./world-play";

afterEach(resetPlay);
const steps = (to: number, by: number) => Array.from({ length: Math.floor(to / by) + 1 }, (_, i) => i * by);

describe("the readers' beats", () => {
  test("a scan ends in a tick, always, well inside the use", () => {
    let twice = 0;
    for (let i = 0; i < 400; i++) {
      const beats = fingerBeats(`ana:${i}`);
      if (beats.again !== null) twice += 1;
      expect(scanAt(beats, beats.ok).stage).toBe("ok");
      expect(beats.ok + 900).toBeLessThan(objectKind("fingerprint").busyMs);
    }
    // Now and then it asks again, never often.
    expect(twice).toBeGreaterThan(30);
    expect(twice).toBeLessThan(110);
  });

  test("try again: scan, miss, scan, in order", () => {
    const beats = faceBeats("shades");
    const seen: string[] = [];
    for (const ms of steps(6_000, 50)) {
      const { stage, k } = scanAt(beats, ms);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      if (seen.at(-1) !== stage) seen.push(stage);
    }
    expect(seen).toEqual(["idle", "scan", "miss", "scan", "ok"]);
  });

  test("the gate opens only after the tick and is shut again when the use ends, without a jump", () => {
    const total = objectKind("facescan").busyMs;
    for (const cover of [null, "helmet"] as const) {
      const beats = faceBeats(cover);
      expect(gateOpen(beats, beats.ok, total)).toBe(0);
      expect(gateOpen(beats, beats.ok + 900, total)).toBe(1);
      expect(gateOpen(beats, total, total)).toBe(0);
      let last = 0;
      for (const ms of steps(total, 16)) {
        const open = gateOpen(beats, ms, total);
        expect(Math.abs(open - last)).toBeLessThan(0.1);
        last = open;
      }
    }
  });

  test("what covers a face: dark glasses, a full helmet, a mask from a newer look; clear glasses do not", () => {
    expect(coverOf(DEFAULT_AVATAR)).toBeNull();
    expect(coverOf({ ...DEFAULT_AVATAR, glasses: "round" })).toBeNull();
    expect(coverOf({ ...DEFAULT_AVATAR, glasses: "shades" })).toBe("shades");
    expect(coverOf({ ...DEFAULT_AVATAR, hat: "moto-helmet" })).toBe("helmet");
    expect(coverOf({ ...DEFAULT_AVATAR, hat: "site-helmet" })).toBeNull();
    const masked = { ...DEFAULT_AVATAR, face_mask: "surgical" as const };
    expect(coverOf(masked)).toBe("mask");
    expect(coverOf({ ...masked, face_mask: "none" })).toBeNull();
    expect(coverOf(bareFace(masked))).toBeNull();
    expect(coverOf(bareFace({ ...DEFAULT_AVATAR, hat: "moto-helmet", glasses: "shades" }))).toBeNull();
  });

  test("first names fit the small screen", () => {
    expect(firstName("Ani Rahayu")).toBe("Ani");
    expect(firstName("  Bartholomew-James Smith")).toBe("Bartholom…");
    expect(firstName("")).toBe("");
  });
});

describe("pouring", () => {
  test("each drink goes cup, button, pour, take, all before the machine is free", () => {
    for (const drink of LOBBY_DRINKS) {
      const b = pourBeats(drink);
      const kind: ObjectKind = drink.startsWith("water") ? "filter" : "espresso";
      expect(b.cup).toBeLessThan(b.press);
      expect(b.press).toBeLessThan(b.pour[0]);
      expect((b.top ?? b.pour)[1]).toBeLessThan(b.take);
      expect(b.take, drink).toBeLessThan(useMs(kind, drink));
    }
  });

  test("the level only rises, from empty to full, with no jumps", () => {
    for (const drink of LOBBY_DRINKS) {
      const b = pourBeats(drink);
      let last = 0;
      for (const ms of steps(8_000, 16)) {
        const level = levelAt(b, ms);
        expect(level).toBeGreaterThanOrEqual(last - 1e-9);
        expect(level - last).toBeLessThan(0.05);
        last = level;
      }
      expect(levelAt(b, 0)).toBe(0);
      expect(last).toBeCloseTo(1);
    }
    expect(toppedAt(pourBeats("espresso"), 8_000)).toBe(0);
    expect(toppedAt(pourBeats("latte"), 8_000)).toBe(1);
  });

  test("ranFor reads the running time of what was picked", () => {
    const use: ObjectUse = { by: "ana", until: 10_000, choice: "latte" };
    expect(ranFor("espresso", use, 10_000)).toBe(7_800);
    expect(ranFor("filter", { by: "ana", until: 10_000 }, 5_200)).toBe(0);
  });
});

describe("the cup in the hand", () => {
  const NOW = Date.parse("2026-12-24T03:00:00Z");
  const status = (drink?: LobbyDrink) => ({
    kind: "coffee" as const,
    until: new Date(NOW + 20_000).toISOString(),
    from: new Date(NOW).toISOString(),
    drink,
  });

  test("theirs from when it is poured until it runs out; not while it pours, nor once left behind", () => {
    expect(drinkInHand("ana", status("latte"), NOW - 1)).toBeNull();
    expect(drinkInHand("ana", status("latte"), NOW + 1)).toBe("latte");
    expect(drinkInHand("ana", status("latte"), NOW + 20_000)).toBeNull();
    // The older machines do not name the drink: a plain cup of it.
    expect(drinkInHand("ana", status(), NOW + 1)).toBe("americano");
    leaveCup("ana", NOW + 30_000);
    expect(drinkInHand("ana", status("latte"), NOW + 1)).toBeNull();
    takeCup("ana");
    expect(drinkInHand("ana", status("latte"), NOW + 1)).toBe("latte");
  });

  test("sips move smoothly, and it goes down only while the cup is at the mouth, to nearly empty", () => {
    let up = 0;
    let left = 1;
    for (const ms of steps(24_000, 16)) {
      const sip = sipAt(ms);
      const now = leftIn(ms, 24_000);
      expect(Math.abs(sip - up)).toBeLessThan(0.1);
      expect(now).toBeLessThanOrEqual(left + 1e-9);
      if (now < left - 1e-6) expect(sip).toBeGreaterThan(0.95);
      up = sip;
      left = now;
    }
    expect(left).toBeLessThan(0.1);
  });
});

test("the held action button lists each drink; a tap or E asks for one", () => {
  const object = roomById("pantry").objects.find((one) => one.kind === "espresso")!;
  const target: InteractTarget = {
    kind: "object",
    object,
    id: "object:espresso",
    label: "Make a coffee",
    verb: "Make a coffee",
    emoji: "☕",
    pos: object,
    reach: object.stand,
    hit: 20,
    priority: 1,
  };
  const picked: unknown[] = [];
  const list = holdChoices({
    targets: [target],
    selectedId: target.id,
    pos: object.stand,
    onActivate: (one, choice) => picked.push([one.id, choice]),
    onPerson: () => {},
  });
  expect(list.map((one) => one.label)).toEqual(["Espresso", "Americano", "Latte", "Cappuccino"]);
  list[2]!.run();
  expect(picked).toEqual([["object:espresso", "latte"]]);
});

test("the drinks go over the machine, else beside it, else low on the stage; always on it", () => {
  const size = { w: 310, h: 68 };
  const wide = { width: 1280, height: 800 };
  expect(placeDrinks({ box: { x: 600, y: 300, w: 80, h: 80 }, size, stage: wide }).y).toBe(300 - 12 - 68);
  const beside = placeDrinks({ box: { x: 600, y: 20, w: 80, h: 80 }, size, stage: wide });
  expect(beside.x).toBeGreaterThan(680);
  const phone = { width: 390, height: 760 };
  for (const x of [0, 150, 330]) {
    const at = placeDrinks({ box: { x, y: 30, w: 60, h: 60 }, size, stage: phone });
    expect(at.x).toBeGreaterThanOrEqual(8);
    expect(at.x + size.w).toBeLessThanOrEqual(phone.width - 8);
    expect(at.y).toBeGreaterThan(90);
  }
});

test("every machine draws at rest and through every use, with and without reduced motion", () => {
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, key) => (key in target ? target[key as string] : () => void calls.push(String(key))),
  }) as unknown as CanvasRenderingContext2D;
  for (const id of ["warehouse", "hallway", "pantry"] as const) {
    const room = roomById(id);
    for (const object of room.objects) {
      if (!["fingerprint", "facescan", "filter", "espresso"].includes(object.kind)) continue;
      const picks = objectKind(object.kind).choices?.map((one) => one.id) ?? [undefined];
      for (const choice of picks)
        for (const reducedMotion of [false, true]) {
          const start = 1_000_000;
          const until = start + useMs(object.kind, choice);
          const objects = new Map<string, ObjectUse>([[object.id, { by: "ana", until, choice, key: `ana:${until}` }]]);
          for (let now = start - 200; now < until + 600; now += 130) {
            setPlayFrame({
              room,
              you: "ana",
              self: object.stand,
              moving: false,
              facing: "up",
              people: [],
              objects,
              now,
              reducedMotion,
              font: "sans-serif",
              scale: 1,
            });
            objectHandler(object)!.draw!(ctx, object, now);
          }
        }
    }
  }
  expect(calls).toContain("fillText");
  expect(HT_OFF).toBeGreaterThan(HT_KEY);
});
