import { LOBBY_FLOORS, LOBBY_ROOMS, roomById, roomsOnFloor, type LobbyRoomId } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import {
  allPois,
  fitRoom,
  hitMap,
  layoutMap,
  matchesQuery,
  MIN_TILE,
  POI_HIT,
  POI_LABEL,
  POI_STYLE,
  poiSpot,
  poisOf,
  roomRoute,
  tilesOf,
  toMap,
  toWorld,
} from "./map-model";

describe("world to minimap", () => {
  const size = { width: 1920, height: 768 };
  const box = { width: 156, height: 104 };

  test("fits the room in the box, keeps the proportions and centres it", () => {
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
  test("the building marks a computer, a TV, mini golf, reception and the lift somewhere", () => {
    const kinds = new Set(allPois().map((poi) => poi.kind));
    for (const kind of ["computer", "tv", "minigolf", "reception", "lift", "gym", "meeting", "photo"] as const)
      expect(kinds.has(kind), kind).toBe(true);
  });

  test("a row of machines is one icon, and every place sits inside its room", () => {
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

describe("how places are drawn", () => {
  test("every kind has a label, a colour and a shape, and no emoji", () => {
    for (const kind of Object.keys(POI_LABEL) as (keyof typeof POI_LABEL)[]) {
      expect(POI_STYLE[kind].colour).toMatch(/^#[0-9a-f]{6}$/i);
      expect(["dot", "square", "diamond", "ring"]).toContain(POI_STYLE[kind].shape);
    }
    expect(Object.keys(POI_STYLE).sort()).toEqual(Object.keys(POI_LABEL).sort());
    for (const poi of allPois()) expect(poi).not.toHaveProperty("emoji");
  });
});

describe("the full map layout and hit testing", () => {
  const layout = layoutMap(900);
  const tiles = tilesOf(layout);
  const pois = allPois();

  test("every room has one tile, in proportion, inside the width, floors top first", () => {
    expect(tiles.map((t) => t.room).sort()).toEqual(LOBBY_ROOMS.map((r) => r.id).sort());
    for (const tile of tiles) {
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.x + tile.w).toBeLessThanOrEqual(layout.width + 1);
      const room = roomById(tile.room);
      expect(tile.w / tile.h).toBeCloseTo(room.size.width / room.size.height, 0);
    }
    expect(layout.floors.map((f) => f.floor)).toEqual([...LOBBY_FLOORS].reverse().map((f) => f.id));
    // Tiles of one floor never overlap.
    for (const floor of layout.floors)
      for (const a of floor.tiles)
        for (const b of floor.tiles)
          if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  });

  test("no tile is smaller than a finger across its short side, and its places stay inside it", () => {
    const phone = layoutMap(320, ["l3"]);
    for (const tile of tilesOf(phone)) {
      expect(Math.min(tile.w, tile.h), tile.room).toBeGreaterThanOrEqual(MIN_TILE - 1);
      expect(tile.x + tile.w).toBeLessThanOrEqual(320 + 1);
      const room = roomById(tile.room);
      expect(tile.w).toBeCloseTo(room.size.width * tile.scale, 0);
      for (const poi of pois.filter((p) => p.room === tile.room)) {
        const spot = poiSpot(phone, poi)!;
        expect(spot.x).toBeGreaterThanOrEqual(tile.x);
        expect(spot.x).toBeLessThanOrEqual(tile.x + tile.w + 1);
      }
    }
  });

  test("a narrow width wraps tiles and still fits; one floor can be drawn alone", () => {
    const narrow = layoutMap(320, ["l3"]);
    expect(narrow.floors).toHaveLength(1);
    expect(
      tilesOf(narrow)
        .map((t) => t.room)
        .sort(),
    ).toEqual([...roomsOnFloor("l3")].sort());
    for (const tile of tilesOf(narrow)) expect(tile.x + tile.w).toBeLessThanOrEqual(320 + 1);
  });

  test("a press inside a room tile hits that room; in the gaps it hits nothing", () => {
    for (const tile of tiles) {
      // A spot of the tile away from any place icon.
      const free = { x: tile.x + 2, y: tile.y + tile.h - 2 };
      const hit = hitMap(layout, free, []);
      expect(hit, tile.room).toEqual({ kind: "room", room: tile.room });
    }
    expect(hitMap(layout, { x: -5, y: -5 }, pois)).toBeNull();
  });

  test("a place icon wins over its room, within the touch reach, and the nearest wins", () => {
    const poi = pois.find((p) => p.kind === "tv")!;
    const spot = poiSpot(layout, poi)!;
    expect(hitMap(layout, spot, pois)).toMatchObject({ kind: "poi" });
    const near = hitMap(layout, { x: spot.x + POI_HIT - 1, y: spot.y }, [poi]);
    expect(near).toEqual({ kind: "poi", poi });
    const far = hitMap(layout, { x: spot.x + POI_HIT + 4, y: spot.y }, [poi]);
    // Outside the reach it falls back to the room tile (or nothing), never to a place.
    expect(far?.kind).not.toBe("poi");
    // Two places: the closer one is chosen.
    const a = pois[0]!;
    const sa = poiSpot(layout, a)!;
    const hit = hitMap(layout, sa, pois);
    expect(hit).toMatchObject({ kind: "poi" });
  });

  test("places on a floor that is not drawn have no spot and cannot be hit", () => {
    const one = layoutMap(900, ["ground"]);
    const upstairs = pois.find((p) => p.room === ("gym" as LobbyRoomId))!;
    expect(poiSpot(one, upstairs)).toBeNull();
    expect(hitMap(one, { x: 10, y: 10 }, [upstairs])?.kind).not.toBe("poi");
  });
});

describe("routes between rooms", () => {
  test("no hops to where you are; a neighbour is one door", () => {
    expect(roomRoute("office", "office")).toEqual([]);
    const route = roomRoute("office", "library")!;
    expect(route).toHaveLength(1);
    expect(route[0]).toMatchObject({ kind: "door", to: "library" });
  });

  test("another floor goes through the landing rooms and the lift, then doors", () => {
    const route = roomRoute("hallway", "gym")!;
    expect(route[0]).toMatchObject({ kind: "lift", from: "hallway", floor: "l3", to: "rest" });
    expect(route.at(-1)).toMatchObject({ kind: "door", from: "rest", to: "gym" });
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
