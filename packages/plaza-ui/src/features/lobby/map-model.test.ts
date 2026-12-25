import { LOBBY_FLOORS, LOBBY_ROOMS, roomById, roomsOnFloor, ROOM_PLAN } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  allPois,
  fitRoom,
  doorsOf,
  layoutMap,
  matchesQuery,
  poisOf,
  roomRoute,
  tilesOf,
  toMap,
  toWorld,
  wayOn,
} from "./map-model";

describe("world to minimap", () => {
  const size = { width: 1920, height: 768 };
  const box = { width: 156, height: 104 };

  test("fits the room in the box, keeps the proportions and centers it", () => {
    const fit = fitRoom(size, box, 2);
    expect(fit.width).toBeLessThanOrEqual(box.width - 4 + 1e-9);
    expect(fit.height).toBeLessThanOrEqual(box.height - 4 + 1e-9);
    expect(fit.width / fit.height).toBeCloseTo(size.width / size.height);
    // Centred: equal space either side.
    expect(fit.ox).toBeCloseTo(box.width - fit.ox - fit.width);
    expect(fit.oy).toBeCloseTo(box.height - fit.oy - fit.height);
  });

  test("a wide room is limited by width, a tall one by height", () => {
    const wide = fitRoom({ width: 2000, height: 500 }, box, 0);
    expect(wide.width).toBeCloseTo(box.width);
    const tall = fitRoom({ width: 500, height: 2000 }, box, 0);
    expect(tall.height).toBeCloseTo(box.height);
  });

  test("toMap and toWorld are inverses, corners land on the room's corners, outside is null", () => {
    const fit = fitRoom(size, box, 2);
    expect(toMap(fit, { x: 0, y: 0 })).toEqual({ x: fit.ox, y: fit.oy });
    const end = toMap(fit, { x: size.width, y: size.height });
    expect(end.x).toBeCloseTo(fit.ox + fit.width);
    expect(end.y).toBeCloseTo(fit.oy + fit.height);
    const world = { x: 960, y: 300 };
    const back = toWorld(fit, toMap(fit, world), size)!;
    expect(back.x).toBeCloseTo(world.x);
    expect(back.y).toBeCloseTo(world.y);
    expect(toWorld(fit, { x: 0, y: 0 }, size)).toBeNull();
    expect(toWorld(fitRoom(size, { width: 0, height: 0 }), { x: 1, y: 1 }, size)).toBeNull();
  });
});

describe("places", () => {
  test("the search knows a computer, a TV, mini golf, reception and the lift somewhere", () => {
    const kinds = new Set(allPois().map((poi) => poi.kind));
    for (const kind of ["computer", "tv", "minigolf", "reception", "lift", "gym", "meeting", "photo"] as const)
      expect(kinds.has(kind), kind).toBe(true);
  });

  test("a row of machines is one place, and every place sits inside its room", () => {
    const gym = poisOf(roomById("gym")).filter((poi) => poi.kind === "gym");
    expect(gym.length).toBeLessThan(roomById("gym").objects.filter((o) => o.kind === "exercise").length);
    for (const poi of allPois()) {
      const room = roomById(poi.room);
      expect(poi.at.x).toBeGreaterThanOrEqual(0);
      expect(poi.at.x).toBeLessThanOrEqual(room.size.width);
      expect(poi.at.y).toBeLessThanOrEqual(room.size.height);
    }
    expect(new Set(allPois().map((poi) => poi.id)).size).toBe(allPois().length);
  });
});

