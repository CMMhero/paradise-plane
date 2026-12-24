import { isRestSeat, LOBBY_ROOMS, objectKind, roomById, type LobbyRoomDef } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  chooseTarget,
  collectTargets,
  cycle,
  isSelfTarget,
  selectTarget,
  targetAtTap,
  targetDistance,
  type CollectInput,
  type InteractTarget,
} from "./interact-targets";

const pantry = roomById("pantry");
const hallway = roomById("hallway");
const coffee = pantry.objects.find((object) => object.id === "coffee")!;

/** A bare room with two machines `gap` units apart, for hysteresis. */
const twoThings = (gap: number): InteractTarget[] => {
  const at = (id: string, x: number): InteractTarget => ({
    kind: "pet",
    petId: id,
    id: `pet:${id}`,
    label: `Pat ${id}`,
    verb: "Pat",
    emoji: "🐾",
    pos: { x, y: 0 },
    reach: { x, y: 0 },
    hit: 18,
    priority: 2,
  });
  return [at("a", 0), at("b", gap)];
};

const base = (over: Partial<CollectInput> = {}): CollectInput => ({
  room: pantry,
  pos: coffee.stand,
  seat: null,
  taken: new Set(),
  people: [],
  pets: [],
  ...over,
});

describe("collectTargets", () => {
  test("lists the machine you stand at with its emoji and verb", () => {
    const hit = collectTargets(base()).find((target) => target.id === `object:${coffee.id}`)!;
    expect(hit.kind).toBe("object");
    expect(hit.emoji).toBe(objectKind(coffee.kind).emoji);
    expect(hit.label).toBe(objectKind(coffee.kind).verb);
    expect(hit.rect).toEqual({ x: coffee.x, y: coffee.y, w: coffee.w, h: coffee.h });
  });

  test("an object beyond its range and the prompt margin is left out", () => {
    const far = { x: coffee.stand.x + 600, y: coffee.stand.y };
    expect(
      collectTargets(base({ pos: far })).some((target) => target.kind === "object" && target.id.endsWith(coffee.id)),
    ).toBe(false);
  });

  test("a door in range reads Enter <room>", () => {
    const door = hallway.doors[0]!;
    const targets = collectTargets(base({ room: hallway, pos: { x: door.x + door.w / 2, y: door.y + door.h / 2 } }));
    const hit = targets.find((target) => target.kind === "door")!;
    expect(hit.label).toBe(`Enter ${roomById(door.to).name}`);
    expect(hit.priority).toBe(0);
  });

  test("free seats in reach say Sit or Lie down; a taken one is skipped", () => {
    const seat = roomById("lounge").seats.find((candidate) => candidate.kind === "bed") ?? roomById("rest").seats[0]!;
    const room = [roomById("lounge"), roomById("rest")].find((candidate) =>
      candidate.seats.includes(seat),
    ) as LobbyRoomDef;
    const near = { x: seat.x, y: seat.y };
    const free = collectTargets(base({ room, pos: near })).find((target) => target.id === `seat:${seat.id}`)!;
    expect(free.label).toBe(seat.kind === "bed" || seat.kind === "hammock" ? "Lie down" : "Sit");
    expect(
      collectTargets(base({ room, pos: near, taken: new Set([seat.id]) })).some(
        (target) => target.id === `seat:${seat.id}`,
      ),
    ).toBe(false);
  });

  test("pets and people in reach, you excluded, a showcase adds an Inspect target", () => {
    const here = coffee.stand;
    const targets = collectTargets(
      base({
        pets: [{ id: "p1", name: "Mochi", x: here.x + 50, y: here.y }],
        people: [
          { sub: "me", name: "Me", pos: here, isYou: true },
          { sub: "a", name: "Ayu", pos: { x: here.x + 80, y: here.y } },
          { sub: "b", name: "Budi", pos: { x: here.x - 80, y: here.y }, showcase: 2 },
          { sub: "far", name: "Far", pos: { x: here.x + 900, y: here.y } },
        ],
      }),
    );
    const labels = targets.map((target) => target.label);
    expect(labels).toContain("Pat Mochi");
    expect(labels).toContain("Say hi to Ayu");
    expect(labels).toContain("Say hi to Budi");
    expect(labels).toContain("Inspect Budi's showcase");
    expect(labels.some((label) => label.includes("Ayu's showcase"))).toBe(false);
    expect(labels.some((label) => label.includes("Me") || label.includes("Far"))).toBe(false);
    expect(targets.find((target) => target.id === "showcase:b")?.verb).toBe("Inspect showcase");
  });

  test("the order is stable", () => {
    const a = collectTargets(base({ pets: [{ id: "z", name: "Z", x: coffee.stand.x, y: coffee.stand.y }] }));
    const b = collectTargets(base({ pets: [{ id: "z", name: "Z", x: coffee.stand.x, y: coffee.stand.y }] }));
    expect(a.map((target) => target.id)).toEqual(b.map((target) => target.id));
  });
});

