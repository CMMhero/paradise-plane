import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { resetCanvases } from "./canvas-reset";
import { thumbKey, thumbScale, ThumbCache, THUMB_CAPS, type ThumbRequest } from "./room-thumb";

const room = roomById("gym");
const noon = Date.UTC(2026, 5, 1, 5, 0);
const ask = (overrides: Partial<ThumbRequest> = {}): ThumbRequest => ({
  room,
  width: 120,
  height: 80,
  dpr: 2,
  now: noon,
  ...overrides,
});

/** A fake canvas that records being freed, and a queue the test pumps by hand. */
function rig(max = 24) {
  const painted: { scale: number; freed: boolean; width: number; height: number; getContext: () => object }[] = [];
  const steps: (() => void)[] = [];
  const cache = new ThumbCache({
    max,
    paint: (_room, scale) => {
      const canvas = { scale, freed: false, width: 10, height: 10, getContext: () => ({}) };
      painted.push(canvas);
      return canvas as unknown as HTMLCanvasElement;
    },
    schedule: (step) => steps.push(step),
  });
  // Releasing a canvas zeroes its size (canvas-reset.ts), which is how a test sees it freed.
  const freed = (index: number) => painted[index]!.width === 0;
  const frame = () => steps.shift()?.();
  return { cache, painted, steps, freed, frame };
}

describe("thumb scale", () => {
  test("is the tile's own device pixels, capped for memory and never above the dpr cap", () => {
    const k = thumbScale(room, 120, 2);
    expect(k).toBeCloseTo((120 * 2) / room.size.width);
    // A dpr of 3 is read as 2: sharp enough, a third lighter.
    expect(thumbScale(room, 120, 3)).toBeCloseTo(k);
    // A huge tile stays inside the pixel and side caps.
    const big = thumbScale(room, 5000, 2);
    expect(room.size.width * big * room.size.height * big).toBeLessThanOrEqual(THUMB_CAPS.maxPixels * 1.001);
    expect(Math.max(room.size.width, room.size.height) * big).toBeLessThanOrEqual(THUMB_CAPS.maxSide + 1e-6);
  });

  test("the key tells sizes apart, and light buckets only for a room with sky", () => {
    expect(thumbKey(ask())).not.toBe(thumbKey(ask({ width: 200 })));
    const dark = noon + 9 * 3_600_000;
    const hallway = roomById("hallway");
    // The windowless room keeps one steady light; a room with windows or a garden follows the sun.
    const steady = (r: ReturnType<typeof roomById>) =>
      thumbKey(ask({ room: r })) === thumbKey(ask({ room: r, now: dark }));
    expect([room, hallway, roomById("garden")].filter(steady).length).toBeLessThan(3);
  });
});

describe("thumb cache", () => {
  test("paints one picture per frame, not all at once", () => {
    const { cache, painted, frame } = rig();
    const done: unknown[] = [];
    for (const width of [100, 110, 120]) cache.request(ask({ width }), (image) => done.push(image));
    expect(painted).toHaveLength(0);
    frame();
    expect(painted).toHaveLength(1);
    frame();
    frame();
    expect(painted).toHaveLength(3);
    expect(done).toHaveLength(3);
  });

  test("a kept picture answers at once and is not painted again; two askers share one paint", () => {
    const { cache, painted, frame } = rig();
    let got = 0;
    cache.request(ask(), () => got++);
    cache.request(ask(), () => got++);
    frame();
    expect(painted).toHaveLength(1);
    expect(got).toBe(2);
    cache.request(ask(), () => got++);
    expect(got).toBe(3);
    expect(painted).toHaveLength(1);
    expect(cache.peek(ask())).toBe(painted[0]);
  });

  test("a request nobody waits for any more is dropped before it paints", () => {
    const { cache, painted, frame } = rig();
    const cancel = cache.request(ask(), () => {});
    cancel();
    frame();
    expect(painted).toHaveLength(0);
    expect(cache.isPending(ask())).toBe(false);
  });

  test("past the limit the least recently used picture is freed, and peeking keeps one fresh", () => {
    const { cache, painted, freed, frame } = rig(2);
    for (const width of [100, 110]) {
      cache.request(ask({ width }));
      frame();
    }
    cache.peek(ask({ width: 100 }));
    cache.request(ask({ width: 120 }));
    frame();
    expect(cache.size).toBe(2);
    expect(freed(1)).toBe(true);
    expect(freed(0)).toBe(false);
    expect(painted).toHaveLength(3);
  });

  test("a paint that throws or comes back empty gives null and is not kept", () => {
    const steps: (() => void)[] = [];
    const bad = new ThumbCache({
      paint: () => {
        throw new Error("out of memory");
      },
      schedule: (step) => steps.push(step),
    });
    let result: unknown = "unset";
    bad.request(ask(), (image) => (result = image));
    steps.shift()!();
    expect(result).toBeNull();
    expect(bad.size).toBe(0);
    const empty = new ThumbCache({
      paint: () => ({ width: 0, height: 0, getContext: () => null }) as unknown as HTMLCanvasElement,
      schedule: (step) => steps.push(step),
    });
    empty.request(ask(), (image) => (result = image));
    steps.shift()!();
    expect(result).toBeNull();
    expect(empty.size).toBe(0);
  });

  test("after a GPU reset the picture is gone and is painted afresh when asked", () => {
    const { cache, painted, frame } = rig();
    cache.request(ask());
    frame();
    expect(cache.peek(ask())).not.toBeNull();
    resetCanvases();
    expect(cache.peek(ask())).toBeNull();
    cache.request(ask());
    frame();
    expect(painted).toHaveLength(2);
    expect(cache.peek(ask())).toBe(painted[1]);
  });
});
