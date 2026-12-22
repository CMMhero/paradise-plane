import {
  CLEAR_WEATHER,
  LOBBY_DEEDS,
  nextPlaneStart,
  objectById,
  PLANE_FLIGHT_MS,
  roomById,
  type LobbyRoomId,
} from "@plaza/contracts";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import {
  advanceCode,
  advanceRack,
  CALM_MS,
  comboHit,
  drawEggsBelow,
  DUCK_CHANCE,
  DUCK_OUT_MS,
  DUCK_SLOT_MS,
  duckAt,
  duckSlot,
  duckVisible,
  eggKey,
  eggObjectUsed,
  eggTap,
  hitHalf,
  mayDeed,
  reportDeed,
  resetEggs,
  seesPlane,
  slotChance,
  stepEggs,
  TV_CODE,
} from "./easter-eggs";
import type { Scene } from "./lobby-draw";
import { setWeather } from "./weather";
import { resetPlay, setPlayFrame, setPlaySender } from "./world-play";

/** A Jakarta clock time (UTC+7) on a fixed day, as an epoch. */
const jakarta = (h: number, m = 0, s = 0) => Date.UTC(2026, 11, 21, h - 7, m, s);
const sent: unknown[] = [];

function stand(room: LobbyRoomId, self: { x: number; y: number }, now: number, scale = 1) {
  setPlayFrame({
    room: roomById(room),
    you: "me",
    self,
    moving: false,
    facing: "down",
    people: [self],
    objects: undefined,
    now,
    reducedMotion: false,
    font: "sans-serif",
    scale,
  });
}
const objectOf = (room: LobbyRoomId, id: string) => objectById(roomById(room), id)!;
const ids = () => sent.map((m) => (m as { id: string }).id);

beforeEach(() => {
  resetPlay();
  resetEggs();
  sent.length = 0;
  setPlaySender((data) => void sent.push(data));
});

afterEach(() => setWeather(CLEAR_WEATHER));

describe("contract coverage", () => {
  test("every egg lives in a room that exists with the objects it names", () => {
    for (const deed of LOBBY_DEEDS) {
      for (const id of deed.rooms ?? []) expect(roomById(id), deed.id).toBeTruthy();
    }
    expect(objectOf("office", "miniplant")).toBeTruthy();
    expect(objectOf("lounge", "tv")).toBeTruthy();
    expect(objectOf("library", "laptop-3")).toBeTruthy();
    for (let k = 1; k <= 8; k++) expect(objectOf("server", `rack-${k}`)).toBeTruthy();
  });
});

describe("reportDeed", () => {
  test("an egg is sent once per visit with a label the first time", () => {
    const now = jakarta(10);
    stand("office", { x: 1300, y: 810 }, now);
    expect(reportDeed("desk-note", undefined, now)).toBe(true);
    expect(reportDeed("desk-note", undefined, now + 1)).toBe(false);
    expect(sent).toEqual([{ kind: "deed", id: "desk-note" }]);
  });

  test("nothing fires in the wrong room, far from the spot, or outside the time window", () => {
    const now = jakarta(13);
    stand("lounge", { x: 1300, y: 810 }, now);
    expect(reportDeed("desk-note", undefined, now)).toBe(false);
    stand("office", { x: 100, y: 100 }, now);
    expect(reportDeed("desk-note", undefined, now)).toBe(false);
    stand("library", { x: 248, y: 482 }, jakarta(16));
    expect(reportDeed("cat-keyboard", undefined, jakarta(16))).toBe(false);
    expect(sent).toEqual([]);
  });

  test("a counted deed is throttled by its gap, not latched", () => {
    const now = jakarta(10);
    stand("office", { x: 500, y: 500 }, now);
    expect(reportDeed("pat-rocky", undefined, now)).toBe(true);
    expect(reportDeed("pat-rocky", undefined, now + 4_999)).toBe(false);
    expect(reportDeed("pat-rocky", undefined, now + 5_000)).toBe(true);
    expect(ids()).toEqual(["pat-rocky", "pat-rocky"]);
  });

  test("without a frame (not in a room) nothing is sent", () => {
    expect(reportDeed("lost-sock")).toBe(false);
  });

  test("mayDeed mirrors the server: object distance is twice the kind's range", () => {
    const room = roomById("hallway");
    const mailbox = objectOf("hallway", "mailbox");
    expect(mayDeed("mailbox-knock", room, mailbox.stand, 0)).toBe(true);
    expect(mayDeed("mailbox-knock", room, { x: mailbox.stand.x + 500, y: mailbox.stand.y }, 0)).toBe(false);
  });
});

