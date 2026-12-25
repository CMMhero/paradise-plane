import { forFeet, isBlocked, roomById, type LobbyRoomId } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import type { DrawPerson } from "./lobby-draw";
import { angleDiff } from "./ease";
import { restingSpot, petStateAt, PET_AREAS, ROOM_PETS } from "./pets";
import {
  lookAt,
  LOOK_MAX,
  LOOK_RANGE,
  PAT_MS,
  PAT_RANGE,
  PetLayer,
  patPetNear,
  setActivePetLayer,
  type PetDraw,
} from "./pets-layer";
import { R } from "./pets-rig";

const T0 = Date.UTC(2026, 11, 16, 3, 0, 0);
const WIDE = { x0: 0, y0: 0, x1: 4000, y1: 4000 };

const personAt = (x: number, y: number): DrawPerson =>
  ({
    entry: { person: { sub: "p" } },
    pos: { x, y },
    isYou: true,
    walking: false,
    facing: "down",
  }) as unknown as DrawPerson;

function run(
  layer: PetLayer,
  from: number,
  ms: number,
  people: DrawPerson[],
  extra: Partial<Parameters<PetLayer["frame"]>[0]> = {},
) {
  let frame = layer.frame({
    t: from,
    now: from,
    dtMs: 33,
    people,
    self: null,
    reducedMotion: false,
    taken: new Set(),
    view: WIDE,
    ...extra,
  });
  for (let t = from + 33; t <= from + ms; t += 33)
    frame = layer.frame({
      t,
      now: t,
      dtMs: 33,
      people,
      self: null,
      reducedMotion: false,
      taken: new Set(),
      view: WIDE,
      ...extra,
    });
  return frame;
}

