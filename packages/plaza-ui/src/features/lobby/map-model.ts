import {
  LOBBY_FLOORS,
  LOBBY_ROOMS,
  doorFrom,
  STAIR_PACE,
  type RoomDoor,
  floorById,
  objectKind,
  roomById,
  roomsOnFloor,
  type LobbyFloorId,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomObject,
  doorSide,
  isNeighbour,
  ROOM_PLAN,
} from "@plaza/contracts";

/**
 * The maths behind the minimap and the full map (pure: no React, no canvas), so it is tested
 * without a browser: how a room's world units land on the minimap, how the full map lays its
 * rooms out, which places the search finds, and which doors and lifts lead from one room to another.
 */

type Point = { x: number; y: number };

// ---------------------------------------------------------------------------------------------
// World to minimap
// ---------------------------------------------------------------------------------------------

/** A room fitted into a box: `scale` map pixels per world unit, `ox` and `oy` where the room starts. */
export type MapFit = { scale: number; ox: number; oy: number; width: number; height: number };

/**
 * Fits a room of `size` into `box` (CSS pixels), centred, keeping its proportions, with `pad`
 * pixels kept clear on every side.
 */
export function fitRoom(
  size: { width: number; height: number },
  box: { width: number; height: number },
  pad = 0,
): MapFit {
  const room = { width: Math.max(1, size.width), height: Math.max(1, size.height) };
  const scale = Math.max(0, Math.min((box.width - pad * 2) / room.width, (box.height - pad * 2) / room.height));
  const width = room.width * scale;
  const height = room.height * scale;
  return { scale, ox: (box.width - width) / 2, oy: (box.height - height) / 2, width, height };
}

/** A world point on the map. */
export const toMap = (fit: MapFit, p: Point): Point => ({ x: fit.ox + p.x * fit.scale, y: fit.oy + p.y * fit.scale });

/** A map point back in the world; null when it is outside the fitted room. */
export function toWorld(fit: MapFit, p: Point, size: { width: number; height: number }): Point | null {
  if (fit.scale <= 0) return null;
  const x = (p.x - fit.ox) / fit.scale;
  const y = (p.y - fit.oy) / fit.scale;
  return x < 0 || y < 0 || x > size.width || y > size.height ? null : { x, y };
}

// ---------------------------------------------------------------------------------------------
// Places the search finds
// ---------------------------------------------------------------------------------------------

export type PoiKind =
  | "computer"
  | "tv"
  | "minigolf"
  | "reception"
  | "shop"
  | "photo"
  | "lift"
  | "meeting"
  | "gym"
  | "coffee"
  | "piano"
  | "aquarium"
  | "restroom";

export type Poi = {
  /** Unique across the building: "<room>:<object id>". */
  id: string;
  kind: PoiKind;
  label: string;
  room: LobbyRoomId;
  /** Where a walk there ends (the object's stand spot). */
  at: Point;
};

export const POI_LABEL: Record<PoiKind, string> = {
  computer: "Computer",
  tv: "TV",
  minigolf: "Mini golf",
  reception: "Reception",
  shop: "Shop",
  photo: "Photo studio",
  lift: "Lift",
  meeting: "Meeting screen",
  gym: "Gym",
  coffee: "Coffee",
  piano: "Piano",
  aquarium: "Aquarium",
  restroom: "Restroom",
};

/** What kind of place an object is, or null. By id first (named props), then by kind. */
export function poiKindOf(object: Pick<RoomObject, "id" | "kind" | "bind">): PoiKind | null {
  const id = object.id;
  if (id === "sink-2") return "restroom";
  if (id === "minigolf") return "minigolf";
  if (id === "reception") return "reception";
  if (id === "cashier") return "shop";
  if (id === "photobooth") return "photo";
  if (id === "piano") return "piano";
  if (id.startsWith("laptop") || object.kind === "terminal") return "computer";
  switch (object.kind) {
    case "tv":
      return "tv";
    case "lift":
      return "lift";
    case "coffee":
    case "espresso":
      return "coffee";
    case "aquarium":
      return "aquarium";
    case "meetingscreen":
    case "sharescreen":
      return "meeting";
    case "exercise":
      return "gym";
    default:
      return null;
  }
}