describe("pure combos", () => {
  test("comboHit needs the taps inside the window and then starts over", () => {
    const store = new Map<string, number[]>();
    expect(comboHit(store, "k", 0, 3, 2_000)).toBe(false);
    expect(comboHit(store, "k", 900, 3, 2_000)).toBe(false);
    expect(comboHit(store, "k", 1_800, 3, 2_000)).toBe(true);
    expect(comboHit(store, "k", 1_900, 3, 2_000)).toBe(false);
    // Too slow: the first tap ages out.
    const slow = new Map<string, number[]>();
    comboHit(slow, "k", 0, 3, 2_000);
    comboHit(slow, "k", 1_500, 3, 2_000);
    expect(comboHit(slow, "k", 2_600, 3, 2_000)).toBe(false);
  });

  test("the TV code: eight arrows then E, in time; a wrong key restarts", () => {
    const state = { step: 0, since: 0 };
    let result = "none";
    TV_CODE.forEach((key, i) => (result = advanceCode(state, key, i * 300)));
    expect(result).toBe("progress");
    expect(advanceCode(state, "E", 3_000)).toBe("done");
    // Wrong key midway.
    const wrong = { step: 0, since: 0 };
    advanceCode(wrong, "ArrowLeft", 0);
    advanceCode(wrong, "ArrowDown", 100);
    expect(wrong.step).toBe(0);
    // Too slow.
    const slow = { step: 0, since: 0 };
    TV_CODE.forEach((key, i) => advanceCode(slow, key, i * 2_000));
    expect(advanceCode(slow, "e", 20_000)).toBe("none");
  });

  test("rack order: 1 to 8 within 30 s; skipping resets; repeats are ignored", () => {
    const state = { next: 0, since: 0 };
    const results = [1, 2, 2, 3, 4, 5, 6, 7, 8].map((k, i) => advanceRack(state, k, i * 1_000));
    expect(results.at(-1)).toBe("done");
    expect(results[2]).toBe("same");
    const skip = { next: 0, since: 0 };
    advanceRack(skip, 1, 0);
    expect(advanceRack(skip, 3, 100)).toBe("reset");
    const slow = { next: 0, since: 0 };
    for (let k = 1; k <= 7; k++) advanceRack(slow, k, k * 100);
    expect(advanceRack(slow, 8, 31_000)).toBe("reset");
  });

  test("the golden duck is deterministic by slot: same for everyone, first minute only", () => {
    let outSlot = -1;
    for (let slot = 1000; slot < 1400 && outSlot < 0; slot++) if (slotChance(slot) < DUCK_CHANCE) outSlot = slot;
    expect(outSlot).toBeGreaterThan(0);
    const start = outSlot * DUCK_SLOT_MS;
    expect(duckVisible(start)).toBe(true);
    expect(duckVisible(start + DUCK_OUT_MS - 1)).toBe(true);
    expect(duckVisible(start + DUCK_OUT_MS)).toBe(false);
    expect(duckSlot(start + 5)).toBe(outSlot);
    expect(duckAt(start + 30_000)).toEqual(duckAt(start + 30_000));
    const share = Array.from({ length: 2000 }, (_, i) => slotChance(i)).filter((x) => x < DUCK_CHANCE).length / 2000;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.2);
  });

  test("hit boxes are at least 44 CSS pixels across at any zoom", () => {
    expect(hitHalf(6, 1)).toBe(22);
    expect(hitHalf(6, 0.5) * 0.5 * 2).toBeGreaterThanOrEqual(44);
    expect(hitHalf(40, 1)).toBe(40);
  });
});