describe("selectTarget hysteresis", () => {
  test("nothing listed selects nothing; with no history the nearest wins", () => {
    expect(selectTarget(null, [], { x: 0, y: 0 })).toBeNull();
    expect(selectTarget(null, twoThings(60), { x: 10, y: 0 })).toBe("pet:a");
  });

  test("two targets 3 units apart never swap while you wiggle 1 unit", () => {
    const targets = twoThings(3);
    let held = selectTarget(null, targets, { x: 0, y: 0 });
    const first = held;
    for (let i = 0; i < 200; i += 1) held = selectTarget(held, targets, { x: i % 2 ? 2.5 : 1.5, y: 0 });
    expect(held).toBe(first);
  });

  test("a clearly closer target takes over", () => {
    const targets = twoThings(200);
    const held = selectTarget(null, targets, { x: 20, y: 0 });
    expect(held).toBe("pet:a");
    expect(selectTarget(held, targets, { x: 150, y: 0 })).toBe("pet:b");
    // Not yet: only slightly nearer to b than a.
    expect(selectTarget(held, targets, { x: 105, y: 0 })).toBe("pet:a");
  });

  test("a removed target falls back to the best left, and the margin scales with distance", () => {
    const targets = twoThings(200);
    expect(selectTarget("pet:gone", targets, { x: 10, y: 0 })).toBe("pet:a");
    expect(selectTarget("pet:a", targets.slice(1), { x: 10, y: 0 })).toBe("pet:b");
  });

  test("a tie goes to priority, then id", () => {
    const [a, b] = twoThings(0) as [InteractTarget, InteractTarget];
    expect(selectTarget(null, [b, a], { x: 0, y: 0 })).toBe("pet:a");
    expect(selectTarget(null, [b, { ...a, priority: 5 }], { x: 0, y: 0 })).toBe("pet:b");
  });

  test("a person at your feet does not steal from a door beside you", () => {
    const door = hallway.doors[0]!;
    const pos = { x: door.x + door.w / 2, y: door.y + door.h / 2 };
    const targets = collectTargets(
      base({ room: hallway, pos, people: [{ sub: "a", name: "A", pos: { x: pos.x + 10, y: pos.y } }] }),
    );
    expect(selectTarget(null, targets, pos)).toBe(`door:${door.id}`);
    expect(
      targetDistance(
        targets.find((target) => target.kind === "person")!,
        pos,
      ),
    ).toBeGreaterThan(10);
  });
});

describe("cycle", () => {
  const list = [
    ...twoThings(10),
    ...twoThings(20).map((target) => ({ ...target, id: `${target.id}2` })),
  ] as InteractTarget[];

  test("Tab steps forward and wraps, Shift+Tab backward and wraps", () => {
    expect(cycle(list, list[0]!.id, 1)).toBe(list[1]!.id);
    expect(cycle(list, list[3]!.id, 1)).toBe(list[0]!.id);
    expect(cycle(list, list[0]!.id, -1)).toBe(list[3]!.id);
  });

  test("nothing selected starts at the first (or last); empty gives null", () => {
    expect(cycle(list, null, 1)).toBe(list[0]!.id);
    expect(cycle(list, "gone", -1)).toBe(list[3]!.id);
    expect(cycle([], null, 1)).toBeNull();
  });
});

describe("targetAtTap", () => {
  const machine = collectTargets(base()).find((target) => target.kind === "object")!;
  test("a tap on the machine hits it; the box grows to a fingertip when zoomed out", () => {
    const r = machine.rect!;
    expect(targetAtTap([machine], { x: r.x + r.w / 2, y: r.y + r.h / 2 }, 1)?.id).toBe(machine.id);
    expect(targetAtTap([machine], { x: r.x - 400, y: r.y }, 1)).toBeNull();
    const small = { ...machine, rect: { x: 100, y: 100, w: 10, h: 10 } };
    expect(targetAtTap([small], { x: 100 - 15, y: 105 }, 1)?.id).toBe(machine.id);
    expect(targetAtTap([small], { x: 100 - 15, y: 105 }, 4)).toBeNull();
  });

  test("people and pets keep their own taps", () => {
    const [pet] = twoThings(5);
    expect(targetAtTap([pet!], pet!.pos, 1)).toBeNull();
  });
});

