import { doorSide, privateRoom, type LobbyRoomDef, type LobbyRoomId, type SeasonId } from "@plaza/contracts";
import { roomFootprints, windowsOf } from "./room-art";
import { OUTDOOR } from "./room-art-world";
import {
  bulb,
  flicker,
  garlandBow,
  garlandStill,
  pennant,
  PROPS,
  spread,
  swagCord,
  swagNail,
  swagPoints,
  twinkle,
  type Box,
  type C,
  type Light,
  type Motion,
  type PropDef,
  type PropKind,
  type Swag,
} from "./season-props";
import { skyAt } from "./sky";
import { switched } from "./world-play";
import { onCanvasReset } from "./canvas-reset";
import { sharpScale } from "./sharp-scale";

/**
 * Seasonal decor for the lobby, in three layers:
 *
 * - `paintSeasonDecor` paints the still decor (a tree's boughs, banners, gift piles, the fir garland)
 *   once onto a copy of the room's cached layer at its display scale, so a frame still draws the
 *   room with one `drawImage`.
 * - `drawSeasonLive` draws what moves, in room units under the people: lanterns swaying on their
 *   cords, bunting, twinkling bulbs, candle flames, bobbing ghosts, fireworks in the windows. Moving
 *   bodies are sprites painted once per scale; everything outside the camera is skipped.
 * - `drawSeasonLight` goes after the lights-off tint: the season's colour tint (stronger at night)
 *   and the glow of every lamp, flame and bulb, so they still shine with the lights off.
 *
 * `drawSeasonOverlay` adds the drifting particles in screen space, capped at 70.
 *
 * Placement reads room data, not pixels: the painters' own footprints (`roomFootprints`), objects,
 * seats, doors, windows, blocks and the spawn. Props hang on bare wall and stand along the back wall
 * or the side walls, never on a door's way in, a seat, an object or its use spot. A room without a
 * row in `ROOM_DECOR` still gets decor, so new rooms need nothing here.
 */

export type ParticleKind = "confetti" | "hearts" | "petals" | "sparkle" | "leaves";

export type LineKind =
  | { kind: "bunting"; colors: readonly string[]; shape?: "flag" | "heart" }
  | { kind: "garland" }
  | { kind: "lights"; colors: readonly string[] }
  | { kind: "lanterns" };

export type SeasonDecor = {
  /** Along the top of the wall, swag to swag. */
  line: LineKind | null;
  /** One wide piece per room on the widest bare wall (a banner), if it fits. */
  banner: PropKind | null;
  /** Hung on bare wall, cycled, spread along it. */
  hang: { props: readonly PropKind[]; max: number } | null;
  /** Floor pieces against the back or side walls, the first is the room's centrepiece. */
  stand: readonly PropKind[];
  /** Things that float high on the wall (bats, ghosts). */
  float: { props: readonly PropKind[]; count: number } | null;
  /** Small things on bare floor. */
  scatter: { prop: PropKind; count: number } | null;
  cobwebs?: boolean;
  /** Fireworks in the windows. */
  windows?: "fireworks";
  particles: { kind: ParticleKind; colors: readonly string[]; density: number } | null;
  /** Fixed looks for props with several (candles: 0 cream, 1 black and purple, 2 red). */
  variants?: Partial<Record<PropKind, number>>;
  /** A colour over the room and everyone in it: `alpha` by day, `night` added after dark. */
  tint: { colour: string; alpha: number; night: number } | null;
};

const RED_WHITE = ["#d8202e", "#f7f5f2"] as const;