describe("PetLayer", () => {
  test("a room without pets has an empty layer", () => {
    expect(new PetLayer(roomById("pantry")).size).toBe(0);
  });

  test("with nobody around, pets are exactly where the shared schedule says", () => {
    for (const id of Object.keys(PET_AREAS) as LobbyRoomId[]) {
      const layer = new PetLayer(roomById(id));
      const frame = run(layer, T0, 2_000, []);
      for (const d of frame.items) {
        const s = petStateAt(d.pet, T0 + 1_980);
        expect([d.x, d.y], d.pet.id).toEqual([s.x, s.y]);
      }
    }
  });

  test("a following pet stays finite across stalled frames (a hidden tab)", () => {
    const layer = new PetLayer(roomById("lounge"));
    const first = layer.frameData.items[0]!;
    let at = T0;
    let prev = { x: 0, y: 0 };
    let primed = false;
    for (let i = 0; i < 4_000; i++) {
      const s = petStateAt(first.pet, at);
      const stall = i % 500 === 499;
      const dt = stall ? 60_000 : 16;
      at += dt;
      const frame = layer.frame({
        t: at,
        now: at,
        dtMs: dt,
        people: [personAt(s.x + 70, s.y + 10)],
        self: null,
        reducedMotion: false,
        taken: new Set(),
        view: WIDE,
      });
      const d = frame.items.find((item) => item.pet === first.pet)!;
      expect(Number.isFinite(d.x) && Number.isFinite(d.y)).toBe(true);
      prev = { x: d.x, y: d.y };
      primed = true;
    }
    expect(primed && prev.x >= 0).toBe(true);
  });

  test("pets that follow someone stay on a short leash, on the floor and out of blocks", () => {
    for (const id of Object.keys(PET_AREAS) as LobbyRoomId[]) {
      const room = roomById(id);
      const layer = new PetLayer(room);
      for (let i = 0; i < 40; i++) {
        const t = T0 + i * 47_000;
        const s = petStateAt(layer.frameData.items[0]!.pet, t);
        const frame = run(layer, t, 3_000, [personAt(s.x + 80, s.y + 10)]);
        for (const d of frame.items) {
          const base = petStateAt(d.pet, t + 2_970);
          expect(Math.hypot(d.x - base.x, d.y - base.y), d.pet.id).toBeLessThanOrEqual(120 + 30);
          // On or off the sofa it naps on, it is over the sofa.
          const nap = PET_AREAS[id]!.naps.some((n) => n.kind === "seat" && Math.hypot(n.x - d.x, n.y - d.y) < 60);
          expect(!nap && isBlocked(forFeet(room), d), d.pet.id).toBe(false);
        }
      }
    }
  });

  test("a pat shows a heart (or a cat's snub), the name, and turns the pet to you, then wears off", () => {
    const layer = new PetLayer(roomById("garden"));
    let frame = run(layer, T0, 100, []);
    const dog = frame.items.find((d) => d.pet.species === "dog")!;
    const me = { x: dog.x, y: dog.y + 40 };
    expect(layer.pat(dog.pet.id, me, T0 + 100)).toBe(true);
    frame = run(layer, T0 + 133, 300, []);
    const after = frame.items.find((d) => d.pet.id === dog.pet.id)!;
    expect(after.heart).toBeGreaterThan(0);
    expect(after.refused).toBe(false);
    expect(after.tag).toBe(true);
    expect(after.facing).toBe("down");
    frame = run(layer, T0 + 500, PAT_MS, []);
    expect(frame.items.find((d) => d.pet.id === dog.pet.id)!.heart).toBe(-1);
  });

  test("dogs never refuse; cats sometimes do", () => {
    const layer = new PetLayer(roomById("garden"));
    run(layer, T0, 100, []);
    let catRefused = 0;
    for (let i = 0; i < 200; i++) {
      const now = T0 + i * 3_000;
      for (const d of layer.frameData.items) {
        layer.pat(d.pet.id, { x: d.x, y: d.y + 30 }, now);
        layer.frame({
          t: now,
          now,
          dtMs: 33,
          people: [],
          self: null,
          reducedMotion: false,
          taken: new Set(),
          view: WIDE,
        });
      }
      for (const d of layer.frameData.items) {
        if (d.pet.species === "dog") expect(d.refused).toBe(false);
        else if (d.refused) catRefused++;
      }
    }
    expect(catRefused).toBeGreaterThan(0);
    expect(catRefused).toBeLessThan(200);
  });

  test("a tap on a pet in reach pats it; one further off walks you over and pats on arrival", () => {
    const layer = new PetLayer(roomById("lounge"));
    run(layer, T0, 100, []);
    const d = layer.frameData.items[0]!;
    const controls = {
      target: null as { x: number; y: number } | null,
      route: null as unknown,
      aim: null as { x: number; y: number } | null,
    };
    expect(layer.tap({ x: d.x + 2, y: d.y - 8 }, { x: d.x + 20, y: d.y }, controls, T0)).toBe(true);
    expect(controls.target).toBeNull();
    expect(
      layer.frame({
        t: T0 + 133,
        now: T0 + 133,
        dtMs: 33,
        people: [],
        self: null,
        reducedMotion: false,
        taken: new Set(),
        view: WIDE,
      }).items[0]!.heart,
    ).toBeGreaterThanOrEqual(0);

    const later = T0 + 10_000;
    run(layer, later - 200, 200, []);
    const now = layer.frameData.items[0]!;
    expect(layer.tap({ x: now.x, y: now.y - 8 }, { x: now.x + 400, y: now.y }, controls, later)).toBe(true);
    expect(controls.target).not.toBeNull();
    // Arrive next to the pet: the pat happens and the walk ends.
    layer.steer({ x: now.x + PAT_RANGE - 5, y: now.y }, controls, false, later + 50);
    expect(controls.target).toBeNull();
  });

  test("steering by key drops a walk over to a pet", () => {
    const layer = new PetLayer(roomById("lounge"));
    run(layer, T0, 100, []);
    const d = layer.frameData.items[0]!;
    const controls = {
      target: null as { x: number; y: number } | null,
      route: null as unknown,
      aim: null as { x: number; y: number } | null,
    };
    layer.tap({ x: d.x, y: d.y - 8 }, { x: d.x + 400, y: d.y }, controls, T0);
    const target = controls.target;
    layer.steer({ x: d.x + 390, y: d.y }, controls, true, T0 + 30);
    expect(controls.target).toBe(target);
    layer.steer({ x: d.x + PAT_RANGE - 5, y: d.y }, controls, false, T0 + 60);
    // Dropped: arriving later pats nothing and leaves the target alone.
    expect(controls.target).toBe(target);
  });

  test("taps beside a pet miss it", () => {
    const layer = new PetLayer(roomById("lounge"));
    run(layer, T0, 100, []);
    const d = layer.frameData.items[0]!;
    expect(layer.petAt({ x: d.x + 60, y: d.y })).toBeNull();
    expect(layer.petAt({ x: d.x, y: d.y - 10 })?.id).toBe(d.pet.id);
  });

  test("reduced motion holds each pet still on its resting spot", () => {
    const layer = new PetLayer(roomById("rest"));
    const a = run(layer, T0, 300, [], { reducedMotion: true }).items[0]!;
    const spot = restingSpot(a.pet);
    expect([a.x, a.y, a.phase]).toEqual([spot.at.x, spot.at.y, 0]);
    const b = run(layer, T0 + 60_000, 300, [], { reducedMotion: true }).items[0]!;
    expect([b.x, b.y]).toEqual([a.x, a.y]);
  });

  test("a cat napping on a taken seat curls up beside it", () => {
    const room = roomById("rest");
    const layer = new PetLayer(room);
    const frame = run(layer, T0, 300, [], { reducedMotion: true, taken: new Set(["sofa-3"]) });
    const cat = frame.items[0]!;
    expect(cat.pose).toBe("sleep");
    expect(Math.abs(cat.x - 252)).toBe(26);
  });

  test("off-screen pets are marked invisible", () => {
    const layer = new PetLayer(roomById("garden"));
    const frame = run(layer, T0, 100, [], { view: { x0: -900, y0: -900, x1: -800, y1: -800 } });
    expect(frame.items.every((d) => !d.visible)).toBe(true);
  });

  test("E pats the nearest pet through the active layer, and only while it is the active one", () => {
    const layer = new PetLayer(roomById("lounge"));
    run(layer, T0, 100, []);
    const d = layer.frameData.items[0]!;
    setActivePetLayer(layer);
    expect(patPetNear({ x: d.x + 10, y: d.y }, T0 + 200)).toBe(true);
    expect(patPetNear({ x: d.x + 500, y: d.y }, T0 + 200)).toBe(false);
    const other = new PetLayer(roomById("cafe"));
    setActivePetLayer(other);
    setActivePetLayer(null, layer); // the old canvas unmounting must not clear the new one
    expect(patPetNear({ x: d.x + 10, y: d.y }, T0 + 300)).toBe(false);
    setActivePetLayer(null, other);
  });
});

