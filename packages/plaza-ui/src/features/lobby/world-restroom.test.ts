import { DEFAULT_AVATAR, RESTROOM_IDS, roomById, WET_FLOOR, type LobbyRoomDef } from "@plaza/contracts";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { inWet, tapRuns } from "./act-restroom";
import { allowCapture, captureState, startClip, takePicture } from "./cinema-capture";
import { collectTargets, selectTarget } from "./interact-targets";
import type { DrawPerson } from "./lobby-draw";
import { startJourney } from "./map-journey";
import { allPois, roomRoute } from "./map-model";
import { replayProp } from "./prop-relay";
import { CEILING_CAMERAS } from "./world-fx";
import { placeOnStations, resetStations, veiled } from "./stations";
import { objectHandler, objectVerb } from "./world-objects";
import { setPlayFrame, setPlaySender } from "./world-play";
import { doorAtK, knockedOn, resetRestrooms } from "./world-restroom";

const men = roomById("restroom-men");
const T0 = Date.parse("2026-12-24T04:00:00Z");
const stall = men.seats.find((seat) => seat.id === "stall-2")!;

type Who = { sub: string; seat: string | null; x: number; y: number; you?: boolean };
const drawn = (who: Who): DrawPerson =>
  ({
    entry: {
      person: { sub: who.sub, name: who.sub, avatar: DEFAULT_AVATAR, seat: who.seat, status: null },
      typing: null,
    },
    pos: { x: who.x, y: who.y },
    isYou: who.you ?? false,
    walking: false,
    facing: "down",
  }) as unknown as DrawPerson;

let now = T0;
function frame(room: LobbyRoomDef, whos: Who[], ms = 16): DrawPerson[] {
  now += ms;
  const people = whos.map(drawn);
  placeOnStations(people, { room, now, clock: now, dtMs: ms, reducedMotion: false });
  setPlayFrame({
    room,
    you: whos.find((who) => who.you)?.sub ?? null,
    self: whos.find((who) => who.you) ?? null,
    moving: false,
    facing: "down",
    people: people.map((one) => one.pos),
    drawn: people,
    objects: new Map(),
    now,
    reducedMotion: false,
    font: "sans-serif",
    scale: 1,
  });
  return people;
}
const run = (room: LobbyRoomDef, whos: Who[], ms: number) => {
  let last: DrawPerson[] = [];
  for (let t = 0; t < ms; t += 16) last = frame(room, whos);
  return last;
};

beforeEach(() => {
  now = T0;
  resetStations();
  resetRestrooms();
});
afterEach(() => {
  setPlaySender(() => {});
  allowCapture(true);
});