export const SEASON_DECOR: Readonly<Record<SeasonId, SeasonDecor>> = {
  christmas: {
    line: { kind: "garland" },
    banner: null,
    hang: { props: ["wreath", "stocking"], max: 5 },
    stand: ["tree", "gifts", "poinsettia", "candles", "poinsettia"],
    variants: { candles: 0 },
    float: null,
    scatter: null,
    // Jakarta: no snow indoors. Warm motes drift instead.
    particles: { kind: "sparkle", colors: ["#ffe08a", "#fff6d0", "#ffb36b"], density: 0.35 },
    tint: { colour: "#ffb066", alpha: 0.04, night: 0.05 },
  },
  "new-year": {
    line: { kind: "bunting", colors: ["#f2c94c", "#c0c7d0", "#1f2d5a"] },
    banner: null,
    hang: { props: ["star", "discoBall", "star"], max: 5 },
    stand: ["balloons", "balloons", "candles"],
    variants: { candles: 0, balloons: 0 },
    float: null,
    scatter: { prop: "scatterConfetti", count: 16 },
    windows: "fireworks",
    particles: { kind: "confetti", colors: ["#f2c94c", "#e0457b", "#3c64b1", "#2f9e6e", "#ffffff"], density: 0.7 },
    tint: { colour: "#4a5ad0", alpha: 0, night: 0.06 },
  },
  valentine: {
    line: { kind: "bunting", colors: ["#e0457b", "#ffffff", "#c8102e"], shape: "heart" },
    banner: null,
    hang: { props: ["heart"], max: 6 },
    stand: ["balloons", "roses", "candles"],
    variants: { candles: 2, balloons: 1 },
    float: null,
    scatter: { prop: "scatterPetals", count: 14 },
    particles: { kind: "hearts", colors: ["#e0457b", "#ff9ec0", "#c8102e"], density: 0.4 },
    tint: { colour: "#ff78aa", alpha: 0.04, night: 0.05 },
  },
  imlek: {
    line: { kind: "lanterns" },
    banner: "lionBanner",
    hang: { props: ["roundLantern", "paperCut", "angpao", "firecrackers"], max: 6 },
    stand: ["kumquat", "kumquat"],
    float: null,
    scatter: null,
    particles: { kind: "sparkle", colors: ["#f2c94c", "#ffe08a", "#ff6a4a"], density: 0.3 },
    tint: { colour: "#e03a2a", alpha: 0.035, night: 0.05 },
  },
  ramadan: {
    line: { kind: "lights", colors: ["#ffd66b", "#fff3c4", "#ffb86b"] },
    banner: "mosqueBanner",
    variants: { mosqueBanner: 0 },
    hang: { props: ["fanous", "crescentStar"], max: 6 },
    stand: ["floorLantern", "bedug"],
    float: null,
    scatter: null,
    particles: { kind: "sparkle", colors: ["#ffe08a", "#ffffff"], density: 0.25 },
    tint: { colour: "#2a3c90", alpha: 0.05, night: 0.06 },
  },
  lebaran: {
    line: { kind: "bunting", colors: ["#1f8a5b", "#f2c94c", "#ffffff"] },
    banner: "mosqueBanner",
    variants: { mosqueBanner: 1 },
    hang: { props: ["ketupat", "fanous", "crescentStar"], max: 6 },
    stand: ["bedug", "floorLantern"],
    float: null,
    scatter: null,
    particles: { kind: "sparkle", colors: ["#f2c94c", "#ffffff"], density: 0.25 },
    tint: { colour: "#2a9a64", alpha: 0.035, night: 0.04 },
  },
  iduladha: {
    line: { kind: "bunting", colors: ["#2a7f62", "#f2c94c"] },
    banner: "mosqueBanner",
    variants: { mosqueBanner: 1 },
    hang: { props: ["crescentStar", "fanous"], max: 5 },
    stand: ["floorLantern"],
    float: null,
    scatter: null,
    particles: null,
    tint: { colour: "#2a8070", alpha: 0.035, night: 0.04 },
  },
  easter: {
    line: { kind: "bunting", colors: ["#f7b2d9", "#9fd8f5", "#fff08a", "#b8f2b0"] },
    banner: null,
    hang: { props: ["flowerWreath"], max: 5 },
    variants: { flowerWreath: 0 },
    stand: ["eggBasket", "bunny", "tulips", "bunny"],
    float: null,
    scatter: { prop: "scatterEgg", count: 9 },
    particles: { kind: "petals", colors: ["#ffffff", "#ffd1e8"], density: 0.25 },
    tint: null,
  },
  waisak: {
    line: { kind: "bunting", colors: ["#2a5fb0", "#f2c94c", "#d8202e", "#f7f5f2", "#f08a2a"] },
    banner: null,
    hang: { props: ["lotusLantern"], max: 6 },
    stand: ["lotusLamp", "lotusLamp", "vase"],
    float: null,
    scatter: null,
    particles: { kind: "sparkle", colors: ["#ffd447", "#fff6c9"], density: 0.3 },
    tint: { colour: "#ffbe3c", alpha: 0.035, night: 0.04 },
  },
  kartini: {
    line: { kind: "bunting", colors: ["#b5487a", "#ffffff", "#f2c94c"] },
    banner: "batikBanner",
    hang: { props: ["flowerWreath"], max: 4 },
    variants: { flowerWreath: 1 },
    stand: ["vase", "vase"],
    float: null,
    scatter: { prop: "scatterPetals", count: 8 },
    particles: { kind: "petals", colors: ["#ffffff", "#ffd1e8"], density: 0.22 },
    tint: null,
  },
  merdeka: {
    line: { kind: "bunting", colors: RED_WHITE },
    banner: null,
    hang: { props: ["flag", "rosette"], max: 6 },
    stand: ["flagPole", "umbul", "flagPole", "umbul"],
    float: null,
    scatter: null,
    particles: { kind: "confetti", colors: [...RED_WHITE], density: 0.3 },
    tint: null,
  },
  halloween: {
    line: { kind: "bunting", colors: ["#e8731c", "#2b2233", "#7d3c98"] },
    banner: null,
    hang: null,
    stand: ["pumpkins", "cauldron", "candles", "pumpkins"],
    variants: { candles: 1 },
    float: { props: ["bat", "ghost", "bat", "ghost", "bat"], count: 5 },
    scatter: { prop: "scatterPumpkin", count: 5 },
    cobwebs: true,
    particles: { kind: "leaves", colors: ["#e8731c", "#a0522d", "#d4a017"], density: 0.3 },
    tint: { colour: "#2a1050", alpha: 0.14, night: 0.08 },
  },
};

/**
 * Per-room tuning; a room without a row gets the defaults. `hero` is where the centrepiece prefers
 * to stand (share of the room's width), `scale` grows props in big rooms, `wall: false` is for
 * rooms with no wall to hang things on (the roof garden). `spots` pins a floor prop to one place.
 */
type RoomPlan = {
  hero?: number;
  scale?: number;
  wall?: boolean;
  spots?: Partial<Record<PropKind, { x: number; y: number; s: number; variant: number }>>;
};
const ROOM_DECOR: Partial<Record<LobbyRoomId, RoomPlan>> = {
  // The tree stands where the real one does: by the glass front, between the fountain and the way in.
  hallway: { spots: { tree: { x: 780, y: 729, s: 1.1, variant: 1 } } },
  garden: { wall: false, scale: 1.15 },
  warehouse: { scale: 1.15 },
  garage: { scale: 1.15 },
  office: { scale: 1.1 },
};

/** Nothing at all: no props, lines, lights, tint or drifting motes. */
const BARE: SeasonDecor = {
  line: null,
  banner: null,
  hang: null,
  stand: [],
  float: null,
  scatter: null,
  particles: null,
  tint: null,
};
/** A few still lanterns for the prayer room: no bunting, crowd of props, tint or drifting motes. */
const QUIET: SeasonDecor = { ...BARE, hang: { props: ["fanous", "crescentStar"], max: 2 }, stand: ["floorLantern"] };
/** The musholla marks its own days only: Ramadan, Idul Fitri and Idul Adha. Every other season leaves it as it is. */
const MUSHOLLA_DECOR: Partial<Record<SeasonId, SeasonDecor>> = { ramadan: QUIET, lebaran: QUIET, iduladha: QUIET };

/** The restrooms get one wreath at Christmas, and are otherwise left alone. */
const WREATH: SeasonDecor = { ...BARE, hang: { props: ["wreath"], max: 1 } };

/** The fire stairs hang things on the wall only: nothing ever stands on a landing or in front of a flight. */
const STAIR_DECOR = new Map(
  Object.values(SEASON_DECOR).map((decor): [SeasonDecor, SeasonDecor] => [
    decor,
    { ...decor, stand: [], scatter: null },
  ]),
);

