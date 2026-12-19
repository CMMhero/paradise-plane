import { BUBBLE_MS, DEFAULT_AVATAR, MAX_SPEED, roomById, type LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  applyEvent,
  bubbleAt,
  cameraFor,
  createLobbyState,
  emoteAt,
  EMOTE_MS,
  facingOf,
  INTERP_DELAY_MS,
  joystickVector,
  LOCAL_SPEED,
  MIN_SCALE,
  nearestFreeSeat,
  personAt,
  positionAt,
  reconcile,
  screenToRoom,
  seatAt,
  stepLocal,
} from "./lobby-state";
import { tagName } from "./lobby-draw";

const lounge = roomById("lounge");
const library = roomById("library");

const person = (sub: string, x = 100, y = 100, extra: Partial<LobbyPerson> = {}): LobbyPerson => ({
  sub,
  name: sub.toUpperCase(),
  initials: sub.slice(0, 1).toUpperCase(),
  avatar: DEFAULT_AVATAR,
  photo: null,
  x,
  y,
  facing: "down",
  badge: null,
  seat: null,
  idle: false,
  focus: null,
  bubble: null,
  ...extra,
});

const seeded = () => {
  const state = createLobbyState(lounge);
  applyEvent(state, { kind: "snapshot", you: "a", people: [person("a"), person("b", 200, 200)], muted_until: null }, 0);
  return state;
};

describe("applyEvent", () => {
  test("snapshot replaces everything", () => {
    const state = seeded();
    expect(state.you).toBe("a");
    expect([...state.people.keys()]).toEqual(["a", "b"]);
    applyEvent(
      state,
      { kind: "snapshot", you: "a", people: [person("a")], muted_until: "2030-01-01T00:00:00.000Z" },
      10,
    );
    expect([...state.people.keys()]).toEqual(["a"]);
    expect(state.mutedUntil).toBe("2030-01-01T00:00:00.000Z");
  });

  test("join and leave", () => {
    const state = seeded();
    expect(applyEvent(state, { kind: "join", person: person("c") }, 5)).toBe("roster");
    expect(state.people.has("c")).toBe(true);
    expect(applyEvent(state, { kind: "leave", sub: "c" }, 6)).toBe("roster");
    expect(applyEvent(state, { kind: "leave", sub: "c" }, 7)).toBe("none");
  });

  test("update keeps position and bubble, takes the rest", () => {
    const state = seeded();
    applyEvent(state, { kind: "tick", moves: [{ sub: "b", x: 250, y: 260 }] }, 50);
    applyEvent(state, { kind: "update", person: person("b", 0, 0, { idle: true }) }, 60);
    const b = state.people.get("b")!.person;
    expect(b).toMatchObject({ x: 250, y: 260, idle: true });
  });

  test("sitting down moves the person onto the seat at once", () => {
    const state = seeded();
    const seat = lounge.seats[0]!;
    applyEvent(state, { kind: "update", person: person("b", seat.x, seat.y, { seat: seat.id }) }, 60);
    expect(state.people.get("b")!.person).toMatchObject({ x: seat.x, y: seat.y, seat: seat.id });
  });

  test("seat_taken and interactions come back to the caller; an interaction marks both people", () => {
    const state = seeded();
    expect(applyEvent(state, { kind: "seat_taken", seat: "desk-a1" }, 1)).toEqual({ seatTaken: "desk-a1" });
    const change = applyEvent(
      state,
      { kind: "interact", from: "b", to: "a", action: "high-five", at: "2030-01-01T00:00:00.000Z" },
      100,
    );
    expect(change).toEqual({ interaction: { from: "b", to: "a", action: "high-five", fromName: "B" } });
    expect(emoteAt(state.people.get("a")!, 150)?.glyph).toBe("🙌");
    expect(emoteAt(state.people.get("b")!, 150)?.glyph).toBe("🙌");
  });

  test("tick appends samples and ignores unknown people", () => {
    const state = seeded();
    expect(applyEvent(state, { kind: "tick", moves: [{ sub: "zzz", x: 1, y: 1 }] }, 10)).toBe("none");
    expect(applyEvent(state, { kind: "tick", moves: [{ sub: "b", x: 300, y: 200 }] }, 100)).toBe("motion");
    expect(state.people.get("b")!.samples).toHaveLength(2);
  });

  test("muted event", () => {
    const state = seeded();
    expect(applyEvent(state, { kind: "muted", until: "2030-01-01T00:00:00.000Z" }, 1)).toBe("muted");
    expect(state.mutedUntil).toBe("2030-01-01T00:00:00.000Z");
  });
});

