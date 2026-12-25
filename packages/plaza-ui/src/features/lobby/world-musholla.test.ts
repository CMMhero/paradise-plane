import { nextPrayer, roomById } from "@plaza/contracts";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { THING_ART } from "./room-art-props";
import { minutesOfDay, nextPrayerLine } from "./world-musholla";
import { objectAction, objectHandler, objectVerb } from "./world-objects";
import { resetPlay } from "./world-play";

const musholla = roomById("musholla");
const bound = (bind: string) => musholla.objects.find((object) => object.bind === bind)!;

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  vi.useRealTimers();
  resetPlay();
});

test("every prop in the musholla has still art, a verb of its own and a handler that runs quietly", () => {
  for (const object of musholla.objects.filter((o) => o.kind === "prop")) {
    expect(THING_ART, object.id).toContain(object.bind);
    expect(objectHandler(object), object.id).not.toBeNull();
    expect(objectVerb(object).length, object.id).toBeGreaterThan(3);
  }
  expect(objectVerb(bound("wudhu"))).toBe("Take wudhu");
  expect(objectVerb(bound("kiblat"))).toBe("Check the Kiblat");
  expect(objectVerb(bound("prayertimes"))).toBe("Read the jadwal sholat");
  for (const bind of ["wudhu", "kiblat", "quranshelf", "prayertimes"])
    expect(objectAction(bound(bind)), bind).toBe("run");
});

test("the board names the next prayer from the viewer's own clock", () => {
  vi.setSystemTime(new Date(2026, 11, 21, 12, 0));
  expect(minutesOfDay(Date.now())).toBe(12 * 60);
  expect(nextPrayerLine(Date.now())).toBe("Ashar 15.15");
  vi.setSystemTime(new Date(2026, 11, 21, 23, 30));
  expect(nextPrayerLine(Date.now())).toBe("Subuh 04.25");
  expect(nextPrayer(minutesOfDay(Date.now())).id).toBe("subuh");
});

test("no radio, jukebox or TV handlers apply in the room: nothing there makes sound", () => {
  for (const object of musholla.objects) {
    expect(["radio", "jukebox", "tv", "piano"], object.id).not.toContain(object.bind ?? "");
    expect(object.kind, object.id).not.toBe("tv");
  }
});

test("the room paints: fifteen sajadah under the fifteen seats, in both builds, and every object's art", async () => {
  const { paintMusholla, MUSHOLLA_ART } = await import("./room-art-musholla");
  const { recordingPaint } = await import("./room-art-kit");
  for (const rich of [true, false]) {
    const calls: Parameters<typeof recordingPaint>[0] = [];
    paintMusholla(recordingPaint(calls, rich), musholla);
    expect(calls.length, `rich ${rich}`).toBeGreaterThan(20);
    for (const seat of musholla.seats.filter((one) => one.id.startsWith("rug-"))) {
      // The rug under the seat: a 44 x 88 box that holds the seat's point.
      const rug = calls.find(
        (c) =>
          c.op === "box" &&
          c.w === 44 &&
          c.h === 88 &&
          seat.x >= c.x &&
          seat.x <= c.x + c.w &&
          seat.y >= c.y &&
          seat.y <= c.y + c.h,
      );
      expect(rug, `${seat.id} (rich ${rich})`).toBeDefined();
    }
    for (const object of musholla.objects.filter((o) => MUSHOLLA_ART[o.bind ?? ""])) {
      const out: typeof calls = [];
      MUSHOLLA_ART[object.bind!]!(recordingPaint(out, rich), object);
      expect(out.length, `${object.id} (rich ${rich})`).toBeGreaterThan(0);
    }
  }
});

test("the art runs through the rich painter on a stand-in canvas without throwing, path callbacks included", async () => {
  const { paintMusholla, MUSHOLLA_ART } = await import("./room-art-musholla");
  const { richPaint } = await import("./room-art-kit");
  const touched: string[] = [];
  const handler: ProxyHandler<object> = {
    get: (_t, prop) => {
      if (prop === "canvas") return { width: 100, height: 100 };
      if (typeof prop === "string") touched.push(prop);
      return () => proxy;
    },
    set: () => true,
  };
  const proxy = new Proxy({}, handler);
  const { p, flush } = richPaint(proxy as unknown as CanvasRenderingContext2D, { scale: 1.5 });
  paintMusholla(p, musholla);
  for (const object of musholla.objects) MUSHOLLA_ART[object.bind ?? ""]?.(p, object);
  flush();
  expect(touched).toContain("quadraticCurveTo");
});
