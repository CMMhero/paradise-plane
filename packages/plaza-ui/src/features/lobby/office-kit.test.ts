import {
  doorAt,
  isBlocked,
  isOfficeKit,
  LOBBY_ROOMS,
  objectNear,
  OFFICE_KIT_BINDS,
  officeKitKind,
  officeKitObjects,
  roomById,
  type LobbyPropEvent,
  type LobbyRoomDef,
  type RoomObject,
} from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { DOOR_RANGE } from "./lobby-canvas";
import { EMOTE_MS } from "./lobby-state";
import {
  CANDIES,
  FEED_MS,
  gelLevel,
  GEL_REFILL_MS,
  JAM_AT,
  JAR_FULL,
  JAR_REFILL_MS,
  jarNow,
  PAGE_STAYS_MS,
  pressGel,
  printBusy,
  printPhase,
  refillIn,
  SCAN_MS,
  takeCandy,
  TEST_PAGES,
} from "./office-kit";
import { propReplayKeys, replayProp } from "./prop-relay";
import { THING_ART } from "./room-art-props";
import { objectAction, objectHandler, objectVerb } from "./world-objects";
import {
  drawPlasters,
  KIT_EMOTE_MS,
  kitState,
  lidPose,
  plasterOn,
  pressDepth,
  printerNews,
  resetOfficeKit,
} from "./world-office-kit";
import { readPlay, resetPlay, setPlayFrame, setPlaySender, type PlayFrame } from "./world-play";

const kit = LOBBY_ROOMS.flatMap((room) => room.objects.filter(isOfficeKit).map((object) => ({ room, object })));
const one = (roomId: Parameters<typeof roomById>[0], bind: string) => {
  const room = roomById(roomId);
  return { room, object: room.objects.find((object) => object.bind === bind)! };
};

const frameIn = (room: LobbyRoomDef, extra: Partial<PlayFrame> = {}): PlayFrame => ({
  room,
  you: "me",
  self: null,
  moving: false,
  facing: "up",
  people: [],
  objects: undefined,
  now: 0,
  reducedMotion: false,
  font: "sans-serif",
  scale: 1,
  ...extra,
});

const run = (room: LobbyRoomDef, object: RoomObject) =>
  objectHandler(object)!.run!({ object, room, openPath: () => {}, openTool: () => {}, toast: () => {} });

const playEvent = (object: RoomObject, extra: Partial<LobbyPropEvent> = {}): LobbyPropEvent => ({
  kind: "prop",
  object: object.id,
  seed: "1734750000000",
  sub: "budi",
  at: 0,
  x: object.stand.x,
  y: object.stand.y,
  f: "up",
  ...extra,
});

