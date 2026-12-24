import {
  LOBBY_FLOORS,
  LOBBY_ROOMS,
  floorById,
  objectKind,
  roomById,
  roomsOnFloor,
  type LobbyFloorId,
  type LobbyRoomDef,
  type LobbyRoomId,
  type RoomObject,
} from "@plaza/contracts";

/**
 * The maths behind the minimap and the full map (pure: no React, no canvas), so it is tested
 * without a browser: how a room's world units land on the minimap, what a click on the full map
 * hits, which places are worth an icon, and which doors and lifts lead from one room to another.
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
// Places worth an icon
// ---------------------------------------------------------------------------------------------

export type PoiKind =
  | "computer"
  | "tv"
  | "minigolf"
  | "reception"
  | "photo"
  | "lift"
  | "meeting"
  | "gym"
  | "coffee"
  | "piano"
  | "aquarium";

export type Poi = {
  /** Unique across the building: "<room>:<object id>". */
  id: string;
  kind: PoiKind;
  label: string;
  room: LobbyRoomId;
  /** Where the icon sits, and where a walk there ends (the object's stand spot). */
  at: Point;
};

export const POI_LABEL: Record<PoiKind, string> = {
  computer: "Computer",
  tv: "TV",
  minigolf: "Mini golf",
  reception: "Reception",
  photo: "Photo studio",
  lift: "Lift",
  meeting: "Meeting screen",
  gym: "Gym",
  coffee: "Coffee",
  piano: "Piano",
  aquarium: "Aquarium",
};

/** How a kind of place is drawn on the map: a colour and a shape (never an emoji). */
export type PoiShape = "dot" | "square" | "diamond" | "ring";
export const POI_STYLE: Record<PoiKind, { colour: string; shape: PoiShape }> = {
  computer: { colour: "#4f7fc4", shape: "square" },
  tv: { colour: "#9a7bd1", shape: "square" },
  minigolf: { colour: "#4aa55f", shape: "ring" },
  reception: { colour: "#d6a13a", shape: "diamond" },
  photo: { colour: "#d06a9c", shape: "ring" },
  lift: { colour: "#e8ecf3", shape: "diamond" },
  meeting: { colour: "#3fa8a0", shape: "square" },
  gym: { colour: "#d5533d", shape: "dot" },
  coffee: { colour: "#c9784a", shape: "dot" },
  piano: { colour: "#b5695a", shape: "ring" },
  aquarium: { colour: "#5bb8e8", shape: "dot" },
};