/** What `season` puts in the room. Every pass below reads its decor through here. */
export const decorIn = (room: Pick<LobbyRoomDef, "id">, season: SeasonId): SeasonDecor =>
  room.id === "musholla"
    ? (MUSHOLLA_DECOR[season] ?? BARE)
    : privateRoom(room.id)
      ? season === "christmas"
        ? WREATH
        : BARE
      : room.id === "stairwell"
        ? STAIR_DECOR.get(SEASON_DECOR[season])!
        : SEASON_DECOR[season];

/** The season as the room keeps it: null where it leaves the room bare (the pets' hats follow this too). */
export const seasonIn = (room: Pick<LobbyRoomDef, "id">, season: SeasonId | null): SeasonId | null =>
  season && decorIn(room, season) !== BARE ? season : null;

// ---------------------------------------------------------------------------------------------
// Placement (pure, from room data)
// ---------------------------------------------------------------------------------------------

export type Placed = { prop: PropKind; x: number; y: number; s: number; seed: number; variant: number };
export type SeasonPlan = {
  items: Placed[];
  swags: Swag[];
  webs: { x: number; flip: boolean }[];
  /** Window glass, for fireworks. `blinds` is the switch that hides it, if any. */
  windows: (Box & { blinds: string | null })[];
  /** Where people walk and use things, kept clear (tests check against it). */
  clear: Box[];
  /** Things high on the wall that a pennant or bulb must not cover. */
  high: Box[];
};

const grow = (b: Box, m: number): Box => ({ x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 });
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const around = (x: number, y: number, r: number): Box => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 });

const CELL = 64;
/** Whether anything in `boxes` overlaps a box, asked thousands of times for one plan: looked up by where they are, in squares of `CELL`. */
function overlapIn(boxes: readonly Box[], size: { width: number; height: number }): (box: Box) => boolean {
  const cols = Math.ceil(size.width / CELL) + 1;
  const rows = Math.ceil(size.height / CELL) + 1;
  const cells: Box[][] = Array.from({ length: cols * rows }, () => []);
  // What sticks out over an edge counts in the square at the edge, for both sides of the question.
  const col = (x: number) => Math.max(0, Math.min(cols - 1, Math.floor(x / CELL)));
  const row = (y: number) => Math.max(0, Math.min(rows - 1, Math.floor(y / CELL)));
  for (const b of boxes)
    for (let j = row(b.y); j <= row(b.y + b.h); j++)
      for (let i = col(b.x); i <= col(b.x + b.w); i++) cells[j * cols + i]!.push(b);
  return (box) => {
    const [i0, i1, j1] = [col(box.x), col(box.x + box.w), row(box.y + box.h)];
    for (let j = row(box.y); j <= j1; j++)
      for (let i = i0; i <= i1; i++) for (const b of cells[j * cols + i]!) if (overlaps(b, box)) return true;
    return false;
  };
}

/** Wall bottom as room-art paints it. */
const wallBottomOf = (room: LobbyRoomDef) => room.walk.minY - 26;

function hashSeed(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Seeded so every client puts the scatter in the same places. */
function rng(seed: string) {
  let h = Math.floor(hashSeed(seed) * 4294967296);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** The floor people need: door ways and arrival spots, the spawn, seats and where objects are used. */
export function keepClear(room: LobbyRoomDef): Box[] {
  const out: Box[] = [];
  const wb = wallBottomOf(room);
  for (const door of room.doors) {
    const side = doorSide(room, door);
    if (side === "top") out.push({ x: door.x - 30, y: wb - 4, w: door.w + 60, h: door.arrive.y - wb + 40 });
    else out.push(grow(door, 36));
    out.push(around(door.arrive.x, door.arrive.y, 36));
  }
  out.push(grow(room.spawn, 20));
  for (const seat of room.seats) out.push(around(seat.x, seat.y, 30));
  for (const o of room.objects) out.push(around(o.stand.x, o.stand.y, 28));
  for (const b of room.blocks ?? []) out.push(grow(b, 6));
  return out;
}

/** Things already in the room: furniture and wall pieces, objects, door frames. Windows apart. */
function things(room: LobbyRoomDef): Box[] {
  const area = room.size.width * room.size.height;
  const wb = wallBottomOf(room);
  const out: Box[] = roomFootprints(room)
    // Long thin bands (a trim along the whole wall, a kerb) are part of the room, not things.
    .filter((c) => c.w > 0 && c.h > 0 && c.w * c.h < area * 0.2 && !(c.w > room.size.width * 0.5 && c.h < 16))
    .map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h }));
  for (const o of room.objects) out.push(grow(o, 6));
  for (const door of room.doors) {
    const side = doorSide(room, door);
    if (side === "top") out.push({ x: door.x - 14, y: wb - 100, w: door.w + 28, h: 118 });
    else if (side === "bottom") out.push({ x: door.x - 14, y: room.size.height - 34, w: door.w + 28, h: 34 });
    else out.push({ x: door.x - 20, y: door.y - 14, w: door.w + 40, h: door.h + 28 });
  }
  return out;
}

const plans = new Map<string, SeasonPlan>();

/** Where `season`'s decor goes in `room`, cached per room layout and season. */
export function seasonPlan(room: LobbyRoomDef, season: SeasonId): SeasonPlan {
  const key = `${room.id}:${room.layout}:${room.size.width}x${room.size.height}:${room.objects.length}:${season}`;
  const hit = plans.get(key);
  if (hit) return hit;
  const plan = makePlan(room, season);
  plans.set(key, plan);
  return plan;
}

function boundsAt(def: PropDef, x: number, y: number, s: number): Box {
  const b = def.bounds;
  return { x: x + b.x * s, y: y + b.y * s, w: b.w * s, h: b.h * s };
}

