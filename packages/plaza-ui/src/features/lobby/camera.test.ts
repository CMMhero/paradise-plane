import { EDGE_LOOK, edgesOf } from "./room-edges";
import { roomById } from "@plaza/contracts";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  cameraCentre,
  clampLook,
  clampZoom,
  createFollow,
  createPanStore,
  createZoomStore,
  decayGlide,
  dragLook,
  easeZoom,
  pastPanThreshold,
  follow,
  leadLimit,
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

  test("zoomed in: scale multiplies, the camera follows you and looks no further than a strip of the next room", () => {
    const base = cameraFor(lounge, phone, { x: 400, y: 300 }, 68);
    const zoomed = cameraFor(lounge, phone, { x: 400, y: 300 }, 68, 2);
    expect(zoomed.scale).toBeCloseTo(base.scale * 2);
    const span = phone.width / zoomed.scale;
    expect(zoomed.x).toBeCloseTo(400 - span / 2);
    const corner = cameraFor(lounge, phone, { x: 0, y: 0 }, 68, 2.5);
    // The pantry is behind the left wall; the lift and the stairs lead nowhere on this floor.
    expect(corner).toMatchObject({ x: -EDGE_LOOK, y: 0 });
    const far = cameraFor(lounge, phone, { x: lounge.size.width, y: lounge.size.height }, 68, 2.5);
    expect(far.x).toBeCloseTo(lounge.size.width - phone.width / far.scale);
    expect(far.y).toBeCloseTo(lounge.size.height - (phone.height - 68) / far.scale);
  });

  test("zoomed out until the room fits: the room is centered, wherever you are", () => {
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

describe("camera follow", () => {
  const phone = { width: 390, height: 780 };
  const FRAME = 1000 / 60;

  test("starts on you, then settles exactly on you when you stand still", () => {
    const f = createFollow();
    expect(follow(f, { x: 300, y: 200 }, FRAME, false)).toMatchObject({ x: 300, y: 200 });
    const you = { x: 340, y: 230 };
    for (let i = 0; i < 300; i++) follow(f, you, FRAME, false);
    expect(f.x).toBeCloseTo(you.x, 3);
    expect(f.y).toBeCloseTo(you.y, 3);
  });

  test("glides instead of jumping: one frame closes only part of a step", () => {
    const f = createFollow();
    follow(f, { x: 300, y: 200 }, FRAME, false);
    follow(f, { x: 320, y: 200 }, FRAME, false);
    expect(f.x).toBeGreaterThan(300);
    expect(f.x).toBeLessThan(320);
  });

  test("walking steadily, it looks a little ahead of you, never far", () => {
    for (const dt of [FRAME, 1000 / 30]) {
      const f = createFollow();
      const you = { x: 100, y: 300 };
      follow(f, you, dt, false);
      for (let i = 0; i < 200; i++) {
        you.x += (234 * dt) / 1000;
        follow(f, you, dt, false);
      }
      expect(f.x - you.x, `dt ${dt}`).toBeGreaterThan(5);
      expect(f.x - you.x, `dt ${dt}`).toBeLessThan(64);
      expect(f.y).toBeCloseTo(300, 3);
    }
  });

  test("the same walk ends in the same place at 30 and 60 frames a second", () => {
    const run = (dt: number) => {
      const f = createFollow();
      const you = { x: 100, y: 300 };
      follow(f, you, dt, false);
      for (let t = 0; t < 2000; t += dt) {
        you.x = 100 + (234 * Math.min(t, 1000)) / 1000;
        follow(f, you, dt, false);
      }
      return f.x;
    };
    expect(Math.abs(run(FRAME) - run(1000 / 30))).toBeLessThan(2);
  });

  test("a jump (a door, a seat) cuts straight to you", () => {
    const f = createFollow();
    follow(f, { x: 100, y: 100 }, FRAME, false);
    expect(follow(f, { x: 900, y: 600 }, FRAME, false)).toMatchObject({ x: 900, y: 600 });
  });

  test("reduced motion looks straight at you; no one to follow centers the room", () => {
    const f = createFollow();
    follow(f, { x: 100, y: 100 }, FRAME, true);
    expect(follow(f, { x: 130, y: 110 }, FRAME, true)).toMatchObject({ x: 130, y: 110 });
    expect(follow(f, null, FRAME, false)).toBeNull();
  });

  test("taps still round-trip through a followed camera, mid-glide and zoomed", () => {
    const f = createFollow();
    follow(f, { x: 500, y: 400 }, FRAME, false);
    follow(f, { x: 515, y: 404 }, FRAME, false);
    for (const z of [0.6, 1, 2.5]) {
      const camera = cameraFor(lounge, phone, follow(f, { x: 530, y: 408 }, FRAME, false), 68, z);
      const people = [{ sub: "b", pos: { x: 540, y: 420 } }];
      const body = roomToScreen(camera, 540, 420 - 18);
      expect(personHit(people, screenToRoom(camera, body.x, body.y), "me", camera.scale), `zoom ${z}`).toBe("b");
      const back = roomToScreen(camera, screenToRoom(camera, 77.3, 211.9).x, screenToRoom(camera, 77.3, 211.9).y);
      expect(back.x).toBeCloseTo(77.3, 9);
      expect(back.y).toBeCloseTo(211.9, 9);
    }
  });
});

describe("drag to pan", () => {
  const view = { width: 400, height: 300 };

  test("a press becomes a drag only past the threshold", () => {
    expect(pastPanThreshold({ x: 10, y: 10 }, { x: 14, y: 14 })).toBe(false);
    expect(pastPanThreshold({ x: 10, y: 10 }, { x: 17, y: 10 })).toBe(true);
  });

  test("a pan starts from the middle of what you see, and that center gives the same camera back", () => {
    const camera = cameraFor(lounge, view, { x: 300, y: 260 }, 40, 1.5);
    const centre = cameraCentre(camera, view, 40);
    const again = cameraFor(lounge, view, centre, 40, 1.5);
    expect(again.x).toBeCloseTo(camera.x, 6);
    expect(again.y).toBeCloseTo(camera.y, 6);
  });

  test("dragging moves the look against the finger, scaled to room units", () => {
    expect(dragLook({ x: 100, y: 100 }, 20, -10, 2)).toEqual({ x: 90, y: 105 });
  });

  test("the look is clamped to where the camera can center, and a room smaller than the view centers", () => {
    const size = { width: 1000, height: 800 };
    expect(clampLook({ size }, view, 1, 0, { x: -500, y: 5000 })).toEqual({ x: 200, y: 650 });
    expect(clampLook({ size }, view, 1, 0, { x: 500, y: 400 })).toEqual({ x: 500, y: 400 });
    // The bar inset shrinks the shown height.
    expect(clampLook({ size }, view, 1, 100, { x: 500, y: 0 }).y).toBe(100);
    expect(clampLook({ size: { width: 300, height: 200 } }, view, 1, 0, { x: 0, y: 0 })).toEqual({ x: 150, y: 100 });
  });

  test("a clamped look never pushes the camera out of the room", () => {
    const camera = cameraFor(lounge, view, null, 40, 2);
    const look = clampLook({ size: lounge.size, edges: edgesOf(lounge) }, view, camera.scale, 40, {
      x: -9999,
      y: -9999,
    });
    const at = cameraFor(lounge, view, look, 40, 2);
    expect(at.x).toBeCloseTo(-EDGE_LOOK, 6);
    expect(at.y).toBeCloseTo(0, 6);
  });

  test("a flick glides and stops", () => {
    let v = { x: 1, y: -0.5 };
    v = decayGlide(v, 16);
    expect(v.x).toBeGreaterThan(0.9);
    expect(v.x).toBeLessThan(1);
    for (let i = 0; i < 200; i++) v = decayGlide(v, 16);
    expect(v).toEqual({ x: 0, y: 0 });
  });

  test("the store tells listeners only when panning starts or ends (recenter)", () => {
    const pan = createPanStore();
    const listener = vi.fn();
    pan.subscribe(listener);
    expect(pan.get()).toBeNull();
    pan.set({ x: 10, y: 20 });
    pan.set({ x: 11, y: 21 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(pan.get()).toEqual({ x: 11, y: 21 });
    pan.set({ x: Number.NaN, y: 0 });
    expect(pan.get()).toEqual({ x: 11, y: 21 });
    pan.clear();
    pan.clear();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(pan.get()).toBeNull();
  });
});

describe("deep zoom", () => {
  const phone = { width: 390, height: 780 };
  const FRAME = 1000 / 60;

  test("the range reaches 6x and the + steps arrive at it, then stop", () => {
    expect(ZOOM_MAX).toBeGreaterThanOrEqual(6);
    let zoom = 1;
    for (let i = 0; i < 12 && zoom < ZOOM_MAX; i++) zoom = stepZoom(zoom, 1);
    expect(zoom).toBe(ZOOM_MAX);
    expect(stepZoom(zoom, 1)).toBe(ZOOM_MAX);
    // And back out through 1.
    for (let i = 0; i < 20 && zoom > 1; i++) zoom = stepZoom(zoom, -1);
    expect(zoom).toBe(1);
  });

  test("a zoom saved under the old 2.5 cap is still read as it was", () => {
    const storage = { getItem: () => "2.5" };
    expect(readZoom(storage)).toBe(2.5);
  });

  test("the camera lead shrinks with the view so you stay on screen at max zoom", () => {
    const scale = cameraFor(lounge, phone, null, 68, ZOOM_MAX).scale;
    const lead = leadLimit(phone, 68, scale);
    expect(lead).toBeLessThan(64);
    expect(lead).toBeGreaterThan(0);
    expect(leadLimit(phone, 68, 1)).toBe(58.5);
    expect(leadLimit(phone, 68, 0)).toBe(64);
  });

  test("walking fast at max zoom keeps you inside the view and the camera inside the walls", () => {
    const f = createFollow();
    const speed = 160; // room units per second
    let you = { x: 200, y: 300 };
    follow(f, you, FRAME, false);
    for (let i = 0; i < 240; i++) {
      you = { x: you.x + (speed * FRAME) / 1000, y: you.y };
      const cam0 = cameraFor(lounge, phone, f, 68, ZOOM_MAX);
      const focus = follow(f, you, FRAME, false, leadLimit(phone, 68, cam0.scale));
      const cam = cameraFor(lounge, phone, focus, 68, ZOOM_MAX);
      const onScreen = roomToScreen(cam, you.x, you.y);
      expect(onScreen.x).toBeGreaterThan(0);
      expect(onScreen.x).toBeLessThan(phone.width);
      expect(cam.x).toBeGreaterThanOrEqual(0);
      expect(cam.x + phone.width / cam.scale).toBeLessThanOrEqual(lounge.size.width + 1e-6);
    }
  });

  test("panning clamps to the walls at max zoom", () => {
    const scale = cameraFor(lounge, phone, null, 68, ZOOM_MAX).scale;
    const far = clampLook({ size: lounge.size, edges: edgesOf(lounge) }, phone, scale, 68, { x: -500, y: 9999 });
    expect(far.x).toBeCloseTo(phone.width / scale / 2 - EDGE_LOOK);
    expect(far.y).toBeCloseTo(lounge.size.height - (phone.height - 68) / scale / 2);
  });
});

test("a borrowed zoom is the person's to change, is never saved, and gives the old one back", async () => {
  const saved: number[] = [];
  const zoom = createZoomStore(1.5, (value) => saved.push(value), 0);
  const giveBack = zoom.borrow(1);
  expect(zoom.get()).toBe(1);
  zoom.set(2.2);
  expect(zoom.get()).toBe(2.2);
  await new Promise((done) => setTimeout(done, 10));
  giveBack();
  giveBack();
  expect(zoom.get()).toBe(1.5);
  expect(saved).toEqual([]);
  zoom.set(1.8);
  await new Promise((done) => setTimeout(done, 10));
  expect(saved).toEqual([1.8]);
});

test("a card of any shape is filled: beside the room at 100% there is nothing, or the next room", () => {
  for (const id of ["lounge", "hallway", "warehouse", "library"] as const) {
    const room = roomById(id);
    for (const [width, height] of [
      [520, 760],
      [804, 760],
      [1168, 760],
      [1904, 1064],
    ] as const)
      for (const at of [
        { x: 0, y: 0 },
        { x: room.size.width, y: room.size.height },
      ]) {
        const camera = cameraFor(room, { width, height }, at);
        const { left, right, top } = edgesOf(room);
        expect(camera.x, id).toBeGreaterThanOrEqual(-left);
        expect(camera.y, id).toBeGreaterThanOrEqual(-top);
        expect(camera.x + width / camera.scale, id).toBeLessThanOrEqual(room.size.width + right + 0.01);
        expect(camera.y + height / camera.scale, id).toBeLessThanOrEqual(room.size.height + 0.01);
      }
  }
});