/** A context that takes every call; the transform is the identity over a huge canvas. */
function fakeContext() {
  const calls = { fills: 0 };
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy({ calls, canvas: { width: 1e5, height: 1e5 } } as Record<string, unknown>, {
    get(target, key) {
      if (key in target) return target[key as string];
      if (key === "fillRect" || key === "fill") return () => void calls.fills++;
      if (key === "getTransform") return () => ({ a: 1, d: 1, e: 0, f: 0 });
      if (key === "createLinearGradient") return () => gradient;
      return () => {};
    },
    set(target, key, value) {
      target[key as string] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D & { calls: typeof calls };
}

afterEach(() => {
  resetPlay();
  resetOfficeKit();
  setPlaySender(() => {});
});

describe("where the kit stands", () => {
  test("sanitizers by the lifts, entrance and pantry; first aid, candy, printers and cabinets where asked", () => {
    const count = (id: Parameters<typeof roomById>[0], kind: string) =>
      roomById(id).objects.filter((object) => isOfficeKit(object) && officeKitKind(object.bind!) === kind).length;
    // Every room with a lift has a sanitizer by it, the lobby one more by the entrance, the pantry one.
    for (const room of LOBBY_ROOMS)
      if (room.objects.some((object) => object.kind === "lift"))
        expect(count(room.id, "sanitizer"), room.id).toBeGreaterThanOrEqual(1);
    expect(count("hallway", "sanitizer")).toBe(2);
    expect(count("pantry", "sanitizer")).toBe(1);
    for (const id of ["office", "pantry", "gym"] as const) expect(count(id, "firstaid"), id).toBe(1);
    for (const id of ["hallway", "cafe", "office"] as const) expect(count(id, "candyjar"), id).toBe(1);
    for (const id of ["office", "library", "hallway"] as const) expect(count(id, "printer"), id).toBe(1);
    for (const id of ["office", "meeting", "library"] as const) expect(count(id, "filecabinet"), id).toBe(1);
    for (const room of LOBBY_ROOMS) expect(officeKitObjects(room.id)).toEqual(room.objects.filter(isOfficeKit));
  });

  test("every stand is on free floor, clear of doors (E prefers a door within its range), and E picks the gadget", () => {
    expect(kit.length).toBeGreaterThanOrEqual(18);
    for (const { room, object } of kit) {
      const where = `${room.id}/${object.id}`;
      const { walk } = room;
      const s = object.stand;
      expect(s.x >= walk.minX && s.x <= walk.maxX && s.y >= walk.minY && s.y <= walk.maxY, where).toBe(true);
      expect(isBlocked(room, s), where).toBe(false);
      expect(doorAt(room, s, DOOR_RANGE), where).toBeNull();
      expect(objectNear(room, s)?.id, where).toBe(object.id);
      expect(object.x + object.w <= room.size.width && object.y + object.h <= room.size.height, where).toBe(true);
    }
  });

  test("small gadgets never sit on top of another small object", () => {
    for (const { room, object } of kit)
      for (const other of room.objects) {
        // Large things (the reception desk, wall screens, the lift) hold or sit behind small ones.
        if (other === object || other.w > 120 || other.h > 120) continue;
        const apart =
          object.x + object.w <= other.x ||
          other.x + other.w <= object.x ||
          object.y + object.h <= other.y ||
          other.y + other.h <= object.y;
        expect(apart, `${room.id}/${object.id} over ${other.id}`).toBe(true);
      }
  });
});

describe("handlers", () => {
  test("every gadget has still art, a verb of its own, runs here and draws live, and its play is relayed", () => {
    const replays = new Set(propReplayKeys());
    for (const bind of Object.values(OFFICE_KIT_BINDS)) {
      expect(THING_ART, bind).toContain(bind);
      expect(replays, bind).toContain(`prop:${bind}`);
    }
    for (const { room, object } of kit) {
      const handler = objectHandler(object);
      expect(handler?.run, object.id).toBeTypeOf("function");
      expect(handler?.draw, object.id).toBeTypeOf("function");
      expect(objectAction(object)).toBe("run");
      expect(objectVerb(object).length).toBeGreaterThan(5);
      // Drawing idle and mid-use never throws.
      const ctx = fakeContext();
      setPlayFrame(frameIn(room, { self: object.stand }));
      handler!.draw!(ctx, object, 1_000);
      run(room, object);
      for (const at of [Date.now() + 100, Date.now() + 2_000, Date.now() + 4_000]) handler!.draw!(ctx, object, at);
      expect(ctx.calls.fills, object.id).toBeGreaterThan(0);
    }
  });

  test("the floating glyph lasts as long as an emote", () => {
    expect(KIT_EMOTE_MS).toBe(EMOTE_MS);
  });
});

describe("relay", () => {
  test("a use sends one prop play with a seed and a count, never text", () => {
    const sent: Record<string, unknown>[] = [];
    setPlaySender((data) => sent.push(data as Record<string, unknown>));
    for (const { room, object } of kit) {
      setPlayFrame(frameIn(room, { self: object.stand }));
      sent.length = 0;
      run(room, object);
      const plays = sent.filter((data) => data.kind === "prop");
      expect(plays, object.id).toHaveLength(1);
      expect(plays[0]).toMatchObject({ kind: "prop", object: object.id });
      expect(String(plays[0]!.seed)).toMatch(/^[\w:.-]{1,64}$/);
      expect(Object.keys(plays[0]!).every((key) => ["kind", "object", "seed", "n"].includes(key))).toBe(true);
    }
  });

  test("a sanitizer press shows the same level for everyone", () => {
    const { room, object } = one("pantry", "sanitizerstand");
    const sent: { n?: number }[] = [];
    setPlaySender((data) => sent.push(data as { n?: number }));
    setPlayFrame(frameIn(room, { self: object.stand }));
    run(room, object);
    const mine = kitState(room.id, object.id).gel!;
    expect(mine.level).toBeCloseTo(0.9);
    resetOfficeKit();
    const n = sent.find((data) => "n" in data)!.n!;
    expect(replayProp(room, playEvent(object, { n }), "me", 5_000)).toBe(true);
    expect(kitState(room.id, object.id).gel!.level).toBeCloseTo(mine.level);
    // An empty press says so and leaves no gel out (n carries 1000 for it).
    expect(replayProp(room, playEvent(object, { n: 1_005 }), "me", 6_000)).toBe(true);
    expect(kitState(room.id, object.id).gel!.level).toBeCloseTo(0.05);
  });

  test("someone's plaster shows on their head for everyone for 20 s, and nobody else's", () => {
    const { room, object } = one("office", "firstaid");
    setPlayFrame(frameIn(room));
    expect(replayProp(room, playEvent(object, { sub: "budi", n: 3 }), "me", 1_000)).toBe(true);
    expect(plasterOn("budi", 1_000)).toBe(3);
    expect(plasterOn("budi", 20_999)).toBe(3);
    expect(plasterOn("budi", 21_001)).toBeNull();
    expect(plasterOn("me", 1_000)).toBeNull();
    expect(kitState(room.id, object.id).door).toBe(1_000);
    // The overlay draws only while someone wears one.
    const ctx = fakeContext();
    const person = (sub: string) =>
      ({
        entry: { person: { sub, seat: null } },
        pos: { x: 500, y: 400 },
        isYou: false,
        walking: false,
        facing: "up",
      }) as never;
    drawPlasters(ctx, [person("budi"), person("ana")], room, 2_000);
    expect(ctx.calls.fills).toBeGreaterThan(0);
    const after = fakeContext();
    drawPlasters(after, [person("budi")], room, 30_000);
    expect(after.calls.fills).toBe(0);
  });

  test("a candy taken elsewhere leaves the same count here; the last one starts the joke refill", () => {
    const { room, object } = one("cafe", "candyjar");
    setPlayFrame(frameIn(room));
    replayProp(room, playEvent(object, { n: 5 }), "me", 1_000);
    expect(kitState(room.id, object.id).jar).toEqual({ left: 4, emptyAt: null });
    replayProp(room, playEvent(object, { n: 1 }), "me", 2_000);
    expect(kitState(room.id, object.id).jar).toEqual({ left: 0, emptyAt: 2_000 });
    replayProp(room, playEvent(object, { n: 0 }), "me", 3_000);
    expect(kitState(room.id, object.id).jar).toEqual({ left: 0, emptyAt: 2_000 });
  });

  test("a print job comes out the same for everyone: same page, same jam", () => {
    const { room, object } = one("library", "printer");
    setPlayFrame(frameIn(room, { you: "ana", self: object.stand }));
    const sent: { seed: string }[] = [];
    setPlaySender((data) => sent.push(data as { seed: string }));
    run(room, object);
    const mine = { ...kitState(room.id, object.id).job! };
    resetOfficeKit();
    replayProp(room, playEvent(object, { sub: "ana", seed: sent[0]!.seed }), "me", mine.at);
    const theirs = kitState(room.id, object.id).job!;
    expect({ jam: theirs.jam, page: theirs.page }).toEqual({ jam: mine.jam, page: mine.page });
  });

  test("a drawer opened elsewhere opens the same drawer here", () => {
    const { room, object } = one("meeting", "filecabinet");
    replayProp(room, playEvent(object, { seed: "42" }), "me", 1_000);
    const a = kitState(room.id, object.id).drawer!;
    resetOfficeKit();
    replayProp(room, playEvent(object, { seed: "42" }), "me", 1_000);
    expect(kitState(room.id, object.id).drawer).toEqual(a);
    expect(a.drawer).toBeGreaterThanOrEqual(0);
    expect(a.drawer).toBeLessThan(3);
  });
});

describe("the feat", () => {
  test("four different kinds earn Office regular once; one kind used again does not", () => {
    const sent: { kind: string; id?: string }[] = [];
    setPlaySender((data) => sent.push(data as { kind: string; id?: string }));
    const uses = [one("hallway", "sanitizer"), one("hallway", "sanitizerstand"), one("hallway", "candyjar")];
    for (const { room, object } of uses) {
      setPlayFrame(frameIn(room, { self: object.stand }));
      run(room, object);
    }
    expect(sent.some((data) => data.kind === "feat")).toBe(false);
    expect(readPlay<string[]>("officeKit", [])).toEqual(["sanitizer", "candyjar"]);
    for (const [roomId, bind] of [
      ["hallway", "printer"],
      ["office", "filecabinet"],
    ] as const) {
      const { room, object } = one(roomId, bind);
      setPlayFrame(frameIn(room, { self: object.stand }));
      run(room, object);
    }
    expect(sent.filter((data) => data.kind === "feat")).toEqual([{ kind: "feat", id: "office-kit" }]);
  });
});

describe("pure logic", () => {
  test("the bottle empties a tenth a press, never below empty, and fills back up slowly", () => {
    let gel = pressGel(undefined, 0).gel;
    expect(gel.level).toBeCloseTo(0.9);
    for (let i = 0; i < 9; i++) gel = pressGel(gel, 0).gel;
    expect(gel.level).toBeCloseTo(0);
    const dry = pressGel(gel, 0);
    expect(dry.squirted).toBe(false);
    expect(dry.gel.level).toBeCloseTo(0);
    expect(gelLevel(gel, GEL_REFILL_MS / 2)).toBeCloseTo(0.5);
    expect(gelLevel(gel, GEL_REFILL_MS * 3)).toBe(1);
  });

  test("the jar holds twelve; empty, it says when it refills, then refills", () => {
    let jar = jarNow(undefined, 0);
    for (let i = 0; i < JAR_FULL; i++) jar = takeCandy(jar, 1_000)!;
    expect(jar).toEqual({ left: 0, emptyAt: 1_000 });
    expect(takeCandy(jar, 2_000)).toBeNull();
    expect(refillIn(jar, 2_000)).toBe(JAR_REFILL_MS - 1_000);
    expect(jarNow(jar, 1_000 + JAR_REFILL_MS)).toEqual({ left: JAR_FULL, emptyAt: null });
    expect(CANDIES.length).toBeGreaterThan(5);
  });

  test("a print job scans, feeds, rests in the tray, then is gone; a jam stops the page part way", () => {
    expect(printPhase(-1, false).phase).toBe("idle");
    expect(printPhase(SCAN_MS / 2, false)).toEqual({ phase: "scan", k: 0.5 });
    expect(printPhase(SCAN_MS + FEED_MS / 2, false)).toMatchObject({ phase: "feed", k: 0.5 });
    expect(printPhase(SCAN_MS + FEED_MS * 0.9, true)).toMatchObject({ phase: "feed", k: JAM_AT });
    expect(printPhase(SCAN_MS + FEED_MS + 10, false).phase).toBe("done");
    expect(printPhase(SCAN_MS + FEED_MS + PAGE_STAYS_MS + 1, false).phase).toBe("idle");
    expect(printBusy(SCAN_MS)).toBe(true);
    expect(printBusy(SCAN_MS + FEED_MS)).toBe(false);
  });

  test("the printer tells its news once: the page, or PC LOAD LETTER", () => {
    const job = { at: 0, jam: false, page: 2, told: false };
    expect(printerNews(job, SCAN_MS)).toBeNull();
    expect(printerNews(job, SCAN_MS + FEED_MS + 1)).toBe(`📄 Test page: ${TEST_PAGES[2]}`);
    expect(printerNews(job, SCAN_MS + FEED_MS + 2)).toBeNull();
    const jam = { at: 0, jam: true, page: 0, told: false };
    expect(printerNews(jam, SCAN_MS + FEED_MS * JAM_AT + 1)).toContain("PC LOAD LETTER");
  });

  test("the pump presses in and springs back; the lid lifts and settles", () => {
    expect(pressDepth(-1, false)).toBe(0);
    expect(pressDepth(90, false)).toBeCloseTo(1);
    expect(Math.abs(pressDepth(800, false))).toBeLessThan(0.01);
    expect(pressDepth(100, true)).toBe(1);
    expect(lidPose(300, false).lift).toBeGreaterThan(4);
    expect(lidPose(2_000, false)).toEqual({ lift: 0, tilt: 0 });
  });
});
