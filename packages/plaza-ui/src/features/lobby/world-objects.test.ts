import { roomById, type LobbyPerson } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { applyEvent, createLobbyState, objectUseAt } from "./lobby-state";
import { seatPose } from "./world-draw";
import {
  nearestRestSeat,
  objectAction,
  objectHandler,
  objectPrompt,
  objectVerb,
  pickInteraction,
  registerObjectHandler,
} from "./world-objects";

const pantry = roomById("pantry");
const office = roomById("office");
const coffee = pantry.objects.find((object) => object.id === "coffee")!;
const wall = office.objects.find((object) => object.id === "wall-1")!;

describe("what using an object does", () => {
  test("machines go to the server, the lift opens its picker, screens open a panel", () => {
    expect(objectAction(coffee)).toBe("use");
    expect(objectAction(office.objects.find((object) => object.kind === "lift")!)).toBe("lift");
    expect(objectAction(wall)).toBe("panel");
  });

  test("a handler for one object beats one for its kind, and can be taken out again", () => {
    // Screens no feature binds, so the boards registered in world-handlers-boards.ts stay out of it.
    const loose = { ...wall, id: "loose-1", bind: "test-loose-1" };
    const other = { ...wall, id: "loose-2", bind: "test-loose-2" };
    const forKind = { verb: () => "Look" };
    const forThis = { verb: () => "Open the wall board", run: () => {} };
    const offKind = registerObjectHandler("screen", forKind);
    expect(objectHandler(loose)).toBe(forKind);
    const offThis = registerObjectHandler("screen:test-loose-1", forThis);
    expect(objectHandler(loose)).toBe(forThis);
    expect(objectVerb(loose)).toBe("Open the wall board");
    // A run without a panel runs instead of opening one.
    expect(objectAction(loose)).toBe("run");
    // The other screens keep the kind's handler.
    expect(objectHandler(other)).toBe(forKind);
    offThis();
    offKind();
    expect(objectHandler(loose)).toBeNull();
    expect(objectVerb(loose)).toBe("Look at the screen");
  });

  test("the prompt says which key on a keyboard, just the verb on touch", () => {
    expect(objectPrompt(coffee, true)).toBe("Press E to make coffee");
    expect(objectPrompt(coffee, false)).toBe("Make coffee");
  });
});

describe("what E does where you stand", () => {
  test("seated: stand; at a door: the door; else the nearer of an object and a seat", () => {
    const table = pantry.seats.find((seat) => seat.id === "table-a-n")!;
    expect(pickInteraction(pantry, coffee.stand, true, null, 70)).toEqual({ kind: "stand" });
    const door = pantry.doors[0]!;
    expect(pickInteraction(pantry, door.arrive, false, null, 70)?.kind).toBe("door");
    expect(pickInteraction(pantry, coffee.stand, false, table, 70)).toEqual({ kind: "object", object: coffee });
    expect(pickInteraction(pantry, { x: table.x, y: table.y + 10 }, false, table, 70)).toEqual({
      kind: "seat",
      seat: table,
    });
    expect(pickInteraction(pantry, { x: 480, y: 470 }, false, null, 70)).toBeNull();
    expect(pickInteraction(pantry, null, false, null, 70)).toBeNull();
  });

  test("Z finds the nearest free bed or hammock in range", () => {
    const rest = roomById("rest");
    const bed1 = rest.seats.find((seat) => seat.id === "bed-1")!;
    expect(nearestRestSeat(rest, new Set(), { x: bed1.x, y: bed1.y + 60 })?.id).toBe("bed-1");
    expect(nearestRestSeat(rest, new Set(["bed-1"]), { x: bed1.x, y: bed1.y + 60 })?.id).toBe("bed-2");
    expect(nearestRestSeat(rest, new Set(), { x: 500, y: 700 })).toBeNull();
    expect(nearestRestSeat(pantry, new Set(), coffee.stand)).toBeNull();
  });

  test("beds and hammocks lie down, the presenter's spot stands, the rest sit", () => {
    expect(seatPose({ kind: "bed" })).toBe("lie");
    expect(seatPose({ kind: "hammock" })).toBe("lie");
    expect(seatPose({ kind: "podium" })).toBe("stand");
    expect(seatPose({ kind: "bench" })).toBe("sit");
    expect(seatPose(null)).toBeNull();
  });
});

describe("object events in the room state", () => {
  const ana: LobbyPerson = {
    sub: "ana",
    name: "Ana",
    initials: "A",
    avatar: {
      color: "#3c64b1",
      shape: "circle",
      face: "initials",
    } as LobbyPerson["avatar"],
    photo: null,
    x: 100,
    y: 100,
    facing: "down",
    badge: null,
    seat: null,
    idle: false,
    away: false,
    focus: null,
    bubble: null,
  };
  const t0 = Date.parse("2026-12-20T03:00:00Z");

  test("a use shows on the object for its time, on this browser's clock, and gives the person their cup", () => {
    const state = createLobbyState(pantry);
    applyEvent(state, { kind: "snapshot", you: "ana", people: [ana], muted_until: null, t: t0 }, t0);
    // This browser's clock runs 10 s behind the server's: the effect still lasts the full 4 s.
    const local = t0 - 10_000;
    const status = { kind: "coffee" as const, until: new Date(t0 + 20_000).toISOString() };
    const change = applyEvent(
      state,
      {
        kind: "use",
        sub: "ana",
        object: "coffee",
        at: new Date(t0).toISOString(),
        until: new Date(t0 + 4_000).toISOString(),
        status,
      },
      local,
    );
    expect(change).toBe("roster");
    expect(objectUseAt(state, "coffee", local + 2_000, 4_000)).toEqual({ by: "ana", progress: 0.5 });
    expect(objectUseAt(state, "coffee", local + 4_000, 4_000)).toBeNull();
    expect(state.people.get("ana")?.person.status).toEqual(status);
  });

  test("a snapshot brings the effects running when you arrive; a refusal is passed on", () => {
    const state = createLobbyState(pantry);
    applyEvent(
      state,
      {
        kind: "snapshot",
        you: "ana",
        people: [ana],
        muted_until: null,
        t: t0,
        objects: [{ id: "microwave", by: "budi", until: new Date(t0 + 6_000).toISOString() }],
      },
      t0,
    );
    expect(objectUseAt(state, "microwave", t0 + 3_000, 10_000)?.by).toBe("budi");
    expect(applyEvent(state, { kind: "use_refused", object: "coffee", reason: "busy" }, t0)).toEqual({
      useRefused: { object: "coffee", reason: "busy" },
    });
  });
});