describe("the full map layout", () => {
  const layout = layoutMap(900);
  const tiles = tilesOf(layout);

  test("every room but the shaft of the stairs lies where the plan has it, wall to wall, floors top first", () => {
    expect(tiles.map((t) => t.room).sort()).toEqual(
      LOBBY_ROOMS.filter((r) => ROOM_PLAN[r.id])
        .map((r) => r.id)
        .sort(),
    );
    const at = (id: string) => tiles.find((tile) => tile.room === id)!;
    for (const tile of tiles) {
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.x + tile.w).toBeLessThanOrEqual(layout.width + 1);
      expect(tile.scale).toBe(layout.scale);
      expect(tile.w).toBeCloseTo(roomById(tile.room).size.width * tile.scale, -0.5);
    }
    // Rooms that share a wall share it on the map.
    expect(at("cafe").x + at("cafe").w).toBe(at("garden").x);
    expect(at("garden").x + at("garden").w).toBe(at("gym").x);
    expect(at("rest").y + at("rest").h).toBe(at("garden").y);
    expect(layout.floors.map((f) => f.floor)).toEqual([...LOBBY_FLOORS].reverse().map((f) => f.id));
    for (const floor of layout.floors)
      for (const a of floor.tiles)
        for (const b of floor.tiles)
          if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  });

  test("a narrow width still fits; one floor can be drawn alone, and then bigger", () => {
    const narrow = layoutMap(320, ["l2"]);
    expect(narrow.floors).toHaveLength(1);
    expect(
      tilesOf(narrow)
        .map((t) => t.room)
        .sort(),
    ).toEqual([...roomsOnFloor("l2")].sort());
    for (const tile of tilesOf(narrow)) expect(tile.x + tile.w).toBeLessThanOrEqual(320 + 1);
    expect(narrow.scale).toBeGreaterThan(layoutMap(320).scale);
  });

  test("every door between two rooms is one opening, in the wall they share", () => {
    const openings = doorsOf(tiles);
    expect(openings.filter(({ key }) => /cafe|garden|gym/.test(key))).toHaveLength(4);
    const gate = openings.find(({ key }) => key === "cafe-garden")!;
    const cafe = tiles.find((tile) => tile.room === "cafe")!;
    expect(gate.x + gate.w / 2).toBeCloseTo(cafe.x + cafe.w);
  });

  test("a walk is drawn through the doors, and goes on at the lift of the next floor", () => {
    const [line] = wayOn(tiles, "cafe", null, "gym", null);
    expect(line).toHaveLength(4);
    for (let i = 1; i < line!.length; i++) expect(line![i]!.x).toBeGreaterThan(line![i - 1]!.x);
    expect(wayOn(tiles, "office", null, "garden", null)).toHaveLength(2);
    expect(wayOn(tiles, "gym", null, "gym", null)).toHaveLength(1);
  });
});

describe("routes between rooms", () => {
  test("no hops to where you are; a neighbor is one door", () => {
    expect(roomRoute("office", "office")).toEqual([]);
    const route = roomRoute("office", "library")!;
    expect(route).toHaveLength(1);
    expect(route[0]).toMatchObject({ kind: "door", to: "library" });
  });

  test("another floor goes through the landing rooms and the lift, then doors", () => {
    const route = roomRoute("hallway", "gym")!;
    expect(route[0]).toMatchObject({ kind: "lift", from: "hallway", floor: "l3", to: "rest" });
    expect(route.at(-1)).toMatchObject({ kind: "door", from: "garden", to: "gym" });
    // Every hop starts where the last ended.
    route.forEach((hop, i) => i > 0 && expect(hop.from).toBe(route[i - 1]!.to));
  });

  test("every room can be reached from every other", () => {
    for (const a of LOBBY_ROOMS)
      for (const b of LOBBY_ROOMS) expect(roomRoute(a.id, b.id), `${a.id} to ${b.id}`).not.toBeNull();
  });

  test("a lift hop is only taken from a landing room, and a door's room exists on the route", () => {
    for (const a of LOBBY_ROOMS)
      for (const hop of roomRoute(a.id, "musholla")!) {
        if (hop.kind === "lift") expect(LOBBY_FLOORS.some((floor) => floor.landing === hop.from)).toBe(true);
        else expect(roomById(hop.from).doors.some((d) => d.id === hop.door)).toBe(true);
      }
  });
});

describe("search", () => {
  test("every word must match, any case; empty matches all", () => {
    expect(matchesQuery("Gym Level 3", "gym 3")).toBe(true);
    expect(matchesQuery("Gym Level 3", "GYM lift")).toBe(false);
    expect(matchesQuery("anything", "  ")).toBe(true);
  });
});

test("the docked map draws every floor as big as fits the height, never wider than it", () => {
  for (const [width, height] of [
    [320, 480],
    [460, 640],
    [620, 900],
  ] as const) {
    const layout = layoutMap(width, undefined, height);
    expect(layout.floors).toHaveLength(LOBBY_FLOORS.length);
    expect(layout.height).toBeLessThanOrEqual(height);
    for (const tile of tilesOf(layout)) expect(tile.x + tile.w).toBeLessThanOrEqual(width);
  }
  expect(layoutMap(620, undefined, 900).scale).toBeGreaterThan(layoutMap(460, undefined, 480).scale);
});
