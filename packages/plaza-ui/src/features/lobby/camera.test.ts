import { roomById } from "@plaza/contracts";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  clampZoom,
  createZoomStore,
  easeZoom,
  pinchZoom,
  readZoom,
  saveZoom,
  stepZoom,
  wheelZoom,
  ZOOM_MAX,
  ZOOM_MIN,
} from "./camera";
import { cameraFor, roomToScreen, screenToRoom } from "./lobby-state";
import { personHit } from "./person-pick";

const lounge = roomById("lounge");

describe("zoom maths", () => {
  test("clamped to the range, and junk falls back to 1", () => {
    expect(clampZoom(10)).toBe(ZOOM_MAX);
    expect(clampZoom(0.1)).toBe(ZOOM_MIN);
    expect(clampZoom(1.3)).toBe(1.3);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  test("steps land on 1 when they cross it, and stop at the ends", () => {
    expect(stepZoom(1, 1)).toBeCloseTo(1.25);
    expect(stepZoom(0.9, 1)).toBe(1);
    expect(stepZoom(1.1, -1)).toBe(1);
    expect(stepZoom(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
    expect(stepZoom(ZOOM_MIN, -1)).toBe(ZOOM_MIN);
  });

  test("wheel down zooms out, up zooms in; lines count like pixels; a trackpad pinch is stronger", () => {
    expect(wheelZoom(1, 100, 0, false)).toBeLessThan(1);
    expect(wheelZoom(1, -100, 0, false)).toBeGreaterThan(1);
    expect(wheelZoom(1, 3, 1, false)).toBeCloseTo(wheelZoom(1, 48, 0, false));
    expect(wheelZoom(1, -10, 0, true)).toBeGreaterThan(wheelZoom(1, -10, 0, false));
    // One huge flick never jumps across the whole range.
    expect(wheelZoom(1, -5000, 0, false)).toBeLessThan(1.5);
  });

  test("pinch scales with the fingers' spread, from the zoom it started at", () => {
    expect(pinchZoom(1, 100, 200)).toBe(2);
    expect(pinchZoom(2, 100, 50)).toBe(1);
    expect(pinchZoom(1, 100, 1000)).toBe(ZOOM_MAX);
    expect(pinchZoom(1.5, 0, 100)).toBe(1.5);
  });

  test("eases towards the target, snaps when close, and snaps at once with reduced motion", () => {
    const next = easeZoom(1, 2, 16, false);
    expect(next).toBeGreaterThan(1);
    expect(next).toBeLessThan(2);
    expect(easeZoom(1.999, 2, 16, false)).toBe(2);
    expect(easeZoom(1, 2, 16, true)).toBe(2);
    let shown = 1;
    for (let i = 0; i < 60; i++) shown = easeZoom(shown, 2, 16, false);
    expect(shown).toBe(2);
  });
});

describe("zoom storage", () => {
  test("remembered per device, and blocked storage never throws", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    };
    expect(readZoom(storage)).toBe(1);
    saveZoom(1.75, storage);
    expect(readZoom(storage)).toBe(1.75);
    store.set("plaza-lobby:zoom", "99");
    expect(readZoom(storage)).toBe(ZOOM_MAX);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readZoom(broken)).toBe(1);
    expect(() => saveZoom(2, broken)).not.toThrow();
  });

  test("the store tells listeners, saves once after a burst, and flags an instant set once", () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const zoom = createZoomStore(1, save, 300);
    const heard = vi.fn();
    zoom.subscribe(heard);
    zoom.set(1.2);
    zoom.set(1.4, { instant: true });
    zoom.set(9);
    expect(zoom.get()).toBe(ZOOM_MAX);
    expect(heard).toHaveBeenCalledTimes(3);
    expect(zoom.takeInstant()).toBe(true);
    expect(zoom.takeInstant()).toBe(false);
    vi.advanceTimersByTime(300);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(ZOOM_MAX);
    vi.useRealTimers();
  });
});

describe("camera with zoom", () => {
  const phone = { width: 390, height: 780 };

  test("zoom 1 is the camera as it was", () => {
    expect(cameraFor(lounge, phone, { x: 400, y: 300 }, 68, 1)).toEqual(
      cameraFor(lounge, phone, { x: 400, y: 300 }, 68),
    );
  });

  test("zoomed in: scale multiplies, the camera follows you and never shows past the walls", () => {
    const base = cameraFor(lounge, phone, { x: 400, y: 300 }, 68);
    const zoomed = cameraFor(lounge, phone, { x: 400, y: 300 }, 68, 2);
    expect(zoomed.scale).toBeCloseTo(base.scale * 2);
    const span = phone.width / zoomed.scale;
    expect(zoomed.x).toBeCloseTo(400 - span / 2);
    const corner = cameraFor(lounge, phone, { x: 0, y: 0 }, 68, 2.5);
    expect(corner).toMatchObject({ x: 0, y: 0 });
    const far = cameraFor(lounge, phone, { x: lounge.size.width, y: lounge.size.height }, 68, 2.5);
    expect(far.x).toBeCloseTo(lounge.size.width - phone.width / far.scale);
    expect(far.y).toBeCloseTo(lounge.size.height - (phone.height - 68) / far.scale);
  });

  test("zoomed out until the room fits: the room is centred, wherever you are", () => {
    const desk = { width: 1400, height: 900 };
    const a = cameraFor(lounge, desk, { x: 10, y: 10 }, 0, 0.6);
    const b = cameraFor(lounge, desk, { x: 1200, y: 800 }, 0, 0.6);
    expect(a).toEqual(b);
    expect(a.x).toBeCloseTo((lounge.size.width - desk.width / a.scale) / 2);
    expect(a.x).toBeLessThan(0);
  });

  test("screen and room points round-trip at any zoom, so taps land where they are drawn", () => {
    for (const z of [0.6, 1, 1.7, 2.5]) {
      const camera = cameraFor(lounge, phone, { x: 500, y: 400 }, 68, z);
      const room = screenToRoom(camera, 123, 456);
      const back = roomToScreen(camera, room.x, room.y);
      expect(back.x).toBeCloseTo(123);
      expect(back.y).toBeCloseTo(456);
    }
  });

  test("a tap on a drawn character hits them at every zoom", () => {
    const people = [{ sub: "b", pos: { x: 520, y: 420 } }];
    for (const z of [0.6, 1, 2.5]) {
      const camera = cameraFor(lounge, phone, { x: 500, y: 400 }, 68, z);
      const body = roomToScreen(camera, 520, 420 - 18);
      expect(personHit(people, screenToRoom(camera, body.x, body.y), "me", camera.scale), `zoom ${z}`).toBe("b");
    }
  });
});