describe("interpolation", () => {
  test("midpoint between two ticks, delayed", () => {
    const state = seeded();
    applyEvent(state, { kind: "tick", moves: [{ sub: "b", x: 300, y: 200 }] }, 100);
    // target time = now - delay; samples at t=0 (200,200) and t=100 (300,200)
    const mid = positionAt(state, "b", 50 + INTERP_DELAY_MS)!;
    expect(mid.x).toBeCloseTo(250);
    expect(mid.y).toBeCloseTo(200);
  });

  test("clamps before the first and after the last sample, never extrapolates", () => {
    const state = seeded();
    applyEvent(state, { kind: "tick", moves: [{ sub: "b", x: 300, y: 200 }] }, 100);
    expect(positionAt(state, "b", -1000)).toEqual({ x: 200, y: 200 });
    expect(positionAt(state, "b", 10_000)).toEqual({ x: 300, y: 200 });
    expect(positionAt(state, "nobody", 0)).toBeNull();
  });
});

describe("bubbles and emotes", () => {
  test("a chat bubble expires after BUBBLE_MS", () => {
    const state = seeded();
    const change = applyEvent(
      state,
      { kind: "chat", id: "1", sub: "b", name: "B", text: "hi", at: "2030-01-01T00:00:00.000Z" },
      1000,
    );
    expect(change).toEqual({ chat: { id: "1", sub: "b", name: "B", text: "hi", at: "2030-01-01T00:00:00.000Z" } });
    const entry = state.people.get("b")!;
    expect(bubbleAt(entry, 1000 + BUBBLE_MS - 1)).toBe("hi");
    expect(bubbleAt(entry, 1000 + BUBBLE_MS)).toBeNull();
  });

  test("an emote shows for two seconds", () => {
    const state = seeded();
    applyEvent(state, { kind: "emote", sub: "b", emote: "clap", at: "2030-01-01T00:00:00.000Z" }, 500);
    const entry = state.people.get("b")!;
    expect(emoteAt(entry, 500 + 100)).toEqual({ glyph: "👏", age: 100 });
    expect(emoteAt(entry, 500 + EMOTE_MS)).toBeNull();
  });
});

describe("stepLocal", () => {
  const mid = { x: 400, y: 300 };
  const step = (...args: [typeof mid, Parameters<typeof stepLocal>[2], number]) => stepLocal(lounge, ...args);

  test("moves at local speed", () => {
    const { pos } = step(mid, { dx: 1, dy: 0, target: null }, 1000);
    expect(pos.x - mid.x).toBeCloseTo(LOCAL_SPEED);
    expect(LOCAL_SPEED).toBeLessThan(MAX_SPEED);
  });

  test("a diagonal is no faster than a straight line", () => {
    const { pos } = step(mid, { dx: 1, dy: 1, target: null }, 1000);
    expect(Math.hypot(pos.x - mid.x, pos.y - mid.y)).toBeCloseTo(LOCAL_SPEED);
  });

  test("a joystick pushed halfway walks at half speed", () => {
    const { pos } = step(mid, { dx: 0.5, dy: 0, target: null }, 1000);
    expect(pos.x - mid.x).toBeCloseTo(LOCAL_SPEED / 2);
  });

  test("clamps to the room's walkable area", () => {
    const corner = step({ x: 60, y: 120 }, { dx: -1, dy: -1, target: null }, 1000).pos;
    expect(corner).toEqual({ x: lounge.walk.minX, y: lounge.walk.minY });
    const far = step({ x: lounge.walk.maxX - 20, y: lounge.walk.maxY - 20 }, { dx: 1, dy: 1, target: null }, 1000).pos;
    expect(far).toEqual({ x: lounge.walk.maxX, y: lounge.walk.maxY });
  });

  test("walks to a target and stops there", () => {
    const first = step(mid, { dx: 0, dy: 0, target: { x: 500, y: 300 } }, 100);
    expect(first.target).toEqual({ x: 500, y: 300 });
    expect(first.pos.x).toBeGreaterThan(mid.x);
    const done = step(first.pos, { dx: 0, dy: 0, target: first.target }, 1000);
    expect(done.pos).toEqual({ x: 500, y: 300 });
    expect(done.target).toBeNull();
  });

  test("a held key cancels the click target", () => {
    expect(step(mid, { dx: 0, dy: 1, target: { x: 0, y: 0 } }, 100).target).toBeNull();
  });
});

describe("reconcile", () => {
  test("keeps the prediction when close", () => {
    const local = { x: 100, y: 100 };
    expect(reconcile(local, { x: 120, y: 100 })).toBe(local);
  });

  test("snaps to the server when far", () => {
    expect(reconcile({ x: 100, y: 100 }, { x: 200, y: 100 })).toEqual({ x: 200, y: 100 });
  });
});