describe("taps", () => {
  test("mailbox: three taps in 2 s while standing there", () => {
    const mailbox = objectOf("hallway", "mailbox");
    const point = { x: mailbox.x + 5, y: mailbox.y + 5 };
    const t = jakarta(10);
    stand("hallway", mailbox.stand, t);
    for (const dt of [0, 500, 1_000]) expect(eggTap(roomById("hallway"), point, mailbox.stand, t + dt)).toBe(false);
    expect(ids()).toEqual(["mailbox-knock"]);
  });

  test("a knock from across the room does not count, and slow taps do not either", () => {
    const mailbox = objectOf("hallway", "mailbox");
    const point = { x: mailbox.x + 5, y: mailbox.y + 5 };
    const t = jakarta(10);
    stand("hallway", { x: 900, y: 500 }, t);
    for (const dt of [0, 300, 600]) eggTap(roomById("hallway"), point, { x: 900, y: 500 }, t + dt);
    stand("hallway", mailbox.stand, t);
    for (const dt of [5_000, 6_500, 8_000]) eggTap(roomById("hallway"), point, mailbox.stand, t + dt);
    expect(sent).toEqual([]);
  });

  test("globe needs five in 4 s; vending three in 3 s; plant ten in 40 s", () => {
    const t = jakarta(10);
    const globe = objectOf("library", "globe");
    stand("library", globe.stand, t);
    for (let i = 0; i < 5; i++)
      eggTap(roomById("library"), { x: globe.x + 5, y: globe.y + 5 }, globe.stand, t + i * 800);
    const vending = objectOf("hallway", "drinks");
    stand("hallway", vending.stand, t);
    for (let i = 0; i < 3; i++)
      eggTap(roomById("hallway"), { x: vending.x + 5, y: vending.y + 5 }, vending.stand, t + i * 900);
    const plant = objectOf("office", "miniplant");
    stand("office", plant.stand, t);
    for (let i = 0; i < 10; i++)
      eggTap(roomById("office"), { x: plant.x + 5, y: plant.y + 5 }, plant.stand, t + i * 3_000);
    expect(ids()).toEqual(["globe-spin", "vending-kick", "plant-ten"]);
  });

  test("plant: ten taps spread over more than 40 s do not count", () => {
    const t = jakarta(10);
    const plant = objectOf("office", "miniplant");
    stand("office", plant.stand, t);
    for (let i = 0; i < 12; i++)
      eggTap(roomById("office"), { x: plant.x + 5, y: plant.y + 5 }, plant.stand, t + i * 5_000);
    expect(sent).toEqual([]);
  });

  test("a tap and the use it causes are one hit", () => {
    const t = jakarta(10);
    const mailbox = objectOf("hallway", "mailbox");
    stand("hallway", mailbox.stand, t);
    const point = { x: mailbox.x + 5, y: mailbox.y + 5 };
    eggTap(roomById("hallway"), point, mailbox.stand, t);
    eggObjectUsed(mailbox, "hallway", t + 30);
    eggTap(roomById("hallway"), point, mailbox.stand, t + 500);
    expect(sent).toEqual([]);
    eggTap(roomById("hallway"), point, mailbox.stand, t + 1_000);
    expect(ids()).toEqual(["mailbox-knock"]);
  });

  test("the 17:17 clock message only in its minute", () => {
    const clock = objectOf("hallway", "clock");
    const point = { x: clock.x + 5, y: clock.y + 5 };
    stand("hallway", clock.stand, jakarta(17, 5));
    eggTap(roomById("hallway"), point, clock.stand, jakarta(17, 5));
    expect(sent).toEqual([]);
    stand("hallway", clock.stand, jakarta(17, 17, 20));
    eggTap(roomById("hallway"), point, clock.stand, jakarta(17, 17, 20));
    expect(ids()).toEqual(["time-1717"]);
  });

  test("the library cat: only 12:00 to 15:00 and only when you are close, and the tap is consumed", () => {
    const room = roomById("library");
    const laptop = objectOf("library", "laptop-3");
    const point = { x: laptop.x + laptop.w / 2, y: laptop.y + laptop.h / 2 };
    const near = { x: 248, y: 482 };
    stand("library", near, jakarta(16));
    expect(eggTap(room, point, near, jakarta(16))).toBe(false);
    stand("library", { x: 900, y: 100 }, jakarta(13));
    expect(eggTap(room, point, { x: 900, y: 100 }, jakarta(13))).toBe(false);
    stand("library", near, jakarta(13));
    expect(eggTap(room, point, near, jakarta(13))).toBe(true);
    expect(ids()).toEqual(["cat-keyboard"]);
  });

  test("desk note and sock are consumed only in reach and only in their rooms", () => {
    const t = jakarta(10);
    stand("office", { x: 1290, y: 800 }, t);
    expect(eggTap(roomById("office"), { x: 1300, y: 810 }, { x: 1290, y: 800 }, t)).toBe(true);
    stand("office", { x: 400, y: 400 }, t);
    expect(eggTap(roomById("office"), { x: 1300, y: 810 }, { x: 400, y: 400 }, t)).toBe(false);
    stand("lounge", { x: 1100, y: 740 }, t);
    expect(eggTap(roomById("lounge"), { x: 1100, y: 740 }, { x: 1100, y: 740 }, t)).toBe(true);
    expect(eggTap(roomById("pantry"), { x: 1100, y: 740 }, { x: 1100, y: 740 }, t)).toBe(false);
    expect(ids()).toEqual(["desk-note", "lost-sock"]);
  });

  test("the archive crack takes three knocks", () => {
    const t = jakarta(10);
    const room = roomById("archive");
    stand("archive", { x: 520, y: 150 }, t);
    for (const dt of [0, 1_000]) expect(eggTap(room, { x: 516, y: 88 }, { x: 520, y: 150 }, t + dt)).toBe(true);
    expect(sent).toEqual([]);
    eggTap(room, { x: 516, y: 88 }, { x: 520, y: 150 }, t + 2_000);
    expect(ids()).toEqual(["hidden-crack"]);
  });

  test("fireflies only at dusk (17:30 to 19:00)", () => {
    const room = roomById("garden");
    const at = (now: number) => {
      stand("garden", { x: 530, y: 750 }, now);
      for (let i = 0; i < 7; i++) {
        const t = now;
        // Tap where firefly i is, via a draw-free probe: scan points near each home orbit.
        void t;
      }
    };
    at(jakarta(18));
    // Probe a grid; the first consumed tap is a firefly.
    const probe = (now: number) => {
      stand("garden", { x: 530, y: 750 }, now);
      for (let x = 250; x <= 900; x += 12)
        for (let y = 600; y <= 900; y += 12) if (eggTap(room, { x, y }, { x: 530, y: 750 }, now)) return true;
      return false;
    };
    expect(probe(jakarta(17, 0))).toBe(false);
    expect(probe(jakarta(19, 30))).toBe(false);
    expect(probe(jakarta(18, 0))).toBe(true);
    expect(ids()).toEqual(["firefly-dusk"]);
  });
});

