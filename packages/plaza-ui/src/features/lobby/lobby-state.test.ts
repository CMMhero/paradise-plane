import { AVATAR_RADIUS, BUBBLE_MS, DEFAULT_AVATAR, LOBBY_SIZE, MAX_SPEED, type LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  applyEvent,
  bubbleAt,
  createLobbyState,
  emoteAt,
  EMOTE_MS,
  INTERP_DELAY_MS,
  LOCAL_SPEED,
  positionAt,
  reconcile,
  stepLocal,
} from "./lobby-state";

const person = (sub: string, x = 100, y = 100, extra: Partial<LobbyPerson> = {}): LobbyPerson => ({
  sub,
  name: sub.toUpperCase(),
  initials: sub.slice(0, 1).toUpperCase(),
  avatar: DEFAULT_AVATAR,
  x,
  y,
  zone: null,
  idle: false,
  focus: null,
  bubble: null,
  ...extra,
});

const seeded = () => {
  const state = createLobbyState();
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
    applyEvent(state, { kind: "update", person: person("b", 0, 0, { idle: true, zone: "pantry" }) }, 60);
    const b = state.people.get("b")!.person;
    expect(b).toMatchObject({ x: 250, y: 260, idle: true, zone: "pantry" });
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
    expect(emoteAt(entry, 500 + 100)).toEqual({ emote: "clap", age: 100 });
    expect(emoteAt(entry, 500 + EMOTE_MS)).toBeNull();
  });
});

describe("stepLocal", () => {
  const mid = { x: 400, y: 300 };

  test("moves at local speed", () => {
    const { pos } = stepLocal(mid, { dx: 1, dy: 0, target: null }, 1000);
    expect(pos.x - mid.x).toBeCloseTo(LOCAL_SPEED);
    expect(LOCAL_SPEED).toBeLessThan(MAX_SPEED);
  });

  test("a diagonal is no faster than a straight line", () => {
    const { pos } = stepLocal(mid, { dx: 1, dy: 1, target: null }, 1000);
    expect(Math.hypot(pos.x - mid.x, pos.y - mid.y)).toBeCloseTo(LOCAL_SPEED);
  });

  test("clamps to the room minus the avatar radius", () => {
    const corner = stepLocal({ x: 20, y: 20 }, { dx: -1, dy: -1, target: null }, 1000).pos;
    expect(corner).toEqual({ x: AVATAR_RADIUS, y: AVATAR_RADIUS });
    const far = stepLocal({ x: 940, y: 590 }, { dx: 1, dy: 1, target: null }, 1000).pos;
    expect(far).toEqual({ x: LOBBY_SIZE.width - AVATAR_RADIUS, y: LOBBY_SIZE.height - AVATAR_RADIUS });
  });

  test("walks to a target and stops there", () => {
    const first = stepLocal(mid, { dx: 0, dy: 0, target: { x: 500, y: 300 } }, 100);
    expect(first.target).toEqual({ x: 500, y: 300 });
    expect(first.pos.x).toBeGreaterThan(mid.x);
    const done = stepLocal(first.pos, { dx: 0, dy: 0, target: first.target }, 1000);
    expect(done.pos).toEqual({ x: 500, y: 300 });
    expect(done.target).toBeNull();
  });

  test("a held key cancels the click target", () => {
    expect(stepLocal(mid, { dx: 0, dy: 1, target: { x: 0, y: 0 } }, 100).target).toBeNull();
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