describe("sitting, and what the old buttons offered", () => {
  const withLink = LOBBY_ROOMS.find((room) => room.areas.some((area) => area.link))!;
  const area = withLink.areas.find((candidate) => candidate.link)!;
  const inArea = { x: area.x + area.w / 2, y: area.y + area.h / 2 };
  const desk = LOBBY_ROOMS.flatMap((room) => room.seats.map((seat) => ({ room, seat }))).find(
    ({ seat }) => seat.kind === "desk",
  )!;
  const bed = LOBBY_ROOMS.flatMap((room) => room.seats.map((seat) => ({ room, seat }))).find(({ seat }) =>
    isRestSeat(seat),
  )!;

  test("seated, you can stand up first, then the desk's computer and a focus block", () => {
    const list = collectTargets({
      room: desk.room,
      pos: desk.seat,
      seat: desk.seat,
      taken: new Set(),
      people: [],
      pets: [],
      computer: "Use the computer",
      focus: true,
    });
    expect(list.map((target) => target.kind).slice(0, 3)).toEqual(["stand", "computer", "focus"]);
    expect(list[0]!.label).toBe("Stand up");
    // Nothing in the room is listed while you sit: no door, machine, seat or person.
    expect(list.every(isSelfTarget)).toBe(true);
    // Standing up is what E does: it wins the tie they all have on distance.
    expect(selectTarget(null, list, desk.seat)).toBe(`stand:${desk.seat.id}`);
  });

  test("lying in a bed or hammock reads Wake up; with no offers it is the only thing listed", () => {
    const list = collectTargets({
      room: bed.room,
      pos: bed.seat,
      seat: bed.seat,
      taken: new Set(),
      people: [],
      pets: [],
    });
    expect(list.filter((target) => target.kind !== "link").map((target) => target.label)).toEqual(["Wake up"]);
  });

  test("an area's link is offered where you stand and while you sit, and never beats something nearer", () => {
    const standing = collectTargets({
      room: withLink,
      pos: inArea,
      seat: null,
      area,
      taken: new Set(),
      people: [],
      pets: [],
    });
    const link = standing.find((target) => target.kind === "link")!;
    expect(link).toMatchObject({ label: area.link!.label, path: area.link!.path });
    const sitting = collectTargets({
      room: withLink,
      pos: inArea,
      seat: withLink.seats[0] ?? null,
      area,
      taken: new Set(),
      people: [],
      pets: [],
    });
    expect(sitting.some((target) => target.kind === "link")).toBe(true);
    // With nothing else around, E takes the link; any machine in reach wins over it.
    if (standing.length === 1) expect(selectTarget(null, standing, inArea)).toBe(link.id);
    const near = collectTargets({
      room: pantry,
      pos: coffee.stand,
      seat: null,
      area,
      taken: new Set(),
      people: [],
      pets: [],
    });
    const picked = near.find((target) => target.id === selectTarget(null, near, coffee.stand))!;
    expect(picked.kind).not.toBe("link");
  });

  test("a tap on the room never picks the targets about you", () => {
    const list = collectTargets({
      room: desk.room,
      pos: desk.seat,
      seat: desk.seat,
      taken: new Set(),
      people: [],
      pets: [],
      computer: "Use the computer",
      focus: true,
    });
    expect(targetAtTap(list, desk.seat, 1)).toBeNull();
  });
});