describe("a stall", () => {
  const out = { sub: "ana", seat: null, x: stall.x, y: stall.y };
  const inside = { ...out, seat: stall.id };

  test("the door opens before them and is shut behind them", () => {
    expect(doorAtK(0.24)).toBeCloseTo(1);
    expect(doorAtK(0.6)).toBeCloseTo(1);
    expect(doorAtK(1)).toBeCloseTo(0);
  });

  test("they go in, and to everyone else they are out of sight; themself they still see", () => {
    run(men, [out], 100);
    const [ana] = run(men, [inside], 2_200);
    expect(ana!.pos.y).toBeLessThan(stall.y - 30);
    expect(veiled(ana!)).toBe(true);
    const [me] = run(men, [{ ...inside, you: true }], 100);
    expect(veiled(me!)).toBe(false);
  });

  test("out again they stand in front of it, in plain sight", () => {
    run(men, [out], 100);
    run(men, [inside], 2_200);
    const [ana] = run(men, [out], 2_400);
    expect(ana!.station).toBeUndefined();
    expect(ana!.pos).toEqual({ x: stall.x, y: stall.y });
    expect(veiled(ana!)).toBe(false);
  });

  test("a free one offers its way in, one in use only its door to knock on", () => {
    const at = { room: men, pos: { x: stall.x, y: 226 }, seat: null, people: [], pets: [], verbOf: objectVerb };
    const free = collectTargets({ ...at, taken: new Set() }).map((target) => target.label);
    expect(free).toContain("Go in");
    expect(free).not.toContain("Knock");
    const busy = collectTargets({ ...at, taken: new Set([stall.id]) });
    expect(busy.find((target) => target.kind === "object" && target.object.id === "door-stall-2")?.label).toBe("Knock");
    expect(busy.some((target) => target.kind === "seat" && target.seat.id === stall.id)).toBe(false);
  });

  test("a knock waits for an answer inside, and the answer ends it", () => {
    const sent = vi.fn();
    setPlaySender(sent);
    const people: Who[] = [
      { ...inside, sub: "you", you: true },
      { sub: "budi", seat: null, x: stall.x, y: 232 },
    ];
    run(men, people, 2_200);
    expect(knockedOn(men, stall, now)).toBeNull();
    const event = {
      kind: "prop" as const,
      object: "door-stall-2",
      seed: "knock",
      sub: "budi",
      at: now,
      x: stall.x,
      y: 232,
      f: "up" as const,
    };
    expect(replayProp(men, event, "you", now)).toBe(true);
    const door = knockedOn(men, stall, now)!;
    expect(door.id).toBe("door-stall-2");
    const offered = collectTargets({
      room: men,
      pos: stall,
      seat: stall,
      taken: new Set(),
      people: [],
      pets: [],
      knocked: door,
    });
    expect(offered.map((target) => target.label)).toEqual(["Say “Occupied”", "Come out"]);
    // E answers at once, though "Come out" was what it said a moment ago.
    expect(selectTarget("stand:stall-2", offered, stall)).toBe("object:door-stall-2");
    objectHandler(door)!.run!({ object: door, room: men, openPath() {}, openTool() {}, toast() {} });
    expect(sent).toHaveBeenCalledWith({ kind: "prop", object: "door-stall-2", seed: "occupied" });
    expect(knockedOn(men, stall, now)).toBeNull();
  });
});

describe("the rest of the room", () => {
  test("at a urinal they stand with their back to us, between the panels", () => {
    const seat = men.seats.find((one) => one.id === "urinal-1")!;
    const [ana] = run(men, [{ sub: "ana", seat: seat.id, x: seat.x, y: seat.y }], 1_200);
    expect(ana!.facing).toBe("up");
    expect(ana!.station!.pose.armsFar).toBe(true);
    expect(ana!.pos.x).toBe(seat.x);
  });

  test("the tap runs while the hands are under it, not while they are soaped", () => {
    expect([0, 700, 2_500, 4_500, 6_500].map(tapRuns)).toEqual([false, true, false, true, false]);
  });

  test("the wet patch is by its sign and off everybody's way to the stalls", () => {
    expect(inWet(WET_FLOOR.x, WET_FLOOR.y)).toBe(true);
    for (const id of RESTROOM_IDS) for (const seat of roomById(id).seats) expect(inWet(seat.x, seat.y)).toBe(false);
  });
});

describe("found on the map, never on a screen", () => {
  test("each has its place in the building and a way there from anywhere", () => {
    for (const id of RESTROOM_IDS) {
      expect(allPois().filter((poi) => poi.kind === "restroom" && poi.room === id)).toHaveLength(1);
      expect(roomRoute("hallway", id)).toHaveLength(1);
      expect(roomRoute("garden", id)).not.toBeNull();
      expect(startJourney({ room: id, at: null, label: "Restroom" }, "office", T0)).toBe(true);
    }
  });

  test("no ceiling camera, no picture, no clip", () => {
    for (const id of RESTROOM_IDS) expect(CEILING_CAMERAS[id]).toBeUndefined();
    allowCapture(false);
    takePicture(1);
    startClip();
    expect(captureState()).toMatchObject({ saving: false, recordingSince: null });
  });
});