describe("stepEggs, keys and uses", () => {
  test("rack order: tapping 1 to 8 reports when you stand at the racks, even if you arrive after", () => {
    const room = roomById("server");
    const t = jakarta(10);
    const far = { x: 80, y: 220 };
    stand("server", far, t);
    for (let k = 1; k <= 8; k++) {
      const rack = objectOf("server", `rack-${k}`);
      eggTap(room, { x: rack.x + 5, y: rack.y + 5 }, far, t + k * 1_000);
    }
    expect(sent).toEqual([]);
    const rack8 = objectOf("server", "rack-8");
    stand("server", rack8.stand, t + 10_000);
    stepEggs({ room, self: rack8.stand, moving: false, pets: [], now: t + 10_000, reducedMotion: false });
    expect(ids()).toEqual(["rack-order"]);
    stepEggs({ room, self: rack8.stand, moving: false, pets: [], now: t + 11_000, reducedMotion: false });
    expect(ids()).toEqual(["rack-order"]);
  });

  test("wrong rack order never reports", () => {
    const room = roomById("server");
    const t = jakarta(10);
    const rack1 = objectOf("server", "rack-1");
    stand("server", rack1.stand, t);
    for (const k of [1, 2, 4, 3, 5, 6, 7, 8]) {
      const rack = objectOf("server", `rack-${k}`);
      eggTap(room, { x: rack.x + 5, y: rack.y + 5 }, rack1.stand, t);
    }
    stepEggs({ room, self: rack1.stand, moving: false, pets: [], now: t + 100, reducedMotion: false });
    expect(sent).toEqual([]);
  });

  test("TV code reports only at the lounge TV", () => {
    const tv = objectOf("lounge", "tv");
    const t = jakarta(10);
    stand("lounge", tv.stand, t);
    [...TV_CODE, "e"].forEach((key, i) => eggKey(key, { now: t + i * 200 }));
    expect(ids()).toEqual(["tv-cheat"]);
    resetEggs();
    sent.length = 0;
    stand("lounge", { x: 900, y: 600 }, t);
    [...TV_CODE, "e"].forEach((key, i) => eggKey(key, { now: t + i * 200 }));
    expect(sent).toEqual([]);
  });

  test("fountain jump on Space near the fountain, not elsewhere, not when held", () => {
    const fountain = objectOf("garden", "fountain");
    const t = jakarta(10);
    stand("garden", { x: 100, y: 100 }, t);
    eggKey(" ", { now: t });
    expect(sent).toEqual([]);
    stand("garden", fountain.stand, t);
    eggKey(" ", { now: t, repeat: true });
    expect(sent).toEqual([]);
    eggKey(" ", { now: t });
    expect(ids()).toEqual(["fountain-jump"]);
  });

  test("musholla: a full minute standing still, and moving starts it over", () => {
    const room = roomById("musholla");
    const t = jakarta(10);
    const spot = { x: 300, y: 300 };
    stand("musholla", spot, t);
    const step = (now: number, self = spot, moving = false) =>
      stepEggs({ room, self, moving, pets: [], now, reducedMotion: false });
    step(t);
    step(t + CALM_MS - 1_000);
    expect(sent).toEqual([]);
    // Moving at 59 s starts the minute over from the new spot.
    const moved = { x: 330, y: 300 };
    stand("musholla", moved, t);
    step(t + CALM_MS - 500, moved, true);
    step(t + CALM_MS + 5_000, moved);
    expect(sent).toEqual([]);
    // The minute counts from the last frame spent moving (t + CALM_MS - 500).
    step(t + 2 * CALM_MS - 501, moved);
    expect(sent).toEqual([]);
    step(t + 2 * CALM_MS - 500, moved);
    expect(ids()).toEqual(["musholla-calm"]);
  });

  test("not in the musholla: standing still counts for nothing", () => {
    const t = jakarta(10);
    stand("lounge", { x: 300, y: 300 }, t);
    const room = roomById("lounge");
    stepEggs({ room, self: { x: 300, y: 300 }, moving: false, pets: [], now: t, reducedMotion: false });
    stepEggs({ room, self: { x: 300, y: 300 }, moving: false, pets: [], now: t + 2 * CALM_MS, reducedMotion: false });
    expect(sent).toEqual([]);
  });

  test("pats: a new heart on Rocky or a cat counts once per heart", () => {
    const t = jakarta(10);
    const room = roomById("office");
    stand("office", { x: 500, y: 500 }, t);
    const pet = (name: string, species: string, heart: number) =>
      ({ pet: { name, species }, heart, refused: false }) as never;
    const run = (now: number, ...pets: never[]) =>
      stepEggs({ room, self: { x: 500, y: 500 }, moving: false, pets, now, reducedMotion: false });
    run(t, pet("Rocky", "dog", -1));
    run(t + 100, pet("Rocky", "dog", 0.1));
    run(t + 200, pet("Rocky", "dog", 0.5));
    expect(ids()).toEqual(["pat-rocky"]);
    run(t + 300, pet("Rocky", "dog", -1), pet("Mochi", "cat", 0.1));
    expect(ids()).toEqual(["pat-rocky", "pat-cat"]);
    // A refused pat has no heart to count.
    run(t + 20_000, { pet: { name: "Mochi", species: "cat" }, heart: 0.2, refused: true } as never);
    expect(ids()).toEqual(["pat-rocky", "pat-cat"]);
  });

  test("TV and radio uses are counted only in their rooms and throttled", () => {
    const t = jakarta(10);
    const tv = objectOf("lounge", "tv");
    stand("lounge", tv.stand, t);
    eggObjectUsed(tv, "lounge", t);
    eggObjectUsed(tv, "lounge", t + 2_000);
    eggObjectUsed(tv, "lounge", t + 9_000);
    const jukebox = objectOf("lounge", "jukebox");
    stand("lounge", jukebox.stand, t);
    eggObjectUsed(jukebox, "lounge", t + 10_000);
    // Told the wrong room: ignored.
    eggObjectUsed(tv, "office", t + 30_000);
    expect(ids()).toEqual(["tv-used", "tv-used", "radio-used"]);
  });
});

