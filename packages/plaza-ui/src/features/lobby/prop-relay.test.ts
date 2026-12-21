import { LOBBY_ROOMS, roomById, type LobbyPropEvent, type LobbyRoomDef, type RoomObject } from "@plaza/contracts";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { applyEvent, createLobbyState } from "./lobby-state";
import { propReplayKeys, replayProp } from "./prop-relay";
import { resetFx, throwPlane } from "./world-fx";
import { objectHandler } from "./world-objects";
import { resetPlay, setPlayFrame, setPlaySender, sinceUse, type PlayFrame } from "./world-play";
import { propReplays, resetProps } from "./world-props";

/** Every prop of the building, with its room. */
const props = LOBBY_ROOMS.flatMap((room) =>
  room.objects.filter((object) => object.kind === "prop").map((object) => ({ room, object })),
);
const propOf = (bind: string): { room: LobbyRoomDef; object: RoomObject } => props.find((p) => p.object.bind === bind)!;

const frameIn = (room: LobbyRoomDef, extra: Partial<PlayFrame> = {}): PlayFrame => ({
  room,
  you: "me",
  self: null,
  moving: false,
  facing: "right",
  people: [],
  objects: undefined,
  now: 0,
  reducedMotion: true,
  font: "sans-serif",
  scale: 1,
  ...extra,
});

const run = (room: LobbyRoomDef, object: RoomObject) =>
  objectHandler(object)?.run?.({ object, room, openPath: () => {}, openTool: () => {}, toast: () => {} });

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

afterEach(() => {
  resetPlay();
  resetFx();
  resetProps();
  setPlaySender(() => {});
});

describe("props everyone sees", () => {
  test("playing with a toy runs here and tells the room, with no free text", () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    for (const bind of ["duck", "rccar", "planes", "dartboard", "globe", "rubik", "arcade"]) {
      const { room, object } = propOf(bind);
      setPlayFrame(frameIn(room, { self: object.stand }));
      sent.length = 0;
      run(room, object);
      const play = sent.find((data) => (data as { kind: string }).kind === "prop") as Record<string, unknown>;
      expect(play, bind).toMatchObject({ kind: "prop", object: object.id });
      expect(String(play.seed), bind).toMatch(/^[\w:.-]{1,64}$/);
      expect(Object.keys(play).sort(), bind).toEqual(expect.arrayContaining(["kind", "object", "seed"]));
      expect(
        Object.keys(play).every((key) => ["kind", "object", "seed", "n"].includes(key)),
        bind,
      ).toBe(true);
    }
  });

  test("every shared prop that is in the building has a replay, and private ones have none", () => {
    const keys = new Set(propReplayKeys());
    for (const key of Object.keys(propReplays())) expect(keys, key).toContain(key);
    for (const key of ["prop:mailbox", "prop:remote", "prop:radio", "prop:jukebox"])
      expect(keys, key).not.toContain(key);
  });

  test("someone else's toy moves on this screen; your own play is not replayed twice", () => {
    const { room, object } = propOf("duck");
    const now = 50_000;
    expect(replayProp(room, playEvent(object, { sub: "me" }), "me", now)).toBe(false);
    expect(sinceUse(object.id, now)).toBe(Infinity);
    expect(replayProp(room, playEvent(object), "me", now)).toBe(true);
    expect(sinceUse(object.id, now)).toBe(0);
  });

  test("an unknown object or one from another room is ignored", () => {
    const { object } = propOf("duck");
    const elsewhere = LOBBY_ROOMS.find((room) => !room.objects.some((o) => o.id === object.id))!;
    expect(replayProp(elsewhere, playEvent(object), "me", 0)).toBe(false);
    expect(replayProp(roomById("lounge"), playEvent(object, { object: "nope" }), "me", 0)).toBe(false);
  });

  test("a paper plane flies the same for everyone: the thrower's seed and spot give the same landing", () => {
    const { room, object } = propOf("planes");
    const sent: { seed: string }[] = [];
    setPlaySender((data) => sent.push(data as { seed: string }));
    const from = object.stand;
    setPlayFrame(frameIn(room, { you: "ana", self: from, facing: "left" }));
    run(room, object);
    const seed = sent.find((data) => "seed" in data)!.seed;
    // The thrower's flight, worked out again exactly as the thrower did: `${sub}:${seed}` from their spot.
    const mine = throwPlane(room, from, "left", `ana:${seed}`, 0);
    const theirs = throwPlane(room, from, "left", `ana:${seed}`, 0);
    expect(theirs.to).toEqual(mine.to);
    // And the replay path takes exactly those inputs from the relayed event.
    expect(replayProp(room, playEvent(object, { sub: "ana", seed, x: from.x, y: from.y, f: "left" }), "me", 0)).toBe(
      true,
    );
  });

  test("a prop event goes through lobby-state only for someone in the room", () => {
    const { room, object } = propOf("duck");
    const state = createLobbyState(room);
    applyEvent(state, { kind: "snapshot", you: "me", people: [], muted_until: null }, 0);
    applyEvent(state, playEvent(object, { sub: "stranger" }), 10_000);
    expect(sinceUse(object.id, 10_000)).toBe(Infinity);
  });
});