describe("seats", () => {
  test("a tap finds the seat under a fingertip", () => {
    const desk = library.seats[0]!;
    expect(seatAt(library, { x: desk.x + 10, y: desk.y - 10 })?.id).toBe(desk.id);
    expect(seatAt(library, { x: 620, y: 440 })).toBeNull();
  });

  test("the nearest free seat skips taken ones and those out of reach", () => {
    const state = createLobbyState(library);
    const [a1, a2] = library.seats;
    applyEvent(
      state,
      {
        kind: "snapshot",
        you: "a",
        people: [person("a", a1!.x, a1!.y + 30), person("b", a1!.x, a1!.y, { seat: a1!.id })],
        muted_until: null,
      },
      0,
    );
    expect(nearestFreeSeat(state, { x: a1!.x, y: a1!.y + 30 })?.id).not.toBe(a1!.id);
    expect(nearestFreeSeat(state, { x: (a1!.x + a2!.x) / 2, y: a1!.y })?.id).toBe(a2!.id);
    expect(nearestFreeSeat(state, { x: 600, y: 440 })).toBeNull();
  });

  test("a tap on someone's head picks them, never you", () => {
    const positions = [
      { sub: "a", pos: { x: 100, y: 100 } },
      { sub: "b", pos: { x: 300, y: 100 } },
    ];
    expect(personAt(positions, { x: 300, y: 82 }, "a")).toBe("b");
    expect(personAt(positions, { x: 100, y: 82 }, "a")).toBeNull();
    expect(personAt(positions, { x: 200, y: 82 }, "a")).toBeNull();
  });
});

describe("camera", () => {
  test("a view the room's shape covers it exactly", () => {
    const camera = cameraFor(lounge, { width: lounge.size.width, height: lounge.size.height }, { x: 0, y: 0 });
    expect(camera).toEqual({ scale: 1, x: 0, y: 0 });
  });

  test("a wide, short stage is covered edge to edge and follows you up and down", () => {
    const view = { width: 1600, height: 600 };
    const camera = cameraFor(lounge, view, { x: 640, y: 700 });
    expect(camera.scale).toBeCloseTo(1600 / lounge.size.width);
    expect(camera.x).toBe(0);
    expect(camera.y).toBeCloseTo(lounge.size.height - 600 / camera.scale);
  });

  test("a desk-sized stage keeps characters at full size and follows you", () => {
    const camera = cameraFor(lounge, { width: 800, height: 560 }, { x: 1200, y: 780 });
    expect(camera.scale).toBe(1);
    expect(camera.x).toBe(lounge.size.width - 800);
    expect(camera.y).toBe(lounge.size.height - 560);
  });

  test("a phone zooms in to a readable size and follows you, never past the walls", () => {
    const view = { width: 390, height: 480 };
    const middle = cameraFor(lounge, view, { x: 400, y: 300 });
    expect(middle.scale).toBe(MIN_SCALE);
    const span = view.width / middle.scale;
    expect(middle.x).toBeCloseTo(400 - span / 2);
    const corner = cameraFor(lounge, view, { x: 10, y: 10 });
    expect(corner.x).toBe(0);
    const far = cameraFor(lounge, view, { x: lounge.size.width - 10, y: 500 });
    expect(far.x).toBeCloseTo(lounge.size.width - span);
    expect(screenToRoom(middle, 0, 0)).toEqual({ x: middle.x, y: middle.y });
  });
});

describe("facing", () => {
  test("the longer axis of a step wins; no step, no facing", () => {
    expect(facingOf({ x: 0, y: 0 }, { x: 5, y: 2 })).toBe("right");
    expect(facingOf({ x: 0, y: 0 }, { x: -5, y: 2 })).toBe("left");
    expect(facingOf({ x: 0, y: 0 }, { x: 1, y: -4 })).toBe("up");
    expect(facingOf({ x: 0, y: 0 }, { x: 1, y: 4 })).toBe("down");
    expect(facingOf({ x: 3, y: 3 }, { x: 3, y: 3 })).toBeNull();
  });
});

describe("joystick", () => {
  test("direction and strength, with a dead zone", () => {
    expect(joystickVector({ x: 0, y: 0 }, { x: 5, y: 0 }, 50)).toEqual({ x: 0, y: 0 });
    expect(joystickVector({ x: 0, y: 0 }, { x: 25, y: 0 }, 50)).toEqual({ x: 0.5, y: 0 });
    const pushed = joystickVector({ x: 0, y: 0 }, { x: 300, y: 400 }, 50);
    expect(Math.hypot(pushed.x, pushed.y)).toBeCloseTo(1);
  });
});

describe("name tags", () => {
  test("first name and last initial, short enough for neighbouring desks", () => {
    expect(tagName("Rina Wijaya Kusuma")).toBe("Rina K.");
    expect(tagName("agus")).toBe("agus");
    expect(tagName("Maximilianusalexander Tan")).toBe("Maximilianu… T.");
  });
});