/** The room's places, one per kind per spot (a row of treadmills is one result, not six). */
export function poisOf(room: Pick<LobbyRoomDef, "id" | "objects">): Poi[] {
  const out: Poi[] = [];
  for (const object of room.objects) {
    const kind = poiKindOf(object);
    if (!kind) continue;
    // Repeats of a kind within 160 units of one already marked collapse into it.
    if (out.some((poi) => poi.kind === kind && Math.hypot(poi.at.x - object.stand.x, poi.at.y - object.stand.y) < 160))
      continue;
    out.push({
      id: `${room.id}:${object.id}`,
      kind,
      label: object.label ?? (objectKind(object.kind).label || POI_LABEL[kind]),
      room: room.id,
      at: { x: object.stand.x, y: object.stand.y },
    });
  }
  return out;
}

/** Every place in the building, for the search list. */
export const allPois = (): Poi[] => LOBBY_ROOMS.flatMap((room) => poisOf(room));

// ---------------------------------------------------------------------------------------------
// Getting from room to room
// ---------------------------------------------------------------------------------------------

/** One hop: through a door of the current room, or up or down in the lift to a floor. */
export type Hop =
  | { kind: "door"; from: LobbyRoomId; door: string; to: LobbyRoomId }
  | { kind: "lift"; from: LobbyRoomId; object: string; floor: LobbyFloorId; to: LobbyRoomId };

/** The lift object of a floor's landing room, or null. */
const liftOf = (room: LobbyRoomId): RoomObject | null =>
  roomById(room).objects.find((object) => object.kind === "lift") ?? null;

/** What a way costs beside the walking, in lobby units walked meanwhile: a door's fade, waiting for the lift. */
const DOOR_COST = 120;
const LIFT_COST = 760;
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** From `at` to `door` and through it. Stairs on the way (the stairwell is all stairs) are walked slower. */
const throughDoor = (room: LobbyRoomDef, door: RoomDoor, at: Point): number =>
  DOOR_COST + apart(at, { x: door.x + door.w / 2, y: door.y + door.h / 2 }) / (room.flights ? STAIR_PACE : 1);

/**
 * The shortest way from `from` to `to` by what there is to walk: doors, the fire stairs, and the lift between floors (it
 * comes out in the landing room of the floor, so a lift hop is only offered from one). `start` is where in `from`
 * it begins. Empty when already there, null when no way exists.
 */
export function roomRoute(from: LobbyRoomId, to: LobbyRoomId, start?: Point): Hop[] | null {
  if (from === to) return [];
  type Node = { room: LobbyRoomId; at: Point; cost: number; by: Hop | null; done: boolean };
  const nodes = new Map<LobbyRoomId, Node>();
  nodes.set(from, { room: from, at: start ?? roomEntryPoint(roomById(from)), cost: 0, by: null, done: false });
  for (;;) {
    let node: Node | null = null;
    for (const one of nodes.values()) if (!one.done && (!node || one.cost < node.cost)) node = one;
    if (!node) return null;
    node.done = true;
    if (node.room === to) {
      const route: Hop[] = [];
      for (let at = node; at.by; at = nodes.get(at.by.from)!) route.unshift(at.by);
      return route;
    }
    const here = node;
    const reach = (hop: Hop, at: Point, cost: number) => {
      const known = nodes.get(hop.to);
      if (known && (known.done || known.cost <= cost)) return;
      nodes.set(hop.to, { room: hop.to, at, cost, by: hop, done: false });
    };
    const def = roomById(here.room);
    for (const door of def.doors) {
      const other = doorFrom(roomById(door.to), here.room);
      reach(
        { kind: "door", from: here.room, door: door.id, to: door.to },
        other?.arrive ?? roomEntryPoint(roomById(door.to)),
        here.cost + throughDoor(def, door, here.at),
      );
    }
    const lift = liftOf(here.room);
    const floorHere = LOBBY_FLOORS.find((floor) => floor.landing === here.room);
    if (lift && floorHere)
      for (const floor of LOBBY_FLOORS)
        if (floor.id !== floorHere.id)
          reach(
            { kind: "lift", from: here.room, object: lift.id, floor: floor.id, to: floor.landing },
            liftOf(floor.landing)?.stand ?? roomEntryPoint(roomById(floor.landing)),
            here.cost + apart(here.at, lift.stand) + LIFT_COST,
          );
  }
}

