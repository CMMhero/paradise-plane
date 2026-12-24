import { roomById } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { createDirector, createRoam, roam, springTo, type Shot, type Spring } from "./camera-director";
import { cameraFor, type Camera } from "./lobby-state";

const room = roomById("hallway");
const view = { width: 900, height: 600 };
const INSET = 68;
const at = { x: room.size.width / 2, y: room.size.height / 2 };
const base = (p = at, zoom = 1) => cameraFor(room, view, p, INSET, zoom);
const shot = (over: Partial<Shot> = {}): Shot => ({
  room,
  view,
  dt: 16,
  reducedMotion: false,
  base: base(),
  inset: INSET,
  zoom: 1,
  pinching: false,
  cinema: null,
  watched: null,
  me: at,
  look: null,
  ...over,
});
const film = { frame: "off", smooth: true } as const;
const centre = (camera: Camera) => ({
  x: camera.x + view.width / 2 / camera.scale,
  y: camera.y + view.height / 2 / camera.scale,
});

describe("the camera spring", () => {
  test("takes the same path at 30 and 120 frames a second, and never overshoots", () => {
    const run = (dt: number) => {
      const s: Spring = { x: 0, v: 0 };
      let most = 0;
      for (let t = 0; t < 2_000 - 1e-6; t += dt) {
        springTo(s, 100, 0, 5, dt);
        most = Math.max(most, s.x);
      }
      return { ...s, most };
    };
    const slow = run(1000 / 30);
    const fast = run(1000 / 120);
    expect(slow.x).toBeCloseTo(fast.x, 6);
    expect(slow.x).toBeGreaterThan(99);
    expect(slow.most).toBeLessThanOrEqual(100);
  });

  test("keeps up with a goal that walks, without trailing behind", () => {
    const s: Spring = { x: 0, v: 0 };
    let goal = 0;
    for (let i = 0; i < 300; i += 1) {
      goal += 160 * 0.016;
      springTo(s, goal, 160, 5, 16);
    }
    expect(s.x).toBeCloseTo(goal, 2);
  });
});