test("a pet turns its head to the nearest person in range, as far as a neck goes, and not to one behind it", () => {
  const at = (x: number, y: number) => [{ pos: { x, y } }];
  expect(lookAt(100, 100, 0, at(140, 100))).toBeCloseTo(0);
  expect(lookAt(100, 100, 0, at(130, 130))).toBeCloseTo(Math.PI / 4);
  expect(lookAt(100, 100, 0, at(100, 130))).toBe(LOOK_MAX);
  expect(lookAt(100, 100, Math.PI, at(80, 90))).toBeCloseTo(Math.atan2(10, 20));
  expect(lookAt(100, 100, 0, at(60, 100))).toBeNull();
  expect(lookAt(100, 100, 0, at(100 + LOOK_RANGE + 1, 100))).toBeNull();
});

describe("what a pet does about people blends in and out", () => {
  const BODY = [R.hipZ, R.shoZ, R.headF, R.headZ, R.tailUp] as const;
  /** The biggest change of any joint, and of the heading and the spot, between two frames 16 ms apart. */
  function watch(layer: PetLayer, id: string, from: number, ms: number, act: (t: number, d: PetDraw) => DrawPerson[]) {
    let joint = 0;
    let turn = 0;
    let step = 0;
    let last: { rig: number[]; heading: number; x: number; y: number } | null = null;
    let people: DrawPerson[] = [];
    for (let t = from; t < from + ms; t += 16) {
      const frame = layer.frame({
        t,
        now: t,
        dtMs: 16,
        people,
        self: null,
        reducedMotion: false,
        taken: new Set(),
        view: WIDE,
      });
      const d = frame.items.find((item) => item.pet.id === id)!;
      const now = { rig: BODY.map((i) => d.motion!.rig[i]!), heading: d.motion!.heading, x: d.x, y: d.y };
      if (last) {
        for (let i = 0; i < BODY.length; i++) joint = Math.max(joint, Math.abs(now.rig[i]! - last.rig[i]!));
        turn = Math.max(turn, Math.abs(angleDiff(last.heading, now.heading)));
        step = Math.max(step, Math.hypot(now.x - last.x, now.y - last.y));
      }
      last = now;
      people = act(t, d);
    }
    return { joint, turn, step };
  }

  test("pats at any moment never make a pet jump, and it catches up with its day afterwards", () => {
    for (const id of ["bolu", "belang"]) {
      const layer = new PetLayer(roomById("garden"));
      let next = T0 + 500;
      const seen = watch(layer, id, T0, 60_000, (t, d) => {
        if (t >= next && t < T0 + 45_000) {
          layer.pat(id, { x: d.x + 20, y: d.y + 25 }, t);
          next = t + 5_300;
        }
        return [];
      });
      expect(seen.joint, id).toBeLessThan(1.5);
      expect(seen.turn, id).toBeLessThan(0.25);
      expect(seen.step, id).toBeLessThan(6);
      const pet = ROOM_PETS.find((p) => p.id === id)!;
      const s = petStateAt(pet, T0 + 60_000 - 8);
      const d = layer.frameData.items.find((item) => item.pet.id === id)!;
      expect(Math.hypot(d.x - s.x, d.y - s.y), id).toBeLessThan(5);
    }
  });

  test("a tab that slept wakes with the same body a fresh one shows", () => {
    const old = new PetLayer(roomById("lounge"));
    run(old, T0, 3_000, [personAt(600, 500)]);
    old.pat("mochi", { x: 600, y: 500 }, T0 + 3_000);
    const later = T0 + 3_600_000 + 7_000;
    const input = {
      t: later,
      now: later,
      dtMs: 3_600_000,
      people: [],
      self: null,
      reducedMotion: false,
      taken: new Set<string>(),
      view: WIDE,
    };
    const a = old.frame(input).items[0]!;
    const b = new PetLayer(roomById("lounge")).frame({ ...input, dtMs: 16 }).items[0]!;
    expect([a.x, a.y, a.pose]).toEqual([b.x, b.y, b.pose]);
    expect([...a.motion!.rig]).toEqual([...b.motion!.rig]);
    expect([...a.motion!.feet]).toEqual([...b.motion!.feet]);
  });
});