// ---------------------------------------------------------------------------------------------
// The full map's layout
// ---------------------------------------------------------------------------------------------

/** `scale`: map pixels per world unit, the same for every tile, since they lie on one plan. */
export type Tile = { room: LobbyRoomId; x: number; y: number; w: number; h: number; scale: number };
export type FloorBlock = {
  floor: LobbyFloorId;
  name: string;
  short: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tiles: Tile[];
};
export type MapLayout = { scale: number; width: number; height: number; floors: FloorBlock[] };

/** Over each floor for its name, and between two floors, in CSS pixels. */
export const FLOOR_TITLE = 22;
const FLOOR_GAP = 14;
const SCALE_MAX = 0.24;

/** The floor's rooms where they lie on its plan (contracts lobby-plan.ts), and the box round them. The stairwell is a shaft through all of them and on none. */
function planOf(floor: LobbyFloorId) {
  const rooms = roomsOnFloor(floor).flatMap((room) => {
    const at = ROOM_PLAN[room];
    return at ? [{ room, ...at, w: roomById(room).size.width, h: roomById(room).size.height }] : [];
  });
  const x = Math.min(...rooms.map((room) => room.x));
  const y = Math.min(...rooms.map((room) => room.y));
  return {
    rooms: rooms.map((room) => ({ ...room, x: room.x - x, y: room.y - y })),
    w: Math.max(...rooms.map((room) => room.x + room.w)) - x,
    h: Math.max(...rooms.map((room) => room.y + room.h)) - y,
  };
}

/**
 * The floors, top one first, each as the plan it is: its rooms wall to wall at one scale, in the middle of `width`.
 * `floors` limits which are drawn (the narrow layout shows one). With `fit` all of it stays inside that height too.
 */
export function layoutMap(
  width: number,
  floors: readonly LobbyFloorId[] = [...LOBBY_FLOORS].reverse().map((f) => f.id),
  fit = Infinity,
): MapLayout {
  const plans = floors.map((id) => ({ id, ...planOf(id) }));
  const tall = plans.reduce((sum, plan) => sum + plan.h, 0);
  const rest = plans.length * FLOOR_TITLE + (plans.length - 1) * FLOOR_GAP;
  const scale = Math.max(
    0.01,
    Math.min(SCALE_MAX, (width - 2) / Math.max(...plans.map((plan) => plan.w)), (fit - rest) / tall),
  );
  let y = 0;
  const out = plans.map(({ id, rooms, w, h }): FloorBlock => {
    const { name, short } = floorById(id);
    const left = (width - w * scale) / 2;
    // Edges are rounded, not sizes: two rooms that share a wall share its pixel.
    const tiles = rooms.map((room): Tile => {
      const [x0, y0] = [Math.round(left + room.x * scale), Math.round(FLOOR_TITLE + room.y * scale)];
      return {
        room: room.room,
        x: x0,
        y: y0,
        w: Math.round(left + (room.x + room.w) * scale) - x0,
        h: Math.round(FLOOR_TITLE + (room.y + room.h) * scale) - y0,
        scale,
      };
    });
    const block = { floor: id, name, short, x: 0, y, w: width, h: FLOOR_TITLE + Math.round(h * scale), tiles };
    y += block.h + FLOOR_GAP;
    return block;
  });
  return { scale, width, height: Math.max(0, y - FLOOR_GAP), floors: out };
}