describe("drawing", () => {
  function fakeContext() {
    const calls = { n: 0 };
    const ctx = new Proxy({ measureText: () => ({ width: 10 }) } as Record<string, unknown>, {
      get(target, key) {
        if (key in target) return target[key as string];
        return () => void calls.n++;
      },
      set(target, key, value) {
        target[key as string] = value;
        return true;
      },
    });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  }
  const scene = (room: LobbyRoomId, now: number, reducedMotion = false) =>
    ({
      room: roomById(room),
      camera: { scale: 1, x: 0, y: 0 },
      view: { width: 2400, height: 1400 },
      now,
      reducedMotion,
    }) as unknown as Scene;

  test.each([
    ["archive", jakarta(10)],
    ["garden", jakarta(18)],
    ["office", jakarta(10)],
    ["library", jakarta(13)],
    ["lounge", jakarta(10)],
  ] as const)("%s draws its props without throwing, still or moving", (room, now) => {
    stand(room, { x: 520, y: 150 }, now);
    for (const reduced of [false, true]) {
      const { ctx, calls } = fakeContext();
      drawEggsBelow(ctx, scene(room, now, reduced));
      expect(calls.n).toBeGreaterThan(0);
    }
  });

  test("props draw only in their room and time", () => {
    stand("library", { x: 248, y: 482 }, jakarta(16));
    const { ctx, calls } = fakeContext();
    drawEggsBelow(ctx, scene("library", jakarta(16)));
    drawEggsBelow(ctx, scene("pantry", jakarta(13)));
    drawEggsBelow(ctx, scene("garden", jakarta(10)));
    expect(calls.n).toBe(0);
  });

  test("the server room blinks LEDs while the order is in progress", () => {
    const t = jakarta(10);
    const room = roomById("server");
    const rack1 = objectOf("server", "rack-1");
    stand("server", rack1.stand, t);
    eggTap(room, { x: rack1.x + 5, y: rack1.y + 5 }, rack1.stand, t);
    const { ctx, calls } = fakeContext();
    drawEggsBelow(ctx, scene("server", t + 500));
    expect(calls.n).toBeGreaterThan(0);
  });
});