function makePlan(room: LobbyRoomDef, season: SeasonId): SeasonPlan {
  const decor = decorIn(room, season);
  const tune = ROOM_DECOR[room.id] ?? {};
  const { width, height } = room.size;
  const wb = wallBottomOf(room);
  const hasWall = tune.wall ?? !OUTDOOR.has(room.id);
  const scale = tune.scale ?? 1;
  const clear = keepClear(room);
  const solid = things(room);
  const onClear = overlapIn(clear, room.size);
  const onSolid = overlapIn(solid, room.size);
  const wins = windowsOf(room);
  const winBoxes = wins.map((w) => ({ x: w.x - 16, y: 0, w: w.w + 32, h: 56 }));
  const taken: Box[] = [];
  const items: Placed[] = [];
  let n = 0;
  const seedOf = () => hashSeed(`${room.id}:${season}:${n++}`);
  const add = (prop: PropKind, x: number, y: number, s: number, pinned?: number) => {
    const seed = seedOf();
    const variants = (PROPS[prop] as PropDef).variants ?? 1;
    const variant = pinned ?? decor.variants?.[prop] ?? Math.floor(seed * 997) % variants;
    items.push({ prop, x, y, s, seed, variant });
  };
  const freeOf = (box: Box, windows: boolean) =>
    box.x >= 14 &&
    box.x + box.w <= width - 14 &&
    box.y >= -4 &&
    !onSolid(box) &&
    !taken.some((b) => overlaps(b, box)) &&
    (!windows || !winBoxes.some((b) => overlaps(b, box)));

  // The banner first, high on the widest bare stretch of wall nearest the middle.
  if (hasWall && decor.banner) {
    const def = PROPS[decor.banner] as PropDef;
    const top = 8;
    const s = Math.min(1.2, (wb - 6 - top) / def.bounds.h) * scale;
    if (s >= 0.6) {
      const xs: number[] = [];
      for (let x = 20; x < width - 20; x += 6) xs.push(x);
      xs.sort((a, b) => Math.abs(a - width * 0.5) - Math.abs(b - width * 0.5));
      for (const x of xs) {
        const box = grow(boundsAt(def, x, top, s), 6);
        if (!freeOf(box, true)) continue;
        add(decor.banner, x, top, s);
        taken.push(grow(box, 10));
        break;
      }
    }
  }

  // Lines: along every bare stretch of the top of the wall, cut into swags of about 100 units.
  // Only the cord must be clear; pennants and bulbs that would cover a thing are left off.
  const swags: Swag[] = [];
  if (hasWall && decor.line) {
    const sag = Math.min(9, Math.max(5, (wb - 20) * 0.16));
    const blockedAt = (x: number) => {
      const band = { x: x - 2, y: 0, w: 4, h: sag + 5 };
      return onSolid(band) || taken.some((b) => overlaps(b, band));
    };
    let start: number | null = null;
    for (let x = 14; x <= width - 14; x += 4) {
      const end = x + 4 > width - 14 || blockedAt(x);
      if (start === null && !blockedAt(x)) start = x;
      if (start !== null && end) {
        const stop = blockedAt(x) ? x - 6 : x;
        const run = stop - start;
        if (run >= 48) {
          const count = Math.max(1, Math.round(run / 100));
          const step = run / count;
          for (let i = 0; i < count; i++)
            swags.push({ x0: start + i * step, x1: start + (i + 1) * step, y: 4, sag: sag * Math.min(1, step / 90) });
        }
        start = null;
      }
    }
    for (const swag of swags) {
      taken.push({ x: swag.x0, y: 0, w: swag.x1 - swag.x0, h: swag.sag + 12 });
      if (decor.line.kind === "lanterns")
        for (const pt of swagPoints(swag, 56)) {
          // The cord may cross a window; a lantern hanging over the glass may not.
          const box = grow(boundsAt(PROPS.smallLantern, pt.x, pt.y + 1, 0.85), 2);
          if (!onSolid(box) && !winBoxes.some((b) => overlaps(b, box))) add("smallLantern", pt.x, pt.y + 1, 0.85);
        }
    }
  }
  const hook = swags.length > 0 ? 20 : 12;
  const room4wall = wb - 8 - hook;

  // Hung props: every bare spot, then an even pick from them, at most `max`.
  if (hasWall && decor.hang) {
    const kinds = decor.hang.props;
    const left = Math.min(...kinds.map((k) => (PROPS[k] as PropDef).bounds.x));
    const right = Math.max(...kinds.map((k) => (PROPS[k] as PropDef).bounds.x + (PROPS[k] as PropDef).bounds.w));
    const widest = right - left;
    const tallest = Math.max(...kinds.map((k) => (PROPS[k] as PropDef).bounds.h));
    const s = Math.min(1.25, room4wall / tallest) * scale;
    if (s >= 0.6) {
      const spots: number[] = [];
      for (let x = 20; x < width - 20; x += 4) {
        const box = grow({ x: x + left * s, y: hook - 4, w: widest * s, h: tallest * s + 4 }, 3);
        if (!freeOf(box, true)) continue;
        if (spots.length === 0 || x - spots[spots.length - 1]! >= widest * s + 50) spots.push(x);
      }
      const max = Math.min(decor.hang.max, spots.length);
      for (let i = 0; i < max; i++) {
        const x = spots[Math.floor(((i + 0.5) * spots.length) / max)]!;
        const prop = kinds[i % kinds.length]!;
        const def = PROPS[prop] as PropDef;
        add(prop, x, hook, s);
        taken.push(grow(boundsAt(def, x, hook, s), 4));
      }
    }
  }

  // Floats: high on bare wall, with room to drift.
  if (decor.float) {
    const kinds = decor.float.props;
    const s = Math.min(1.2, Math.max(0.8, room4wall / 34)) * scale;
    let placed = 0;
    for (let i = 0; i < 40 && placed < decor.float.count; i++) {
      const prop = kinds[placed % kinds.length]!;
      const def = PROPS[prop] as PropDef;
      const x = 40 + spread(i, 5) * (width - 80);
      const y = hook + 6 - def.bounds.y * s;
      // High on bare wall if there is room, else hovering over the floor near the back wall.
      let fy = y;
      let box = grow(boundsAt(def, x, fy, s), 10);
      if (box.y + box.h > wb || !freeOf(box, true)) {
        // On the stairs only the wall is theirs: lower down it would hang over a landing.
        if (room.id === "stairwell") continue;
        fy = wb + 30 + spread(i, 9) * 60;
        box = grow(boundsAt(def, x, fy, s), 10);
        if (onClear(box) || !freeOf(box, false)) continue;
      }
      add(prop, x, fy, s);
      taken.push(box);
      placed += 1;
    }
  }

  // Floor props: along the back wall first (nearest their target), else along a side wall.
  const targets = [tune.hero ?? 0.86, 0.14, 0.62, 0.38, 0.95, 0.05];
  decor.stand.forEach((prop, i) => {
    const def = PROPS[prop] as PropDef;
    const spot = tune.spots?.[prop];
    if (spot) {
      add(prop, spot.x, spot.y, spot.s, spot.variant);
      taken.push(grow(boundsAt(def, spot.x, spot.y, spot.s), 14));
      return;
    }
    const foot = def.foot ?? def.bounds;
    const s0 = 1.15 * scale;
    const fits = (x: number, y: number, s: number, windows: boolean) => {
      const f = { x: x + foot.x * s, y: y + foot.y * s, w: foot.w * s, h: foot.h * s };
      if (f.y + f.h > room.walk.maxY + 10 || onClear(f)) return false;
      return freeOf(grow(boundsAt(def, x, y, s), 4), windows);
    };
    const target = width * targets[i % targets.length]!;
    const xs: number[] = [];
    for (let x = 30; x < width - 30; x += 6) xs.push(x);
    xs.sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
    // Rows a little way out from the wall: a tall prop that cannot fit its height against the wall
    // stands further out rather than shrinking to a toy.
    for (const windows of [true, false])
      for (const out of [0, 22, 46, 72, 100, 130]) {
        const y = wb + 6 + foot.h * s0 + out;
        // Tall props stay under the swags along the top of the wall.
        const s = Math.min(s0, (y - hook - 2) / -def.bounds.y);
        if (s < 0.75 * scale) continue;
        for (const x of xs)
          if (fits(x, y, s, windows)) {
            add(prop, x, y, s);
            taken.push(grow(boundsAt(def, x, y, s), 14));
            return;
          }
      }
    const s = s0;
    // Side walls, front half first so the back stays airy.
    const half = (Math.max(foot.w, def.bounds.w) * s) / 2 + 22;
    for (let yy = height - 40; yy > wb + 60; yy -= 8)
      for (const x of [half, width - half])
        if (fits(x, yy, s, false)) {
          add(prop, x, yy, s);
          taken.push(grow(boundsAt(def, x, yy, s), 14));
          return;
        }
  });

  // Scatter: seeded spots on bare floor, off every path.
  if (decor.scatter) {
    const def = PROPS[decor.scatter.prop] as PropDef;
    const random = rng(`${room.id}:${season}`);
    let placed = 0;
    for (let tries = 0; tries < decor.scatter.count * 40 && placed < decor.scatter.count; tries++) {
      const x = 40 + random() * (width - 80);
      const y = wb + 40 + random() * (height - wb - 70);
      const box = grow(boundsAt(def, x, y, 1.2), 4);
      if (onClear(box) || !freeOf(box, false)) continue;
      add(decor.scatter.prop, x, y, 1.2);
      taken.push(grow(box, 20));
      placed += 1;
    }
  }

  const webs: { x: number; flip: boolean }[] = [];
  if (hasWall && decor.cobwebs)
    for (const flip of [false, true]) {
      const box = flip ? { x: width - 60, y: 0, w: 46, h: 46 } : { x: 14, y: 0, w: 46, h: 46 };
      if (!onSolid(box)) webs.push({ x: flip ? width - 14 : 14, flip });
    }

  const windows = wins.map((w) => ({
    x: w.x + 4,
    y: w.y + 4,
    w: w.w - 8,
    h: Math.max(4, w.h - 8),
    blinds: room.objects.find((o) => o.bind === "blinds")?.id ?? null,
  }));
  return { items, swags, webs, windows, clear, high: solid.filter((b) => b.y < 40) };
}