describe("the camera director", () => {
  test("stays out of the way while nothing asks for it", () => {
    const director = createDirector();
    expect(director.frame(shot())).toBeNull();
    expect(director.bars()).toBeNull();
  });

  test("starts from the usual camera, glides to whoever is watched and leads them as they walk", () => {
    const director = createDirector();
    director.frame(shot());
    const them = { x: at.x - 300, y: at.y };
    const first = director.frame(shot({ watched: { sub: "ana", pos: them } }))!;
    expect(Math.abs(first.x - base().x) * first.scale).toBeLessThan(6);
    let camera = first;
    let step = 0;
    for (let i = 0; i < 200; i += 1) {
      const next = director.frame(shot({ watched: { sub: "ana", pos: them } }))!;
      step = Math.max(step, Math.abs(next.x - camera.x));
      camera = next;
    }
    // Never a jump: the fastest frame of a 300 unit glide.
    expect(step).toBeLessThan(14);
    expect(centre(camera).x).toBeCloseTo(them.x, 0);
    for (let i = 0; i < 120; i += 1) {
      them.x += 160 * 0.016;
      camera = director.frame(shot({ watched: { sub: "ana", pos: them } }))!;
    }
    expect(centre(camera).x - them.x).toBeGreaterThan(20);
    expect(centre(camera).x - them.x).toBeLessThan(65);
  });

  test("uneven updates of their place do not shake it", () => {
    const director = createDirector();
    const them = { x: at.x - 300, y: at.y };
    director.frame(shot());
    const steps: number[] = [];
    let last: Camera | null = null;
    for (let i = 0; i < 300; i += 1) {
      them.x += (i % 2 ? 1.6 : 0.4) * 160 * 0.016;
      const next = director.frame(shot({ watched: { sub: "ana", pos: { ...them } } }))!;
      // Once settled, and well before the wall slows it.
      if (i > 150 && i < 240) steps.push(next.x - last!.x);
      last = next;
    }
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.5);
  });

  test("slows down before the wall instead of stopping dead at it", () => {
    const director = createDirector();
    const them = { x: at.x - 300, y: at.y };
    director.frame(shot());
    let last: Camera | null = null;
    let step = 0;
    let jolt = 0;
    for (let i = 0; i < 420; i += 1) {
      them.x = Math.min(room.size.width - 20, them.x + 160 * 0.016);
      const next = director.frame(shot({ watched: { sub: "ana", pos: { ...them } } }))!;
      const now = last ? next.x - last.x : 0;
      if (i > 150) jolt = Math.max(jolt, Math.abs(now - step));
      step = now;
      last = next;
    }
    expect(jolt).toBeLessThan(0.3);
    expect(Math.abs(step)).toBeLessThan(0.05);
  });

  test("never shows past the walls, whatever the frame", () => {
    for (const frame of ["off", "scope", "tall"] as const) {
      const director = createDirector();
      const corner = { x: 5, y: 5 };
      let camera: Camera | null = null;
      for (let i = 0; i < 400; i += 1)
        camera = director.frame(shot({ cinema: { frame, smooth: true }, me: corner, base: base(corner) }));
      const bars = director.bars() ?? { x: 0, y: 0, w: view.width, h: view.height };
      expect(camera!.x + bars.x / camera!.scale).toBeGreaterThanOrEqual(-0.01);
      expect(camera!.y + bars.y / camera!.scale).toBeGreaterThanOrEqual(-0.01);
    }
  });

  test("hands back to the usual camera once it is home, without a jump, also while you walk", () => {
    const director = createDirector();
    const me = { ...at };
    director.frame(shot());
    for (let i = 0; i < 100; i += 1)
      director.frame(shot({ watched: { sub: "ana", pos: { x: 200, y: 200 } }, zoom: 1.35 }));
    let camera: Camera | null = null;
    let next: Camera | null = camera;
    let frames = 0;
    do {
      camera = next;
      me.x += 150 * 0.016;
      next = director.frame(shot({ base: base(me), me }));
      frames += 1;
    } while (next && frames < 400);
    expect(frames).toBeLessThan(200);
    expect(Math.abs(camera!.x - base(me).x) * camera!.scale).toBeLessThan(4);
    expect(camera!.scale / base().scale).toBeCloseTo(1, 2);
  });

  test("in cinematic mode a room it opens in starts on you, and the bars ease in after", () => {
    const director = createDirector();
    const first = director.frame(shot({ cinema: film }))!;
    expect(centre(first).x).toBeCloseTo(at.x, 0);
    expect(director.bars()).toBeNull();
    director.frame(shot({ cinema: { frame: "tall", smooth: true } }));
    const early = director.bars()!.w;
    for (let i = 0; i < 200; i += 1) director.frame(shot({ cinema: { frame: "tall", smooth: true } }));
    expect(early).toBeGreaterThan(director.bars()!.w);
    expect(director.bars()!.w / director.bars()!.h).toBeCloseTo(9 / 16, 2);
  });

  test("a free look is shown as it is, where a drag of the usual camera would put it", () => {
    const director = createDirector();
    const before = director.frame(shot({ cinema: film }))!;
    // What the canvas hands over at the start of a drag: the middle of the view above the bar.
    const look = {
      x: before.x + view.width / 2 / before.scale,
      y: before.y + (view.height - INSET) / 2 / before.scale,
    };
    const after = director.frame(shot({ cinema: film, look }))!;
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
  });

  test("reduced motion cuts, there and back", () => {
    const director = createDirector();
    director.frame(shot({ reducedMotion: true }));
    const them = { x: at.x - 300, y: at.y };
    const camera = director.frame(shot({ reducedMotion: true, watched: { sub: "ana", pos: them } }))!;
    expect(centre(camera).x).toBeCloseTo(them.x, 5);
    expect(director.frame(shot({ reducedMotion: true }))).toBeNull();
  });
});

describe("the free camera's motion", () => {
  const keep = (p: { x: number; y: number }) => ({ x: Math.min(1_000, Math.max(0, p.x)), y: p.y });

  test("a key pushes it and it glides on after, then stops", () => {
    const r = createRoam();
    let look = { x: 100, y: 0 };
    for (let i = 0; i < 30; i += 1) look = roam(r, look, { x: 1, y: 0 }, false, 16, 1, keep)!;
    const let_go = look.x;
    let last: { x: number; y: number } | null = look;
    let frames = 0;
    while (last && frames < 500) {
      look = last;
      last = roam(r, look, { x: 0, y: 0 }, false, 16, 1, keep);
      frames += 1;
    }
    expect(look.x - let_go).toBeGreaterThan(20);
    expect(frames).toBeLessThan(200);
  });

  test("the drift is slow and turns round at the wall", () => {
    const r = createRoam();
    let look = { x: 995, y: 0 };
    let far = 0;
    for (let i = 0; i < 1_200; i += 1) {
      look = roam(r, look, { x: 0, y: 0 }, true, 16, 1, keep) ?? look;
      far = Math.max(far, look.x);
    }
    expect(far).toBeLessThanOrEqual(1_000);
    expect(look.x).toBeLessThan(900);
    expect(look.x).toBeGreaterThan(400);
  });
});

test("with a panel docked on the right the one watched is centred in what is left of the room", () => {
  const director = createDirector();
  const watched = { sub: "ana", pos: at };
  const camera = director.frame(shot({ watched, reducedMotion: true, insetRight: 300 }))!;
  expect((at.x - camera.x) * camera.scale).toBeCloseTo((view.width - 300) / 2, 0);
});