/** What an object is worth marking as, or null. By id first (named props), then by kind. */
export function poiKindOf(object: Pick<RoomObject, "id" | "kind" | "bind">): PoiKind | null {
  const id = object.id;
  if (id === "minigolf") return "minigolf";
  if (id === "reception") return "reception";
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

/** The room's places, one icon per kind per spot (a row of treadmills is one dot, not six). */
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

/**
 * The fewest hops from `from` to `to`: doors within a floor, the lift between floors (it comes out
 * in the landing room of the floor, so a lift hop is only offered from a landing room). Empty when
 * already there, null when no way exists.
 */
export function roomRoute(from: LobbyRoomId, to: LobbyRoomId): Hop[] | null {
  if (from === to) return [];
  const previous = new Map<LobbyRoomId, Hop>();
  const seen = new Set<LobbyRoomId>([from]);
  const queue: LobbyRoomId[] = [from];
  while (queue.length > 0) {
    const room = queue.shift()!;
    const hops: Hop[] = roomById(room).doors.map((door) => ({ kind: "door", from: room, door: door.id, to: door.to }));
    const lift = liftOf(room);
    const here = LOBBY_FLOORS.find((floor) => floor.landing === room);
    if (lift && here)
      for (const floor of LOBBY_FLOORS)
        if (floor.id !== here.id)
          hops.push({ kind: "lift", from: room, object: lift.id, floor: floor.id, to: floor.landing });
    for (const hop of hops) {
      if (seen.has(hop.to)) continue;
      seen.add(hop.to);
      previous.set(hop.to, hop);
      if (hop.to === to) {
        const route: Hop[] = [];
        for (let at: LobbyRoomId = to; at !== from;) {
          const step = previous.get(at)!;
          route.unshift(step);
          at = step.from;
        }
        return route;
      }
      queue.push(hop.to);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The full map's layout and hit testing
// ---------------------------------------------------------------------------------------------

/** `scale` is this tile's own map pixels per world unit (a small room is enlarged to `MIN_TILE`, same proportions). */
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

/** Space between tiles, and around a floor's title row, in CSS pixels. */
export const TILE_GAP = 8;
export const FLOOR_TITLE = 22;
const FLOOR_GAP = 14;
/** No tile is smaller than this across its short side: a finger can land on it (44, the touch minimum). */
export const MIN_TILE = 44;

/**
 * Lays the floors out top floor first, each floor's rooms as tiles in proportion to their real
 * size, wrapped to `width`. `floors` limits which floors are drawn (the narrow layout shows one).
 * With `fit`, the tiles are as big as they can be with all of it in that height (the docked map).
 */
export function layoutMap(
  width: number,
  floors: readonly LobbyFloorId[] = [...LOBBY_FLOORS].reverse().map((f) => f.id),
  fit?: number,
  /** Kept free over every tile for its name, CSS pixels. */
  caption = 0,
): MapLayout {
  const widest = Math.max(...LOBBY_ROOMS.map((room) => room.size.width));
  if (fit !== undefined) {
    // Rows wrap differently at each scale, so the biggest that fits is found by trying them, down to one that scrolls.
    let scale = Math.min(FIT_MAX, (width - TILE_GAP) / widest);
    let layout = placeFloors(width, floors, scale, caption);
    while (layout.height > fit && scale > FIT_MIN) {
      scale -= FIT_STEP;
      layout = placeFloors(width, floors, scale, caption);
    }
    return layout;
  }
  // One scale for the whole building: the widest room fills about a third of the row, never less than 0.04.
  return placeFloors(width, floors, Math.min(0.12, Math.max(0.04, (width - TILE_GAP * 2) / (widest * 2.4))), caption);
}

const FIT_MAX = 0.24;
const FIT_MIN = 0.05;
const FIT_STEP = 0.004;

function placeFloors(width: number, floors: readonly LobbyFloorId[], scale: number, caption: number): MapLayout {
  let y = 0;
  const out: FloorBlock[] = [];
  for (const id of floors) {
    const info = floorById(id);
    const tiles: Tile[] = [];
    let x = 0;
    let rowY = FLOOR_TITLE;
    let rowH = 0;
    for (const roomId of roomsOnFloor(id)) {
      const size = roomById(roomId).size;
      const own = scale * Math.max(1, MIN_TILE / (Math.min(size.width, size.height) * scale));
      const w = Math.round(size.width * own);
      const h = Math.round(size.height * own);
      if (x > 0 && x + w > width) {
        x = 0;
        rowY += rowH + TILE_GAP;
        rowH = 0;
      }
      tiles.push({ room: roomId, x, y: rowY + caption, w, h, scale: own });
      x += w + TILE_GAP;
      rowH = Math.max(rowH, h + caption);
    }
    const h = rowY + rowH;
    out.push({ floor: id, name: info.name, short: info.short, x: 0, y, w: width, h, tiles });
    y += h + FLOOR_GAP;
  }
  return { scale, width, height: Math.max(0, y - FLOOR_GAP), floors: out };
}

/** Absolute tiles (floor offset applied), for drawing and hit testing. */
export const tilesOf = (layout: MapLayout): Tile[] =>
  layout.floors.flatMap((floor) => floor.tiles.map((tile) => ({ ...tile, y: tile.y + floor.y })));

export type MapHit = { kind: "poi"; poi: Poi } | { kind: "room"; room: LobbyRoomId } | null;

/** A place is hit within this many CSS pixels of its icon (44 across, the touch minimum). */
export const POI_HIT = 22;

/** Where a poi's icon sits on the layout's page, or null when its floor is not drawn. */
export function poiSpot(layout: MapLayout, poi: Poi): Point | null {
  const tile = tilesOf(layout).find((candidate) => candidate.room === poi.room);
  return tile ? { x: tile.x + poi.at.x * tile.scale, y: tile.y + poi.at.y * tile.scale } : null;
}

/**
 * What a press at `p` (CSS pixels on the layout) hits: the nearest place icon within `POI_HIT`, else
 * the room tile under it, else nothing. Places win because they sit inside their room's tile.
 */
export function hitMap(layout: MapLayout, p: Point, pois: readonly Poi[] = allPois(), reach = POI_HIT): MapHit {
  let best: { poi: Poi; d: number } | null = null;
  for (const poi of pois) {
    const spot = poiSpot(layout, poi);
    if (!spot) continue;
    const d = Math.hypot(spot.x - p.x, spot.y - p.y);
    if (d <= reach && (!best || d < best.d)) best = { poi, d };
  }
  if (best) return { kind: "poi", poi: best.poi };
  const tile = tilesOf(layout).find((t) => p.x >= t.x && p.x <= t.x + t.w && p.y >= t.y && p.y <= t.y + t.h);
  return tile ? { kind: "room", room: tile.room } : null;
}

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
};

/** Search: whether `text` matches every word of `query` (case blind). An empty query matches all. */
export const matchesQuery = (text: string, query: string): boolean => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = text.toLowerCase();
  return words.every((word) => hay.includes(word));
};