// ---------------------------------------------------------------------------------------------
// The still layer
// ---------------------------------------------------------------------------------------------

function cobweb(c: C, x: number, flip: boolean) {
  const s = flip ? -1 : 1;
  c.strokeStyle = "rgba(235,235,245,0.55)";
  c.lineWidth = 0.6;
  c.lineCap = "round";
  c.beginPath();
  const spokes = 6;
  for (let i = 0; i <= spokes; i++) {
    const a = (i / spokes) * (Math.PI / 2);
    c.moveTo(x, 0);
    c.lineTo(x + s * Math.cos(a) * 44, Math.sin(a) * 44);
  }
  for (const r of [10, 19, 28, 37]) {
    for (let i = 0; i < spokes; i++) {
      const a0 = (i / spokes) * (Math.PI / 2);
      const a1 = ((i + 1) / spokes) * (Math.PI / 2);
      const mid = (a0 + a1) / 2;
      const p0 = { x: x + s * Math.cos(a0) * r, y: Math.sin(a0) * r };
      const p1 = { x: x + s * Math.cos(a1) * r, y: Math.sin(a1) * r };
      if (i === 0) c.moveTo(p0.x, p0.y);
      c.quadraticCurveTo(x + s * Math.cos(mid) * r * 0.86, Math.sin(mid) * r * 0.86, p1.x, p1.y);
    }
  }
  c.stroke();
}

function lineStill(c: C, line: LineKind, swags: readonly Swag[]) {
  for (const swag of swags) {
    if (line.kind === "garland") {
      garlandStill(c, swag);
      continue;
    }
    if (line.kind === "lanterns") swagCord(c, swag, "#b3121f", 1.1);
    else if (line.kind === "lights") swagCord(c, swag, "#3a3a3a", 0.8);
    else swagCord(c, swag, "rgba(70,55,40,0.85)", 0.8);
  }
  for (const swag of swags) {
    if (line.kind === "garland") {
      garlandBow(c, swag.x0, swag.y);
      garlandBow(c, swag.x1, swag.y);
    } else {
      const colour = line.kind === "bunting" ? line.colors[0]! : "#d4a017";
      swagNail(c, swag.x0, swag.y, colour);
      swagNail(c, swag.x1, swag.y, colour);
    }
  }
}

function drawStill(c: C, it: Placed) {
  const def = PROPS[it.prop] as PropDef;
  if (!def.still) return;
  c.save();
  c.translate(it.x, it.y);
  c.scale(it.s, it.s);
  def.still(c, it.variant);
  c.restore();
}

/**
 * The room's art with `season`'s still decor painted on, as a new canvas the size of `base`
 * (`paintRoom(room)` at any scale), or `base` itself where the season leaves the room bare. The room
 * layer caches the result. With `part` (its corner in device pixels, and the scale) `base` is that
 * part of the room and is painted on in place.
 */