/** The openings between the tiles: where each door is on the map, along its wall. */
export function doorsOf(tiles: readonly Tile[]): { key: string; x: number; y: number; w: number; h: number }[] {
  return tiles.flatMap((tile) => {
    const room = roomById(tile.room);
    return room.doors.flatMap((door) => {
      const next = roomById(door.to);
      // Once per wall, not once from either side.
      if (door.to < tile.room || !isNeighbour(room, next, door)) return [];
      const side = doorSide(room, door);
      const long = Math.max(5, Math.max(door.w, door.h) * tile.scale);
      const cx = tile.x + (side === "left" ? 0 : side === "right" ? tile.w : (door.x + door.w / 2) * tile.scale);
      const cy = tile.y + (side === "top" ? 0 : side === "bottom" ? tile.h : (door.y + door.h / 2) * tile.scale);
      const upright = side === "left" || side === "right";
      const [w, h] = upright ? [3, long] : [long, 3];
      return [{ key: `${tile.room}-${door.id}`, x: cx - w / 2, y: cy - h / 2, w, h }];
    });
  });
}

/** The way from where you are to `to` over the tiles, floor by floor: one line per stretch on foot. */
export function wayOn(
  tiles: readonly Tile[],
  from: LobbyRoomId,
  at: Point | null,
  to: LobbyRoomId,
  spot: Point | null,
): Point[][] {
  const hops = roomRoute(from, to, at ?? undefined);
  if (!hops) return [];
  const put = (room: LobbyRoomId, p: Point): Point | null => {
    const tile = tiles.find((one) => one.room === room);
    return tile ? { x: tile.x + p.x * tile.scale, y: tile.y + p.y * tile.scale } : null;
  };
  const lines: Point[][] = [[]];
  const add = (p: Point | null) => (p ? lines.at(-1)!.push(p) : lines.push([]));
  add(put(from, at ?? roomEntryPoint(roomById(from))));
  for (const hop of hops) {
    const room = roomById(hop.from);
    const via = hop.kind === "door" ? room.doors.find((door) => door.id === hop.door) : null;
    if (via) add(put(hop.from, { x: via.x + via.w / 2, y: via.y + via.h / 2 }));
    else add(put(hop.from, liftOf(hop.from)!.stand));
    // Up or down: the line goes on at the other lift.
    if (hop.kind === "lift") {
      lines.push([]);
      add(put(hop.to, liftOf(hop.to)!.stand));
    }
  }
  add(put(to, spot ?? roomEntryPoint(roomById(to))));
  return lines.filter((line) => line.length > 1);
}

/** Absolute tiles (floor offset applied), for drawing. */
export const tilesOf = (layout: MapLayout): Tile[] =>
  layout.floors.flatMap((floor) => floor.tiles.map((tile) => ({ ...tile, y: tile.y + floor.y })));

/** The room tile's centre point in the room's own units: a walk to a room ends on its spawn area. */
export function roomEntryPoint(room: LobbyRoomDef): Point {
  return { x: room.spawn.x + room.spawn.w / 2, y: room.spawn.y + room.spawn.h / 2 };
}

// ---------------------------------------------------------------------------------------------
// Looks
// ---------------------------------------------------------------------------------------------

/** One tint per room, so the map reads at a glance. */
export const ROOM_TONE: Readonly<Record<LobbyRoomId, string>> = {
  hallway: "#5b8def",
  warehouse: "#c08a52",
  garage: "#8f98a6",
  archive: "#9a7bd1",
  office: "#3fa8a0",
  meeting: "#4f7fc4",
  "meeting-valve": "#6a93cf",
  "meeting-pipe": "#8aa7d8",
  training: "#d6a13a",
  library: "#b5695a",
  server: "#5d6b82",
  cafe: "#c9784a",
  lounge: "#d06a9c",
  pantry: "#d1b04a",
  rest: "#6fb06a",
  gym: "#d5533d",
  garden: "#4aa55f",
  musholla: "#3f9d8f",
  stairwell: "#8c8f8a",
  "restroom-men": "#6f98a3",
  "restroom-women": "#c39a88",
};

/** Search: whether `text` matches every word of `query` (case blind). An empty query matches all. */
export const matchesQuery = (text: string, query: string): boolean => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = text.toLowerCase();
  return words.every((word) => hay.includes(word));
};