describe("Lihat ke atas (the plane)", () => {
  const flying = (h: number) => nextPlaneStart(jakarta(h)) + PLANE_FLIGHT_MS / 2;
  const idle = (h: number) => nextPlaneStart(jakarta(h)) + PLANE_FLIGHT_MS + 60_000;
  const step = (room: LobbyRoomId, self: { x: number; y: number } | null, now: number, reducedMotion = false) => {
    stand(room, self ?? { x: 0, y: 0 }, now);
    stepEggs({ room: roomById(room), self, moving: false, pets: [], now, reducedMotion });
  };
  const byWindow = { x: 700, y: 200 };

  test("in the garden while the plane passes: the egg is sent, once", () => {
    const now = flying(12);
    step("garden", { x: 900, y: 500 }, now);
    expect(ids()).toEqual(["plane-look"]);
    step("garden", { x: 900, y: 500 }, now + 500);
    expect(ids()).toEqual(["plane-look"]);
  });

  test("by a window of a room with sky: sent; across the room from every window: not", () => {
    const lounge = roomById("lounge");
    const now = flying(12);
    expect(seesPlane(lounge, byWindow, now, false)).toBe(false);
    const win = { x: 0, y: 0 };
    // The lounge's one window: stand right under it, then far from it.
    for (let x = 0; x <= lounge.size.width; x += 20)
      if (seesPlane(lounge, { x, y: 200 }, now, false)) {
        win.x = x;
        break;
      }
    expect(win.x).toBeGreaterThan(0);
    step("lounge", { x: win.x, y: 200 }, now);
    expect(ids()).toEqual(["plane-look"]);
    sent.length = 0;
    resetEggs();
    step("lounge", { x: 5, y: 700 }, now);
    expect(ids()).toEqual([]);
  });

  test("not without a flight, and not in a room without sky", () => {
    step("garden", { x: 900, y: 500 }, idle(12));
    step("library", { x: 600, y: 400 }, flying(12));
    step("office", { x: 600, y: 400 }, flying(12));
    expect(ids()).toEqual([]);
  });

  test("not under reduced motion: nothing is drawn, so nothing is earned", () => {
    step("garden", { x: 900, y: 500 }, flying(12), true);
    expect(ids()).toEqual([]);
  });

  test("not seated (no position), not in the dark garden, not under heavy cloud", () => {
    step("garden", null, flying(12));
    step("garden", { x: 900, y: 500 }, flying(23));
    setWeather({ ...CLEAR_WEATHER, kind: "storm", intensity: 1 });
    step("garden", { x: 900, y: 500 }, flying(12));
    expect(ids()).toEqual([]);
  });

  test("at night a window shows the lights, so it counts there", () => {
    const lounge = roomById("lounge");
    const now = flying(23);
    let found = false;
    for (let x = 0; x <= lounge.size.width; x += 20) found ||= seesPlane(lounge, { x, y: 200 }, now, false);
    expect(found).toBe(true);
  });

  test("the garden draws the shadow only while a flight is on", () => {
    const calls = { n: 0 };
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : () => void calls.n++),
      set: (t, k: string, v) => ((t[k] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    const scene = (now: number, reducedMotion = false) =>
      ({
        room: roomById("garden"),
        camera: { scale: 1, x: 0, y: 0 },
        view: { width: 2400, height: 1400 },
        now,
        reducedMotion,
      }) as unknown as Scene;
    stand("garden", { x: 900, y: 500 }, idle(12));
    drawEggsBelow(ctx, scene(idle(12)));
    expect(calls.n).toBe(0);
    drawEggsBelow(ctx, scene(flying(12)));
    expect(calls.n).toBeGreaterThan(0);
    calls.n = 0;
    drawEggsBelow(ctx, scene(flying(12), true));
    expect(calls.n).toBe(0);
  });
});