export function paintSeasonDecor(
  room: LobbyRoomDef,
  season: SeasonId,
  base: HTMLCanvasElement,
  part?: { x: number; y: number; scale: number },
): HTMLCanvasElement {
  if (!seasonIn(room, season)) return base;
  if (part) {
    const g = base.getContext("2d");
    if (g) {
      g.setTransform(part.scale, 0, 0, part.scale, -part.x, -part.y);
      g.globalAlpha = 1;
      stillDecor(g, room, season);
    }
    return base;
  }
  const canvas = document.createElement("canvas");
  canvas.width = base.width;
  canvas.height = base.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return base;
  ctx.drawImage(base, 0, 0);
  const k = base.width / room.size.width;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  stillDecor(ctx, room, season);
  return canvas;
}

function stillDecor(ctx: CanvasRenderingContext2D, room: LobbyRoomDef, season: SeasonId) {
  const plan = seasonPlan(room, season);
  const decor = decorIn(room, season);
  for (const web of plan.webs) cobweb(ctx, web.x, web.flip);
  if (decor.line) lineStill(ctx, decor.line, plan.swags);
  const byDepth = [...plan.items].sort((a, b) => a.y - b.y);
  for (const it of byDepth) drawStill(ctx, it);
}

const cache = new Map<string, HTMLCanvasElement>();

