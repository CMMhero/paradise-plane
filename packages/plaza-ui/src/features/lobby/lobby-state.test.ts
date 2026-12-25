import { EDGE_LOOK } from "./room-edges";
import { BUBBLE_MS, DEFAULT_AVATAR, roomById, type LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  applyEvent,
  bubbleAt,
  cameraFor,
  createLobbyState,
  emoteAt,
  EMOTE_MS,
  joystickVector,
  MIN_SCALE,
  nearestFreeSeat,
  personAt,
  pruneLeavers,
  screenToRoom,
  seatAt,
} from "./lobby-state";
import { poseAt, renderTime } from "./interp";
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
  away: false,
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

  test("a chat line keeps the bubble its sender wore; the plain one adds nothing", () => {
    const state = seeded();
    const say = (id: string) => ({
      kind: "chat" as const,
      id,
      sub: "b",
      name: "B",
      text: "hi",
      at: "2026-12-23T00:00:00.000Z",
    });
    expect(applyEvent(state, say("1"), 10)).not.toHaveProperty("chat.bubble");
    const worn = { ...DEFAULT_AVATAR, chat_bubble: "gold" as const };
    applyEvent(state, { kind: "update", person: person("b", 200, 200, { avatar: worn }) }, 20);
    expect(applyEvent(state, say("2"), 30)).toMatchObject({
      chat: { bubble: { style: "gold", colour: DEFAULT_AVATAR.color } },
    });
  });

  test("someone arriving plays from when they came in; people already here, back again or updated do not", () => {
    const state = createLobbyState(lounge);
    const people = [person("a", 100, 100, { arrived: 50_000 }), person("b", 200, 200, { arrived: 20_000 })];
    // This browser's clock is 1000 s behind the server's.
    applyEvent(state, { kind: "snapshot", you: "a", people, muted_until: null, t: 50_030 }, 49_030);
    expect(state.people.get("a")!.arrival).toEqual({ x: 100, y: 100, at: 49_000, how: "in" });
    expect(state.people.get("b")!.arrival).toBeNull();
    applyEvent(state, { kind: "join", person: person("c", 300, 300, { arrived: 60_000 }), t: 60_000 }, 59_000);
    const { arrival } = state.people.get("c")!;
    expect(arrival).toEqual({ x: 300, y: 300, at: 59_000, how: "in" });
    applyEvent(state, { kind: "update", person: person("c", 0, 0, { arrived: 60_000 }) }, 59_100);
    expect(state.people.get("c")!.arrival).toBe(arrival);
    // Reconnected: the server says nothing about arriving.
    applyEvent(state, { kind: "join", person: person("d", 300, 300), t: 61_000 }, 60_000);
    expect(state.people.get("d")!.arrival).toBeNull();
  });

  test("someone leaving stays as a picture for their effect, and is out of every list at once", () => {
    const poof = { ...DEFAULT_AVATAR, arrival: "poof" as const };
    const state = seeded();
    const join = (sub: string, avatar: LobbyPerson["avatar"] = poof) =>
      applyEvent(state, { kind: "join", person: person(sub, 200, 200, { avatar }) }, 0);
    join("c");
    expect(applyEvent(state, { kind: "leave", sub: "c", how: "tp" }, 1000)).toBe("roster");
    expect(state.people.has("c")).toBe(false);
    expect(state.leavers.get("c")).toMatchObject({ how: "tp", at: 1000 });
    pruneLeavers(state, 1500);
    expect(state.leavers.size).toBe(1);
    pruneLeavers(state, 3000);
    expect(state.leavers.size).toBe(0);

    // A dropped connection: they stand there until the answer, and coming back undoes it.
    join("c");
    applyEvent(state, { kind: "leave", sub: "c", how: "wait" }, 4000);
    pruneLeavers(state, 8000);
    expect(state.leavers.get("c")!.at).toBeNull();
    join("c");
    expect(state.leavers.size).toBe(0);
    applyEvent(state, { kind: "leave", sub: "c", how: "wait" }, 9000);
    expect(applyEvent(state, { kind: "leave", sub: "c", how: "exit" }, 14_000)).toBe("none");
    expect(state.leavers.get("c")!.at).toBe(14_000);
    // No answer ever: gone by themselves.
    join("d");
    applyEvent(state, { kind: "leave", sub: "d", how: "wait" }, 20_000);
    pruneLeavers(state, 29_000);
    expect(state.leavers.size).toBe(0);

    // An older server's word, or no effect picked: gone as before.
    join("c");
    applyEvent(state, { kind: "leave", sub: "c" }, 30_000);
    join("e", DEFAULT_AVATAR);
    applyEvent(state, { kind: "leave", sub: "e", how: "exit" }, 30_000);
    expect(state.leavers.size).toBe(0);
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
    expect(applyEvent(state, { kind: "tick", moves: [{ sub: "b", x: 230, y: 200 }] }, 100)).toBe("motion");
    expect(state.people.get("b")!.track.samples).toHaveLength(2);
  });

  test("your own ticks confirm your prediction, and are kept for when the server walks you", () => {
    const state = seeded();
    expect(state.self?.pos).toEqual({ x: 100, y: 100 });
    applyEvent(state, { kind: "tick", t: 1_000, moves: [{ sub: "a", x: 140, y: 100, s: 0, r: 0 }] }, 100);
    expect(state.self?.base).toEqual({ x: 140, y: 100 });
    expect(state.people.get("a")!.track.samples).toHaveLength(2);
    expect(state.people.get("a")!.back).toBeNull();
    applyEvent(state, { kind: "tick", t: 1_100, moves: [{ sub: "a", x: 140, y: 100, s: 0, r: 0, b: 38 }] }, 200);
    expect(state.people.get("a")!.back).toBe(38);
  });

  test("a snapshot after a long stall starts the clock over: nobody is held in the past", () => {
    const state = seeded();
    const room = {
      kind: "snapshot" as const,
      you: "a",
      people: [person("a"), person("b", 200, 200)],
      muted_until: null,
    };
    applyEvent(state, { ...room, t: 0 }, 100);
    // Frames run on while the line is dead for a minute.
    for (let now = 100; now < 60_000; now += 16) renderTime(state.timeline, now);
    applyEvent(state, { ...room, t: 60_000 }, 60_100);
    for (let i = 1; i <= 15; i++)
      applyEvent(
        state,
        { kind: "tick", t: 60_000 + i * 66, moves: [{ sub: "b", x: 200 + i * 15, y: 200 }] },
        60_100 + i * 66,
      );
    const pose = poseAt(state.people.get("b")!.track, renderTime(state.timeline, 61_100), 16);
    expect(pose.x).toBeGreaterThan(370);
  });

  test("muted event", () => {
    const state = seeded();
    expect(applyEvent(state, { kind: "muted", until: "2030-01-01T00:00:00.000Z" }, 1)).toBe("muted");
    expect(state.mutedUntil).toBe("2030-01-01T00:00:00.000Z");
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
    expect(change).toMatchObject({
      chat: { id: "1", sub: "b", name: "B", text: "hi", at: "2030-01-01T00:00:00.000Z" },
    });
    // Their face stays with the line after they leave.
    expect(change).toMatchObject({ chat: { picture: null, look: state.people.get("b")!.person.avatar } });
    const entry = state.people.get("b")!;
    expect(bubbleAt(entry, 1000 + BUBBLE_MS - 1)).toBe("hi");
    expect(bubbleAt(entry, 1000 + BUBBLE_MS)).toBeNull();
  });

  test("an emote shows for two seconds", () => {
    const state = seeded();
    applyEvent(state, { kind: "emote", sub: "b", emote: "clap", at: "2030-01-01T00:00:00.000Z" }, 500);
    const entry = state.people.get("b")!;
    expect(emoteAt(entry, 500 + 100)).toEqual({ glyph: "👏", emote: "clap", age: 100 });
    expect(emoteAt(entry, 500 + EMOTE_MS)).toBeNull();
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
    // A strip of the pantry behind the wall, no more.
    expect(corner.x).toBe(-EDGE_LOOK);
    const far = cameraFor(lounge, view, { x: lounge.size.width - 10, y: 500 });
    expect(far.x).toBeCloseTo(lounge.size.width - span);
    expect(screenToRoom(middle, 0, 0)).toEqual({ x: middle.x, y: middle.y });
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
  test("the display name as given, cut to 16 characters", () => {
    expect(tagName("rina.w")).toBe("rina.w");
    expect(tagName("  Agus  ")).toBe("Agus");
    expect(tagName("maximilianus.alexander")).toBe("maximilianus.al…");
    expect(tagName("👍🏽".repeat(17))).toBe(`${"👍🏽".repeat(15)}…`);
  });
});