describe("what E and the big button do first", () => {
  const spot = { x: 1_200, y: 700 };
  const near = { sub: "a", name: "Ayu", pos: { x: spot.x + 20, y: spot.y } };
  const ball = { id: "ball", name: "Ball", verb: "Bounce it", emoji: "🏀" };
  const at = (extra: Partial<CollectInput>) =>
    collectTargets({ room: hallway, pos: spot, seat: null, taken: new Set(), people: [], pets: [], ...extra });

  test("the item in your hand comes before saying hi to someone who merely stands close", () => {
    const list = at({ people: [near], carry: ball });
    expect(selectTarget(null, list, spot)).toBe("item:ball");
    // Also when the wave was selected before the item was in hand.
    expect(selectTarget("person:a", list, spot)).toBe("item:ball");
    expect(selectTarget(null, at({ people: [near] }), spot)).toBe("person:a");
  });

  test("a train to join comes before both", () => {
    const train = { leader: "a", name: "Ayu", size: 2, place: { x: spot.x - 60, y: spot.y } };
    const list = at({ people: [near], carry: ball, train });
    expect(selectTarget(null, list, spot)).toBe("train:a");
    expect(list.find((target) => target.kind === "train")).toMatchObject({ label: "Join the train", leader: "a" });
    expect(targetAtTap(list, train.place, 1)?.kind).not.toBe("train");
  });

  test("in the lounge, facing the sofa sits you down, and facing the display case beside it opens that", () => {
    const lounge = roomById("lounge");
    const sofa = lounge.seats.find((seat) => seat.id === "sofa-top-1")!;
    const vitrine = lounge.objects.find((object) => object.bind === "vitrine")!;
    // Everywhere between the two where both are on offer.
    for (let x = sofa.x - 50; x < sofa.x - 10; x += 5)
      for (const y of [sofa.y, sofa.y + 14, sofa.y + 26]) {
        const pos = { x, y };
        const list = collectTargets(base({ room: lounge, pos }));
        const picked = (facing: "left" | "right", prev: string | null = null) =>
          list.find((target) => target.id === selectTarget(prev, list, pos, facing))!;
        if (Math.hypot(sofa.x - x, sofa.y - y) < 48) expect(picked("right").kind, `${x},${y}`).toBe("seat");
        expect(picked("left").kind, `${x},${y}`).not.toBe("seat");
        // Also with the case already picked.
        if (x > sofa.x - 40) expect(picked("right", `object:${vitrine.id}`).kind, `${x},${y}`).toBe("seat");
      }
  });

  test("of two things as near, the one you look at", () => {
    const pets = [
      { id: "left", name: "Left", x: spot.x - 40, y: spot.y },
      { id: "right", name: "Right", x: spot.x + 40, y: spot.y },
    ];
    const list = at({ pets });
    expect(selectTarget(null, list, spot, "right")).toBe("pet:right");
    expect(selectTarget(null, list, spot, "left")).toBe("pet:left");
  });
});

describe("what E does (chooseTarget)", () => {
  const ball = { id: "bouncy-ball", name: "Ball", verb: "Bounce it", emoji: "🏀" };
  const targets = collectTargets(base({ carry: ball }));
  const machine = `object:${coffee.id}`;
  const pick = (over: Partial<Parameters<typeof chooseTarget>[0]> = {}) =>
    chooseTarget({
      targets,
      held: null,
      pinned: null,
      hovered: null,
      running: false,
      itemFirst: true,
      prev: null,
      pos: coffee.stand,
      facing: null,
      ...over,
    });

  test("with a mouse: held down, then Tab's pick, then the pointer, then the item, then the nearest", () => {
    expect(pick()).toBe("item:bouncy-ball");
    expect(pick({ hovered: machine })).toBe(machine);
    expect(pick({ hovered: machine, pinned: "item:bouncy-ball" })).toBe("item:bouncy-ball");
    expect(pick({ hovered: machine, held: "item:bouncy-ball" })).toBe("item:bouncy-ball");
    expect(pick({ targets: targets.filter((target) => target.kind !== "item") })).toBe(machine);
    // Gone from the list: it no longer counts.
    expect(pick({ pinned: "pet:gone", held: "pet:gone", hovered: "pet:gone" })).toBe("item:bouncy-ball");
  });

  test("on a phone the thing you walked up to keeps the button, unless the item is mid-play", () => {
    expect(pick({ itemFirst: false })).toBe(machine);
    expect(pick({ itemFirst: false, running: true })).toBe("item:bouncy-ball");
  });

  test("sitting, E gets you up; carried, it gets you off", () => {
    const seat = pantry.seats[0]!;
    expect(pick({ targets: collectTargets(base({ pos: seat, seat, carry: ball })), pos: seat })).toBe(
      `stand:${seat.id}`,
    );
    const riding = collectTargets(base({ riding: true, carry: ball }));
    expect(riding.map((target) => target.kind)).toEqual(["hop-off"]);
    expect(riding.every(isSelfTarget)).toBe(true);
  });
});