/** `paintSeasonDecor`, cached per room, season and canvas size. */
export function seasonArt(room: LobbyRoomDef, season: SeasonId, base: HTMLCanvasElement): HTMLCanvasElement {
  const key = `${room.id}:${room.layout}:${room.size.width}x${room.size.height}:${season}:${base.width}x${base.height}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = paintSeasonDecor(room, season, base);
  if (cache.size > 24) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

// ---------------------------------------------------------------------------------------------
// Sprites: moving bodies painted once per scale
// ---------------------------------------------------------------------------------------------

const sprites = new Map<string, HTMLCanvasElement | null>();
let spritePixels = 0;

function spriteOf(key: string, scale: number, b: Box, draw: (c: C) => void): HTMLCanvasElement | null {
  const q = sharpScale(scale, b.w, b.h, 4_000_000);
  const id = `${key}@${q}`;
  const hit = sprites.get(id);
  if (hit !== undefined) return hit;
  if (sprites.size > 240 || spritePixels > 16_000_000) {
    sprites.clear();
    spritePixels = 0;
  }
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined") {
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(b.w * q));
    canvas.height = Math.max(1, Math.ceil(b.h * q));
    const g = canvas.getContext?.("2d") ?? null;
    if (g && typeof g.setTransform === "function") {
      g.setTransform(q, 0, 0, q, -b.x * q, -b.y * q);
      draw(g);
      spritePixels += canvas.width * canvas.height;
    } else canvas = null;
  }
  sprites.set(id, canvas);
  return canvas;
}

/** Device pixels per unit of the current transform. */
function deviceScale(ctx: C): number {
  const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  return m ? Math.hypot(m.a, m.b) || 1 : 1;
}

function blit(ctx: C, key: string, scale: number, b: Box, draw: (c: C) => void) {
  const pad = { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 };
  const s = spriteOf(key, scale, pad, draw);
  if (s) ctx.drawImage(s, pad.x, pad.y, pad.w, pad.h);
  else draw(ctx);
}

const glows = new Map<string, HTMLCanvasElement | null>();
// A GPU reset wipes these blank (canvas-reset.ts); failed (null) sprites get another try too.
onCanvasReset(() => {
  cache.clear();
  sprites.clear();
  glows.clear();
});
function glowSprite(colour: string): HTMLCanvasElement | null {
  const hit = glows.get(colour);
  if (hit !== undefined) return hit;
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined") {
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const g = canvas.getContext?.("2d") ?? null;
    if (g && typeof g.createRadialGradient === "function") {
      // Hard rings (the cel look): a faint halo, the coloured bulb, a pale core.
      const ring = (radius: number, fill: string) => {
        g.fillStyle = fill;
        g.beginPath();
        g.arc(32, 32, radius, 0, Math.PI * 2);
        g.fill();
      };
      ring(24, colour.startsWith("#") ? `${colour}40` : colour);
      ring(11, colour);
      ring(4, "rgba(255,255,255,0.85)");
    } else canvas = null;
  }
  glows.set(colour, canvas);
  return canvas;
}

// ---------------------------------------------------------------------------------------------
// The live layer
// ---------------------------------------------------------------------------------------------

export type SeasonFrame = {
  room: LobbyRoomDef;
  season: SeasonId;
  now: number;
  reducedMotion: boolean;
  /** CSS pixels per unit and the top-left corner, as the scene's camera. */
  camera: { x: number; y: number; scale: number };
  view: { width: number; height: number };
};

type Rect = { x0: number; y0: number; x1: number; y1: number };
const viewOf = (f: SeasonFrame): Rect => ({
  x0: f.camera.x,
  y0: f.camera.y,
  x1: f.camera.x + f.view.width / f.camera.scale,
  y1: f.camera.y + f.view.height / f.camera.scale,
});
const inView = (v: Rect, b: Box) => b.x < v.x1 && b.x + b.w > v.x0 && b.y < v.y1 && b.y + b.h > v.y0;

const STILL_MOTION: Motion = { dx: 0, dy: 0, rot: 0 };

function motionOf(def: PropDef, t: number, it: Placed, still: boolean): Motion {
  return def.motion && !still ? def.motion(t, it.seed) : STILL_MOTION;
}

function bunting(
  ctx: C,
  line: Extract<LineKind, { kind: "bunting" }>,
  plan: SeasonPlan,
  t: number,
  still: boolean,
  v: Rect,
) {
  const k = deviceScale(ctx);
  const shape = line.shape ?? "flag";
  let i = 0;
  for (const swag of plan.swags) {
    const pts = swagPoints(swag, 16);
    if (swag.x1 < v.x0 || swag.x0 > v.x1) {
      i += pts.length;
      continue;
    }
    for (const pt of pts) {
      const colour = line.colors[i % line.colors.length]!;
      if (!hangsFree(plan, pt.x, pt.y)) {
        i += 1;
        continue;
      }
      const rot = still ? 0 : Math.sin(t * 1.4 + i * 0.7) * 0.09 + Math.sin(t * 0.6 + swag.x0) * 0.04;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(rot + (pt.u - 0.5) * 0.25 * (swag.sag / 9));
      blit(ctx, `pennant:${shape}:${colour}`, k, { x: -7, y: -1, w: 14, h: 16 }, (c) => pennant(c, colour, shape));
      ctx.restore();
      i += 1;
    }
  }
}

/** Whether a pennant or bulb hanging at `x`, `y` stays clear of the wall's things. */
const hangsFree = (plan: SeasonPlan, x: number, y: number) => {
  const box = { x: x - 7, y, w: 14, h: 15 };
  return !plan.high.some((b) => overlaps(b, box));
};

/** A plan never changes, so where its bulbs hang is worked out once per spacing. */
const bulbSpots = new WeakMap<SeasonPlan, Map<number, { x: number; y: number }[]>>();

function bulbsOf(plan: SeasonPlan, step: number): readonly { x: number; y: number }[] {
  let bySpacing = bulbSpots.get(plan);
  if (!bySpacing) bulbSpots.set(plan, (bySpacing = new Map()));
  const known = bySpacing.get(step);
  if (known) return known;
  const out: { x: number; y: number }[] = [];
  bySpacing.set(step, out);
  for (const swag of plan.swags)
    for (const pt of swagPoints(swag, step)) if (hangsFree(plan, pt.x, pt.y + 1)) out.push({ x: pt.x, y: pt.y + 1 });
  return out;
}

function lineBulbs(ctx: C, line: LineKind, plan: SeasonPlan, t: number, still: boolean, v: Rect) {
  const colours = line.kind === "lights" ? line.colors : ["#ffd66b", "#ff6b6b", "#7fd0ff", "#fff3c4", "#ffb0e0"];
  const pts = bulbsOf(plan, line.kind === "garland" ? 20 : 15);
  pts.forEach((pt, i) => {
    if (pt.x < v.x0 - 6 || pt.x > v.x1 + 6) return;
    bulb(ctx, pt.x, pt.y, colours[i % colours.length]!, still ? 0.8 : twinkle(t, spread(i, 7), 0.2));
  });
}

const FIREWORK = ["#ffd66b", "#ff6b9a", "#7fd0ff", "#9dff8a", "#ffffff"];

/** Fireworks over the skyline in a window: two bursts on a loop, brighter after dark. */
function fireworks(ctx: C, win: Box, t: number, night: number, seed: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(win.x, win.y, win.w, win.h);
  ctx.clip();
  for (let b = 0; b < 2; b++) {
    const period = 2.8 + b * 0.7;
    const phase = (t / period + seed + b * 0.5) % 1;
    const cycle = Math.floor(t / period + seed + b * 0.5);
    const cx = win.x + win.w * (0.25 + spread(cycle, b + seed * 10) * 0.5);
    const cy = win.y + win.h * (0.3 + spread(cycle, b + 3) * 0.2);
    const colour = FIREWORK[(cycle + b) % FIREWORK.length]!;
    ctx.fillStyle = colour;
    if (phase < 0.25) {
      const u = phase / 0.25;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(cx - 0.4, win.y + win.h - (win.y + win.h - cy) * u, 0.8, 2.4);
    } else {
      const u = (phase - 0.25) / 0.75;
      const r = Math.sqrt(u) * win.h * 0.42;
      ctx.globalAlpha = (1 - u) * (0.45 + 0.55 * night);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r + u * u * 3;
        ctx.beginPath();
        ctx.arc(x, y, 0.7 + (1 - u) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Night level from the office sky, recomputed once a minute. */
const nightCache = { minute: -1, night: 0 };
function nightAt(now: number): number {
  const minute = Math.floor(now / 60_000);
  if (minute !== nightCache.minute) {
    nightCache.minute = minute;
    nightCache.night = skyAt(now).night;
  }
  return nightCache.night;
}

/** Under the people: everything that moves. Call in room units (the scene's camera transform). */
export function drawSeasonLive(ctx: CanvasRenderingContext2D, f: SeasonFrame): void {
  const plan = seasonPlan(f.room, f.season);
  const decor = decorIn(f.room, f.season);
  const still = f.reducedMotion;
  const t = still ? 0 : f.now / 1000;
  const v = viewOf(f);
  const k = deviceScale(ctx);

  if (decor.windows === "fireworks" && !still) {
    const night = nightAt(f.now);
    plan.windows.forEach((win, i) => {
      if (!inView(v, win) || (win.blinds && switched(win.blinds, f.now))) return;
      fireworks(ctx, win, t, night, spread(i, 11));
    });
  }
  if (decor.line?.kind === "bunting") bunting(ctx, decor.line, plan, t, still, v);
  if (decor.line?.kind === "garland" || decor.line?.kind === "lights")
    lineBulbs(ctx, decor.line, plan, f.now / 1000, still, v);

  for (const it of plan.items) {
    const def = PROPS[it.prop] as PropDef;
    if (!def.body && !def.live) continue;
    if (!inView(v, grow(boundsAt(def, it.x, it.y, it.s), 12))) continue;
    const m = motionOf(def, t, it, still);
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.scale(it.s, it.s);
    ctx.rotate(m.rot);
    ctx.translate(m.dx, m.dy);
    if (def.body) {
      const body = def.body;
      blit(ctx, `${it.prop}:${it.variant}`, k * it.s, def.bounds, (c) => body(c, it.variant));
    }
    if (def.live) def.live(ctx, still ? 0 : t, it.seed, it.variant);
    ctx.restore();
  }
}

export type LightFrame = SeasonFrame & {
  /** The lights-off level, 0 to 1 (world-fx.ts `darkness`). */
  dark: number;
};

/** How bright a light is at `t`. */
export function lightLevel(l: Light, t: number, seed: number, still: boolean): number {
  if (still || l.mode === "steady") return l.a;
  return l.a * (l.mode === "flicker" ? flicker(t, seed) : twinkle(t, seed, 0.25));
}

/**
 * After the lights-off tint: the season's colour over the room (stronger at night) and the glow of
 * every flame, lantern and bulb, which brightens as the room darkens.
 */
export function drawSeasonLight(ctx: CanvasRenderingContext2D, f: LightFrame): void {
  const plan = seasonPlan(f.room, f.season);
  const decor = decorIn(f.room, f.season);
  const v = viewOf(f);
  const night = nightAt(f.now);
  const still = f.reducedMotion;
  const t = f.now / 1000;
  if (decor.tint) {
    const alpha = Math.min(0.3, decor.tint.alpha + decor.tint.night * Math.max(night, f.dark));
    if (alpha > 0.002) {
      ctx.fillStyle = decor.tint.colour;
      ctx.globalAlpha = alpha;
      ctx.fillRect(
        Math.max(0, v.x0),
        Math.max(0, v.y0),
        Math.min(f.room.size.width, v.x1) - Math.max(0, v.x0),
        Math.min(f.room.size.height, v.y1) - Math.max(0, v.y0),
      );
      ctx.globalAlpha = 1;
    }
  }
  const boost = 0.55 + 0.45 * Math.max(night, f.dark);
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  const glowAt = (x: number, y: number, r: number, colour: string, a: number) => {
    if (a <= 0.01 || x + r < v.x0 || x - r > v.x1 || y + r < v.y0 || y - r > v.y1) return;
    const s = glowSprite(colour);
    ctx.globalAlpha = Math.min(1, a * boost);
    if (s) ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
    else {
      ctx.fillStyle = colour;
      ctx.fillRect(x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.6);
    }
  };
  if (decor.line && (decor.line.kind === "lights" || decor.line.kind === "garland")) {
    const colours =
      decor.line.kind === "lights" ? decor.line.colors : ["#ffd66b", "#ff6b6b", "#7fd0ff", "#fff3c4", "#ffb0e0"];
    bulbsOf(plan, decor.line.kind === "garland" ? 20 : 15).forEach((pt, i) =>
      glowAt(pt.x, pt.y + 2, 9, colours[i % colours.length]!, 0.32 * (still ? 0.8 : twinkle(t, spread(i, 7), 0.2))),
    );
  }
  for (const it of plan.items) {
    const def = PROPS[it.prop] as PropDef;
    if (!def.lights) continue;
    const m = motionOf(def, still ? 0 : t, it, still);
    const cos = Math.cos(m.rot);
    const sin = Math.sin(m.rot);
    def.lights(it.variant).forEach((l, i) => {
      const lx = l.x + m.dx;
      const ly = l.y + m.dy;
      const x = it.x + (lx * cos - ly * sin) * it.s;
      const y = it.y + (lx * sin + ly * cos) * it.s;
      glowAt(x, y, l.r * it.s, l.colour, lightLevel(l, t, (it.seed + i * 0.137) % 1, still));
    });
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prev;
}

// ---------------------------------------------------------------------------------------------
// Particles, in screen space
// ---------------------------------------------------------------------------------------------

export type OverlayFrame = {
  room: Pick<LobbyRoomDef, "id">;
  season: SeasonId;
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  now: number;
  reducedMotion: boolean;
  /** Device pixels per CSS pixel; particles keep their CSS size. */
  dpr?: number;
};

/** At most this many particles on screen. */
export const MAX_PARTICLES = 70;

/**
 * The drifting particles (confetti, petals, hearts, leaves, warm sparkles) in screen space, after
 * the scene with the transform reset. Nothing with reduced motion.
 */
export function drawSeasonOverlay(ctx: CanvasRenderingContext2D, frame: OverlayFrame): void {
  const particles = decorIn(frame.room, frame.season).particles;
  if (!particles || frame.reducedMotion) return;
  const { width, height, now } = frame;
  const dpr = frame.dpr ?? 1;
  const area = (width / dpr) * (height / dpr);
  const count = Math.min(MAX_PARTICLES, Math.round((area / 16_000) * particles.density));
  const t = now / 1000;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < count; i++) {
    const seedX = spread(i, 1);
    const seedY = spread(i, 2);
    const speed = 0.5 + spread(i, 3);
    const colour = particles.colors[i % particles.colors.length]!;
    const size = (2.2 + spread(i, 4) * 2.4) * dpr;
    ctx.fillStyle = colour;
    if (particles.kind === "sparkle") {
      // Motes drifting slowly up, swelling and fading on a smooth curve.
      const life = (t * 0.12 * speed + seedY) % 1;
      const y = height * (1.05 - life * 1.1);
      const x = seedX * width + Math.sin(t * 0.5 + i) * 14 * dpr;
      const a = Math.sin(life * Math.PI);
      ctx.globalAlpha = a * a * 0.8;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a * a * 0.22;
      ctx.beginPath();
      ctx.arc(x, y, size * 1.6, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const rising = particles.kind === "hearts";
    const fall = particles.kind === "confetti" ? 42 : rising ? 16 : 20;
    const travel = (seedY * (height + 40) + t * fall * speed * dpr) % (height + 40);
    const y = rising ? height + 20 - travel : travel - 20;
    const x = (((seedX * width + Math.sin(t * (0.5 + speed * 0.4) + i) * 14 * dpr) % width) + width) % width;
    const rot = t * (0.8 + speed) + i;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rising ? Math.sin(t + i) * 0.3 : rot);
    ctx.globalAlpha = particles.kind === "confetti" ? 0.95 : 0.8;
    ctx.beginPath();
    if (particles.kind === "confetti") {
      const flip = Math.abs(Math.sin(t * 3 * speed + i));
      ctx.roundRect(-size * 0.8, -size * 0.4 * flip, size * 1.6, Math.max(dpr * 0.6, size * 0.8 * flip), dpr * 0.6);
    } else if (particles.kind === "hearts") {
      const s = size * 0.75;
      ctx.moveTo(0, s * 0.95);
      ctx.bezierCurveTo(-s * 1.25, s * 0.1, -s * 0.95, -s * 0.95, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.95, -s * 0.95, s * 1.25, s * 0.1, 0, s * 0.95);
    } else if (particles.kind === "petals") {
      ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
    } else {
      // A leaf: pointed both ends, with a vein.
      ctx.moveTo(-size * 1.2, 0);
      ctx.quadraticCurveTo(0, -size * 0.8, size * 1.2, 0);
      ctx.quadraticCurveTo(0, size * 0.8, -size * 1.2, 0);
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
