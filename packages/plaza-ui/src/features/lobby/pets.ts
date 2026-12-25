import {
  blocksUnderfoot,
  clampToWalk,
  facingOfStep,
  forFeet,
  isBlocked,
  roomById,
  type LobbyFacing,
  type LobbyRoomDef,
  type LobbyRoomId,
  type Point,
  type SeasonId,
  type WalkBlock,
} from "@plaza/contracts";
import { angleDiff } from "./ease";
import { smoothstep } from "./procedural";

/**
 * The lobby's resident cats and dogs: NPCs that wander, sit, groom, nap and chase a ball on
 * their own.
 *
 * Every browser computes the same pets from the same inputs, with no network traffic: a pet's
 * place at time `t` is a pure function of the pet's id, its room and `t` on the server's clock
 * (`petStateAt`). Time is cut into segments of `SEGMENT_MS`. Segment `k` walks the pet from
 * waypoint `k - 1` to waypoint `k`, then fills the rest of the segment with an activity. Each
 * waypoint, wait and activity is drawn from a PRNG seeded with (pet id, k), so any browser can
 * jump straight to any moment without replaying the past, and a segment always starts exactly
 * where the previous one ended. Waypoints come from the room's roam zones and nap spots, never
 * inside a block, a door or a seat; the walk between two waypoints goes straight when that line
 * is clear of blocks, else the shortest way by the corners of the blocks in between.
 *
 * pets-motion.ts turns the plan into a moving body (which way it points, where its feet are). What a
 * pet does with people (turning to someone, following a dog lover, a heart when patted)
 * is layered on top in the browser by pets-layer.ts.
 */

export type PetSpecies = "cat" | "dog";
export type PetPattern = "solid" | "tabby" | "tuxedo" | "calico" | "points" | "patch" | "socks";
export type PetCoat = {
  base: string;
  /** Stripes, patches, points or socks, per `pattern`. */
  accent: string;
  pattern: PetPattern;
  /** Chest, muzzle and paws where the pattern has them. */
  belly: string;
  eyes: string;
};

/**
 * What a pet is doing. `run` is a fast walk; `play` bats a yarn ball (cats) or pounces (dogs);
 * `chase` is after its own tail. pets-rig.ts has how each one looks.
 */
export type PetPose =
  | "stand"
  | "walk"
  | "run"
  | "sit"
  | "groom"
  | "sleep"
  | "play"
  | "sniff"
  | "stretch"
  | "scratch"
  | "chase";

export type RoomPet = {
  id: string;
  room: LobbyRoomId;
  species: PetSpecies;
  name: string;
  coat: PetCoat;
  /** 0 to 1: how much of the time it naps. */
  lazy: number;
  /** 0 to 1: how often it plays and follows people. */
  playful: number;
  /** A dog's build: short legs, long ears. Cats ignore it. */
  build?: "corgi" | "retriever" | "terrier";
};

type Rect = { x: number; y: number; w: number; h: number };

/** A place to nap: a pet cushion drawn on the floor, a rug, a patch of grass, or a seat. */
export type PetSpot =
  | { x: number; y: number; kind: "cushion" | "rug" | "grass" }
  | {
      x: number;
      y: number;
      kind: "seat";
      /** The seat the pet curls up on; when someone sits there the pet lies beside them. */
      seat: string;
    };

/** Where pets go in a room: open floor to wander (`roam`) and spots to nap on. */
export type RoomPetArea = { roam: readonly Rect[]; naps: readonly PetSpot[] };

export const SEGMENT_MS = 16_000;
/** Naps come in blocks of this many segments: about two minutes asleep. */
export const NAP_SEGMENTS = 8;
/** How far a pet's centre keeps from a block's edge. */
export const PET_CLEARANCE = 10;
/** Waypoints keep this far inside the walkable area, off the walls. */
const WALL_MARGIN = 30;
/** Waypoints keep this far from a door's floor strip and from a seat. */
const DOOR_MARGIN = 70;
const SEAT_MARGIN = 28;
/** Walking speed in lobby units per second. A walk too long for its segment becomes a run. */
export const PET_SPEED: Record<PetSpecies, number> = { cat: 58, dog: 80 };
const RUN_SPEED: Record<PetSpecies, number> = { cat: 150, dog: 190 };
/** Share of a segment a walk may take at most; past it the pet runs. */
const MAX_WALK_SHARE = 0.7;

const cushion = (x: number, y: number): PetSpot => ({ x, y, kind: "cushion" });

/** Rooms with pets. A room missing here has none. Coordinates are lobby units (see lobby-rooms.ts). */
export const PET_AREAS: Partial<Record<LobbyRoomId, RoomPetArea>> = {
  // The reception lobby (v2.35): between the shop and the front of the desk, the open floor and the waiting rug.
  hallway: {
    roam: [
      { x: 460, y: 330, w: 360, h: 200 },
      { x: 1120, y: 190, w: 280, h: 110 },
      { x: 1556, y: 330, w: 90, h: 300 },
    ],
    naps: [cushion(490, 506), { x: 1356, y: 532, kind: "rug" }],
  },
  lounge: {
    roam: [
      { x: 460, y: 380, w: 420, h: 330 },
      { x: 880, y: 540, w: 300, h: 110 },
      { x: 130, y: 500, w: 300, h: 60 },
    ],
    naps: [
      { x: 300, y: 340, kind: "rug" },
      { x: 680, y: 345, kind: "rug" },
      { x: 770, y: 276, kind: "seat", seat: "armchair" },
    ],
  },
  library: {
    roam: [
      { x: 556, y: 430, w: 110, h: 250 },
      { x: 90, y: 530, w: 430, h: 150 },
      { x: 930, y: 510, w: 110, h: 170 },
    ],
    naps: [cushion(976, 610), { x: 1000, y: 430, kind: "seat", seat: "nook-3" }],
  },
  cafe: {
    roam: [
      { x: 460, y: 470, w: 470, h: 180 },
      { x: 90, y: 230, w: 220, h: 200 },
      { x: 330, y: 560, w: 110, h: 100 },
    ],
    naps: [cushion(360, 610), cushion(900, 630)],
  },
  rest: {
    roam: [
      { x: 360, y: 325, w: 420, h: 50 },
      { x: 400, y: 540, w: 300, h: 140 },
    ],
    naps: [{ x: 252, y: 560, kind: "seat", seat: "sofa-3" }, cushion(370, 600), cushion(780, 570)],
  },
  garden: {
    roam: [
      { x: 600, y: 120, w: 340, h: 190 },
      { x: 100, y: 300, w: 440, h: 130 },
      { x: 100, y: 570, w: 440, h: 170 },
      { x: 960, y: 570, w: 290, h: 170 },
      { x: 960, y: 380, w: 260, h: 150 },
      { x: 500, y: 670, w: 500, h: 90 },
    ],
    naps: [
      { x: 280, y: 292, kind: "grass" },
      { x: 1064, y: 178, kind: "grass" },
      { x: 1290, y: 540, kind: "grass" },
    ],
  },
  office: {
    roam: [
      { x: 80, y: 660, w: 900, h: 180 },
      { x: 700, y: 180, w: 370, h: 180 },
      { x: 604, y: 230, w: 32, h: 560 },
      { x: 70, y: 260, w: 150, h: 260 },
    ],
    naps: [cushion(1330, 760)],
  },
  warehouse: {
    roam: [
      { x: 80, y: 160, w: 1200, h: 60 },
      { x: 380, y: 370, w: 860, h: 50 },
      { x: 380, y: 570, w: 860, h: 50 },
      { x: 100, y: 810, w: 1150, h: 140 },
      { x: 60, y: 250, w: 220, h: 500 },
      { x: 1320, y: 290, w: 200, h: 370 },
    ],
    // The second beside the pallets, out of the forklift's lane.
    naps: [cushion(340, 920), cushion(1470, 574)],
  },
};

/** The residents, two to three per busy room. */
export const ROOM_PETS: readonly RoomPet[] = [
  {
    id: "kopral",
    room: "hallway",
    species: "dog",
    name: "Kopral",
    build: "corgi",
    coat: { base: "#d9893b", accent: "#d9893b", pattern: "patch", belly: "#fbf3e4", eyes: "#2b1d12" },
    lazy: 0.25,
    playful: 0.8,
  },
  {
    id: "mochi",
    room: "lounge",
    species: "cat",
    name: "Mochi",
    coat: { base: "#e59a4c", accent: "#b8652a", pattern: "tabby", belly: "#f6dcb8", eyes: "#5a8f2e" },
    lazy: 0.55,
    playful: 0.5,
  },
  {
    id: "tinta",
    room: "library",
    species: "cat",
    name: "Tinta",
    coat: { base: "#2a2a33", accent: "#f2f2f2", pattern: "socks", belly: "#f2f2f2", eyes: "#e8c83a" },
    lazy: 0.6,
    playful: 0.3,
  },
  {
    id: "kopi",
    room: "cafe",
    species: "cat",
    name: "Kopi",
    coat: { base: "#efe2c8", accent: "#5b3f2e", pattern: "points", belly: "#f7efe0", eyes: "#4a90d9" },
    lazy: 0.45,
    playful: 0.55,
  },
  {
    id: "bantal",
    room: "rest",
    species: "cat",
    name: "Bantal",
    coat: { base: "#9aa1ab", accent: "#7a818c", pattern: "solid", belly: "#d6dae0", eyes: "#d9a23a" },
    lazy: 0.85,
    playful: 0.2,
  },
  {
    id: "bolu",
    room: "garden",
    species: "dog",
    name: "Bolu",
    build: "retriever",
    coat: { base: "#e2b264", accent: "#c8913f", pattern: "solid", belly: "#f3d9a4", eyes: "#2b1d12" },
    lazy: 0.25,
    playful: 0.9,
  },
  {
    id: "kacang",
    room: "garden",
    species: "dog",
    name: "Kacang",
    build: "terrier",
    coat: { base: "#f4efe6", accent: "#6b4a2f", pattern: "patch", belly: "#f4efe6", eyes: "#2b1d12" },
    lazy: 0.3,
    playful: 0.75,
  },
  {
    id: "belang",
    room: "garden",
    species: "cat",
    name: "Belang",
    coat: { base: "#f5f0e6", accent: "#d9822b", pattern: "calico", belly: "#f5f0e6", eyes: "#5a8f2e" },
    lazy: 0.5,
    playful: 0.45,
  },
  {
    id: "bos",
    room: "office",
    species: "dog",
    name: "Rocky",
    build: "terrier",
    coat: { base: "#3a3a40", accent: "#c08a52", pattern: "points", belly: "#c08a52", eyes: "#2b1d12" },
    lazy: 0.45,
    playful: 0.5,
  },
  {
    id: "baut",
    room: "warehouse",
    species: "cat",
    name: "Baut",
    coat: { base: "#26262c", accent: "#f2f2f2", pattern: "tuxedo", belly: "#f2f2f2", eyes: "#8fcf4a" },
    lazy: 0.4,
    playful: 0.6,
  },
];

export const petsInRoom = (room: LobbyRoomId): RoomPet[] => ROOM_PETS.filter((pet) => pet.room === room);

/** A small accessory a pet wears while a season is on: one per season, drawn by pets-draw.ts. */
export type PetAccessory =
  | { kind: "santa-hat" }
  | { kind: "party-hat"; colour: string }
  | { kind: "witch-hat" }
  | { kind: "bow"; colour: string }
  | { kind: "bandana"; colour: string; stripe: string }
  | { kind: "bunny-ears" }
  | { kind: "peci" }
  | { kind: "flower"; colour: string };

export const PET_SEASON_ACCESSORY: Readonly<Record<SeasonId, PetAccessory>> = {
  lebaran: { kind: "peci" },
  iduladha: { kind: "peci" },
  ramadan: { kind: "bandana", colour: "#1f8a5b", stripe: "#f2c94c" },
  imlek: { kind: "bow", colour: "#c8102e" },
  christmas: { kind: "santa-hat" },
  "new-year": { kind: "party-hat", colour: "#7b5cd6" },
  merdeka: { kind: "bandana", colour: "#d7263d", stripe: "#ffffff" },
  easter: { kind: "bunny-ears" },
  waisak: { kind: "flower", colour: "#f4c430" },
  kartini: { kind: "flower", colour: "#e86aa6" },
  valentine: { kind: "bow", colour: "#e8457a" },
  halloween: { kind: "witch-hat" },
};

export const petAccessory = (season: SeasonId | null): PetAccessory | null =>
  season ? PET_SEASON_ACCESSORY[season] : null;

// ---------------------------------------------------------------------------------------------
// Seeded randomness

/** FNV-1a of a string, as an unsigned 32-bit seed. */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A number in [0, 1) from a seed, an integer index and a salt: the same inputs give the same number everywhere. */
export function rand(seed: number, k: number, salt: number): number {
  // k can pass 2^31 far in the future; fold the high part in so it never repeats.
  const lo = k | 0;
  const hi = Math.floor(k / 4294967296) | 0;
  let h = (seed ^ Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi + salt * 0x632be5ab, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------------------------
// Geometry

const grow = (b: WalkBlock, by: number): WalkBlock => ({ x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 });

/** The room's solids as they are under its paws, grown by the pet clearance: what a pet's place keeps out of. */
const grownBlocks = new WeakMap<LobbyRoomDef, WalkBlock[]>();
function petBlocks(room: LobbyRoomDef): WalkBlock[] {
  let blocks = grownBlocks.get(room);
  if (!blocks) {
    blocks = blocksUnderfoot(room).map((block) => grow(block, PET_CLEARANCE));
    grownBlocks.set(room, blocks);
  }
  return blocks;
}

const inRect = (r: Rect, p: Point) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;

/** Whether the segment a-b passes through the inside of `r` (touching an edge is fine). Liang-Barsky. */
function segmentHits(r: Rect, a: Point, b: Point): boolean {
  const x1 = r.x + r.w;
  const y1 = r.y + r.h;
  if ((a.x <= r.x && b.x <= r.x) || (a.x >= x1 && b.x >= x1)) return false;
  if ((a.y <= r.y && b.y <= r.y) || (a.y >= y1 && b.y >= y1)) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // When it is between the left and right edge, and between the top and bottom one.
  const [u, v] = [(r.x - a.x) / dx, (x1 - a.x) / dx];
  const [m, n] = [(r.y - a.y) / dy, (y1 - a.y) / dy];
  const t0 = Math.max(0, dx === 0 ? 0 : Math.min(u, v), dy === 0 ? 0 : Math.min(m, n));
  const t1 = Math.min(1, dx === 0 ? 1 : Math.max(u, v), dy === 0 ? 1 : Math.max(m, n));
  return t1 - t0 > 1e-6;
}

/** Whether a pet can walk straight from `a` to `b` without entering a (grown) block. */
export function clearLine(room: LobbyRoomDef, a: Point, b: Point): boolean {
  return !petBlocks(room).some((block) => segmentHits(block, a, b));
}

const distanceToRect = (r: Rect, p: Point) =>
  Math.hypot(Math.max(r.x - p.x, 0, p.x - (r.x + r.w)), Math.max(r.y - p.y, 0, p.y - (r.y + r.h)));

/** Whether a pet may stop at `p`: inside the walls, off blocks, doors and seats. */
export function petSpotOk(room: LobbyRoomDef, p: Point, { seats = true } = {}): boolean {
  const { walk } = room;
  if (p.x < walk.minX + WALL_MARGIN || p.x > walk.maxX - WALL_MARGIN) return false;
  if (p.y < walk.minY + WALL_MARGIN || p.y > walk.maxY - WALL_MARGIN) return false;
  if (petBlocks(room).some((block) => inRect(block, p))) return false;
  if (room.doors.some((door) => distanceToRect(door, p) < DOOR_MARGIN)) return false;
  if (seats && room.seats.some((seat) => Math.hypot(seat.x - p.x, seat.y - p.y) < SEAT_MARGIN)) return false;
  return true;
}

/** Points just outside each block's corners, usable as turning points round it. */
const cornerCache = new WeakMap<LobbyRoomDef, Point[]>();
function corners(room: LobbyRoomDef): Point[] {
  let points = cornerCache.get(room);
  if (!points) {
    const out = PET_CLEARANCE + 5;
    points = blocksUnderfoot(room)
      .flatMap((b) => [
        { x: b.x - out, y: b.y - out },
        { x: b.x + b.w + out, y: b.y - out },
        { x: b.x - out, y: b.y + b.h + out },
        { x: b.x + b.w + out, y: b.y + b.h + out },
      ])
      .filter((p) => {
        const c = clampToWalk(room, p);
        return c.x === p.x && c.y === p.y && !petBlocks(room).some((block) => inRect(block, p));
      });
    cornerCache.set(room, points);
  }
  return points;
}

const pathLength = (points: readonly Point[]) => {
  let sum = 0;
  for (let i = 1; i < points.length; i++)
    sum += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return sum;
};

/** Which of the corners see each other, worked out the first time a walk asks. */
const linkCache = new WeakMap<LobbyRoomDef, (readonly number[] | undefined)[]>();
function linksOf(room: LobbyRoomDef, i: number): readonly number[] {
  let links = linkCache.get(room);
  if (!links) linkCache.set(room, (links = []));
  return (links[i] ??= corners(room).flatMap((p, j) => (j !== i && clearLine(room, corners(room)[i]!, p) ? [j] : [])));
}

/**
 * The shortest walk from `a` to `b` round the room's blocks, by their corners. A nap on a sofa starts or
 * ends inside the sofa's own block, which then does not count. `routed` is false only when there is no way,
 * in which case the pet goes straight (the tests keep the rooms free of that case).
 */
export function routeBetween(room: LobbyRoomDef, a: Point, b: Point): { points: Point[]; routed: boolean } {
  const around = petBlocks(room);
  const inside = (p: Point) => around.some((block) => inRect(block, p));
  const hop = inside(a) || inside(b);
  const blocks = hop ? around.filter((block) => !inRect(block, a) && !inRect(block, b)) : around;
  const clear = (p: Point, q: Point) => !blocks.some((block) => segmentHits(block, p, q));
  if (clear(a, b)) return { points: [a, b], routed: true };
  const vias = corners(room);
  const cost = vias.map((v) => (clear(a, v) ? Math.hypot(v.x - a.x, v.y - a.y) : Infinity));
  const from = vias.map(() => -1);
  const done = vias.map(() => false);
  let last = -1;
  let best = Infinity;
  for (;;) {
    let i = -1;
    for (let j = 0; j < vias.length; j++) if (!done[j] && cost[j]! < (i < 0 ? best : cost[i]!)) i = j;
    if (i < 0) break;
    done[i] = true;
    const v = vias[i]!;
    const whole = cost[i]! + Math.hypot(b.x - v.x, b.y - v.y);
    if (whole < best && clear(v, b)) {
      best = whole;
      last = i;
    }
    for (const j of linksOf(room, i)) {
      const next = cost[i]! + Math.hypot(vias[j]!.x - v.x, vias[j]!.y - v.y);
      if (next < cost[j]!) {
        cost[j] = next;
        from[j] = i;
      }
    }
  }
  if (last < 0) return { points: [a, b], routed: false };
  const points = [b];
  for (let i = last; i >= 0; i = from[i]!) points.unshift(vias[i]!);
  return { points: [a, ...points], routed: true };
}

// ---------------------------------------------------------------------------------------------
// The schedule

type Seeded = { pet: RoomPet; seed: number; room: LobbyRoomDef; area: RoomPetArea };
const seeds = new Map<string, Seeded>();
function seeded(pet: RoomPet): Seeded {
  let entry = seeds.get(pet.id);
  if (!entry || entry.pet !== pet) {
    const area = PET_AREAS[pet.room];
    if (!area) throw new Error(`No pet area for room ${pet.room}`);
    entry = { pet, seed: hashSeed(`plaza-pet:${pet.id}`), room: roomById(pet.room), area };
    seeds.set(pet.id, entry);
  }
  return entry;
}

export const segmentOf = (t: number) => Math.floor(t / SEGMENT_MS);

/** Whether nap block `b` (segments `b * NAP_SEGMENTS` onward) is spent asleep, and on which spot. */
function napOf({ pet, seed, area }: Seeded, block: number): PetSpot | null {
  if (area.naps.length === 0 || rand(seed, block, 1) >= pet.lazy * 0.55) return null;
  return area.naps[Math.floor(rand(seed, block, 2) * area.naps.length)]!;
}

/** Where segment `k` ends (and `k + 1` starts). A function of `k` alone, so any moment is one lookup away. */
export function waypointOf(pet: RoomPet, k: number): Point {
  const entry = seeded(pet);
  const nap = napOf(entry, Math.floor(k / NAP_SEGMENTS));
  if (nap) return { x: nap.x, y: nap.y };
  const { seed, room, area } = entry;
  const total = area.roam.reduce((sum, zone) => sum + zone.w * zone.h, 0);
  for (let j = 0; j < 24; j++) {
    let pick = rand(seed, k, 100 + j) * total;
    const zone = area.roam.find((candidate) => (pick -= candidate.w * candidate.h) < 0) ?? area.roam[0]!;
    const p = {
      x: Math.round(zone.x + rand(seed, k, 200 + j) * zone.w),
      y: Math.round(zone.y + rand(seed, k, 300 + j) * zone.h),
    };
    if (petSpotOk(room, p)) return p;
  }
  const zone = area.roam[0]!;
  return { x: Math.round(zone.x + zone.w / 2), y: Math.round(zone.y + zone.h / 2) };
}

/** Whether `k` is in a nap block (the pet sleeps on its spot once there). */
export const isNapSegment = (pet: RoomPet, k: number) => napOf(seeded(pet), Math.floor(k / NAP_SEGMENTS)) !== null;

/** The nap spot of segment `k`'s block, or null when it is awake time. */
export const napSpotOf = (pet: RoomPet, k: number): PetSpot | null => napOf(seeded(pet), Math.floor(k / NAP_SEGMENTS));

/** One piece of a segment: holding a pose on a spot, or moving along a path. Times are ms into the segment. */
export type PetLeg = {
  from: number;
  to: number;
  pose: PetPose;
  /** Path of a move (two or more points); a hold stands on `points[0]`. */
  points: readonly Point[];
  length: number;
  facing: LobbyFacing;
  /** The ball for this leg: rolling from `ball[0]` to `ball[1]`, or carried in the mouth. */
  ball: "none" | "rolling" | "lying" | "carried";
  ballPath: readonly [Point, Point] | null;
};

export type SegmentPlan = { k: number; start: Point; end: Point; legs: PetLeg[]; routed: boolean };

const AWAKE_POSES: Record<PetSpecies, readonly [PetPose, number][]> = {
  cat: [
    ["sit", 3],
    ["groom", 2.5],
    ["stand", 1.5],
    ["sleep", 1],
    ["play", 1.5],
    ["scratch", 0.8],
    ["chase", 0.35],
  ],
  dog: [
    ["sit", 3],
    ["stand", 2],
    ["sniff", 2],
    ["sleep", 1],
    ["play", 2.5],
    ["scratch", 0.9],
    ["chase", 0.7],
  ],
};

function pickPose(entry: Seeded, k: number, salt: number): PetPose {
  const table = AWAKE_POSES[entry.pet.species];
  const weight = (pose: PetPose, w: number) => (pose === "play" ? w * (0.4 + entry.pet.playful) : w);
  const total = table.reduce((sum, [pose, w]) => sum + weight(pose, w), 0);
  let pick = rand(entry.seed, k, salt) * total;
  for (const [pose, w] of table) if ((pick -= weight(pose, w)) < 0) return pose;
  return "sit";
}

/** Ways a pet settles, mostly turned three quarters to the viewer (radians, 0 right, a quarter turn down). */
const REST_HEADINGS = [0.35, 2.8, 1.1, 2.05, -0.35, 3.45, 0.7, 2.45] as const;

/** Which way `pet` points at the end of segment `k` (and at the start of `k + 1`), in radians. */
export function restHeading(pet: RoomPet, k: number): number {
  const entry = seeded(pet);
  const nap = napOf(entry, Math.floor(k / NAP_SEGMENTS));
  // Asleep, the spot decides: a nap that runs on into the next block never turns over in its sleep.
  if (nap) return (Math.round(nap.x + nap.y) & 1) === 0 ? 0.3 : 2.84;
  // Curled up is a side view too.
  if (pickPose(entry, k, 5) === "sleep" || pickPose(entry, k, 7) === "sleep")
    return rand(entry.seed, k, 3) < 0.5 ? 0.3 : 2.84;
  return REST_HEADINGS[Math.floor(rand(entry.seed, k, 3) * REST_HEADINGS.length)]!;
}

/** How long turning on the spot by `angle` radians takes, ms: half a turn is about a second. */
export const turnMs = (angle: number): number => (Math.abs(angle) < 0.02 ? 0 : 220 + Math.abs(angle) * 260);

/** The facing closest to a heading. */
export const facingOfHeading = (heading: number): LobbyFacing => {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return Math.abs(c) >= Math.abs(s) ? (c >= 0 ? "right" : "left") : s >= 0 ? "down" : "up";
};

/** The heading of the piece from `a` to `b`. */
export const headingOf = (a: Point, b: Point): number => Math.atan2(b.y - a.y, b.x - a.x);

const hold = (from: number, to: number, at: Point, pose: PetPose, facing: LobbyFacing): PetLeg => ({
  from,
  to,
  pose,
  points: [at],
  length: 0,
  facing,
  ball: "none",
  ballPath: null,
});

function moveLeg(from: number, to: number, points: readonly Point[], pose: PetPose): PetLeg {
  return {
    from,
    to,
    pose,
    points,
    length: pathLength(points),
    facing: facingOfStep(points[0]!, points[1]!) ?? "down",
    ball: "none",
    ballPath: null,
  };
}

/**
 * A dog's game of fetch at `at`, starting `t` ms into the segment with `left` ms to spare: drops
 * the ball, it rolls off, the dog runs after it, pounces and trots back with it. Null when there
 * is no clear stretch of floor to throw along or no time.
 */
function fetchLegs(entry: Seeded, k: number, at: Point, t: number, left: number): PetLeg[] | null {
  const { room, seed, pet } = entry;
  if (left < 6_200) return null;
  for (let j = 0; j < 6; j++) {
    const angle = rand(seed, k, 400 + j) * Math.PI * 2;
    const reach = 90 + rand(seed, k, 410 + j) * 90;
    const ball = { x: Math.round(at.x + Math.cos(angle) * reach), y: Math.round(at.y + Math.sin(angle) * reach * 0.7) };
    if (!petSpotOk(room, ball, { seats: false }) || !clearLine(room, at, ball)) continue;
    const runMs = Math.ceil((Math.hypot(ball.x - at.x, ball.y - at.y) / RUN_SPEED[pet.species]) * 1000);
    const trotMs = Math.ceil(runMs * 1.6);
    const facing = facingOfStep(at, ball) ?? "right";
    const t1 = t + 1_250;
    const t2 = t1 + runMs;
    const t3 = t2 + 1_300;
    const t4 = t3 + trotMs;
    if (t4 > t + left - 400) continue;
    const drop = { ...hold(t, t1, at, "play", facing), ball: "lying" as const, ballPath: [at, at] as const };
    const chase = { ...moveLeg(t1, t2, [at, ball], "run"), ball: "rolling" as const, ballPath: [at, ball] as const };
    const pounce = { ...hold(t2, t3, ball, "play", facing), ball: "lying" as const, ballPath: [ball, ball] as const };
    const back = { ...moveLeg(t3, t4, [ball, at], "walk"), ball: "carried" as const };
    return [drop, chase, pounce, back];
  }
  return null;
}

/** Waking up: a good stretch before setting off (pets-rig.ts `STRETCH_MS`). */
const STRETCH_FOR_MS = 2_600;
/** A chase after its own tail needs this long, or it just stands there (pets-rig.ts `CHASE_MS`). */
const CHASE_FOR_MS = 3_600;

/** The pose segment `k` ends in, without planning it (a game of fetch ends sitting either way). */
function lastPoseOf(entry: Seeded, k: number): PetPose {
  if (napOf(entry, Math.floor(k / NAP_SEGMENTS))) return "sleep";
  const second = pickPose(entry, k, 7);
  const dog = entry.pet.species === "dog";
  return dog && second === "play" ? "sit" : second;
}

/** Everything segment `k` holds for `pet`: pure, so every browser builds the same plan. */
export function planSegment(pet: RoomPet, k: number): SegmentPlan {
  const entry = seeded(pet);
  const { seed, room } = entry;
  const start = waypointOf(pet, k - 1);
  const end = waypointOf(pet, k);
  const napping = isNapSegment(pet, k);
  const legs: PetLeg[] = [];
  let routed = true;
  let t = 0;
  const facing = facingOfHeading(restHeading(pet, k));
  const woke = lastPoseOf(entry, k - 1) === "sleep" && !(pet.species === "dog" && pickPose(entry, k - 1, 5) === "play");

  if (Math.hypot(end.x - start.x, end.y - start.y) >= 1) {
    const route = routeBetween(room, start, end);
    routed = route.routed;
    const length = pathLength(route.points);
    // Time to turn round to where it is going, and to stretch first when it has just woken up.
    const turn = turnMs(angleDiff(restHeading(pet, k - 1), headingOf(route.points[0]!, route.points[1]!)));
    const rise = woke ? STRETCH_FOR_MS : 0;
    const wait = Math.round(rise + Math.max(300 + rand(seed, k, 4) * 1500, turn + 260));
    const speed = PET_SPEED[pet.species];
    let walkMs = Math.ceil((length / speed) * 1000);
    let pose: PetPose = "walk";
    const most = SEGMENT_MS * MAX_WALK_SHARE - wait;
    if (walkMs > most) {
      walkMs = Math.ceil(most);
      pose = "run";
    }
    const first = facingOfStep(route.points[0]!, route.points[1]!) ?? facing;
    if (rise > 0) legs.push(hold(0, rise, start, "stretch", facingOfHeading(restHeading(pet, k - 1))));
    legs.push(hold(rise, wait, start, "stand", first));
    const move = moveLeg(wait, wait + walkMs, route.points, pose);
    legs.push(move);
    t = wait + walkMs;
  }

  const left = SEGMENT_MS - t;
  if (napping && napSpotOf(pet, k)) {
    legs.push(hold(t, SEGMENT_MS, end, "sleep", facing));
  } else {
    const first = pickPose(entry, k, 5);
    const fetch = first === "play" && pet.species === "dog" ? fetchLegs(entry, k, end, t, left) : null;
    if (fetch) {
      legs.push(...fetch);
      t = fetch[fetch.length - 1]!.to;
      legs.push(hold(t, SEGMENT_MS, end, "sit", facing));
    } else {
      const split = t + Math.round(left * (0.4 + rand(seed, k, 6) * 0.3));
      const fits = (pose: PetPose, ms: number): PetPose => (pose === "chase" && ms < CHASE_FOR_MS ? "stand" : pose);
      const one = fits(first, split - t);
      const two = fits(lastPoseOf(entry, k), SEGMENT_MS - split);
      if (one === two) legs.push(hold(t, SEGMENT_MS, end, one, facing));
      else legs.push(hold(t, split, end, one, facing), hold(split, SEGMENT_MS, end, two, facing));
    }
  }
  return { k, start, end, legs: legs.filter((leg) => leg.to > leg.from), routed };
}

/** Where a pet is and what it does at one moment. Reused between frames: see `petStateAt`'s `out`. */
export type PetState = {
  x: number;
  y: number;
  facing: LobbyFacing;
  pose: PetPose;
  /** Ms since this pose began, for the animation frame. */
  phase: number;
  ball: "none" | "rolling" | "lying" | "carried";
  ballX: number;
  ballY: number;
  /** A rolling ball's hop off the floor, and how far a lying one is up in the dog's mouth, 0 to 1. */
  ballZ: number;
  ballHeld: number;
};

export const createPetState = (): PetState => ({
  x: 0,
  y: 0,
  facing: "down",
  pose: "sit",
  phase: 0,
  ball: "none",
  ballX: 0,
  ballY: 0,
  ballZ: 0,
  ballHeld: 0,
});

/** How much of a move is spent getting up to speed (and, at the end, slowing to a stop). */
const RAMP = 0.1;
/** Corners on a route are cut with a curve this far (units) either side of the turn, at most. */
const CORNER = 9;

/**
 * How far along a move (0 to 1) a pet is `u` (0 to 1) of the way through its time: it speeds up
 * over the first tenth, holds its pace, and slows to a stop over the last tenth, so it neither
 * starts nor stops dead. The area under the speed curve is 1, so the move still takes the same time
 * (the middle is `1 / (1 - RAMP)` times the plain pace).
 */
export function easedShare(u: number): number {
  const k = Math.min(1, Math.max(0, u));
  const top = 1 / (1 - RAMP);
  if (k < RAMP) return (top * k * k) / (2 * RAMP);
  if (k > 1 - RAMP) return 1 - (top * (1 - k) * (1 - k)) / (2 * RAMP);
  return top * (RAMP / 2 + (k - RAMP));
}

/**
 * The curve through the corner `b` between `a` and `c`: a quadratic from `r` before `b` to `r` after
 * it (`r` is capped by both pieces). `dist` is how far the pet is from `b` along its piece, on the
 * `approach` to the corner or just after it; nothing changes beyond `r`.
 */
function round(a: Point, b: Point, c: Point, dist: number, approach: boolean, out: PetState): void {
  const first = Math.hypot(b.x - a.x, b.y - a.y);
  const second = Math.hypot(c.x - b.x, c.y - b.y);
  const r = Math.min(CORNER, first / 2, second / 2);
  if (r <= 0.5 || dist >= r) return;
  const t = approach ? 0.5 * (1 - dist / r) : 0.5 + 0.5 * (dist / r);
  const p0x = b.x + ((a.x - b.x) / first) * r;
  const p0y = b.y + ((a.y - b.y) / first) * r;
  const p2x = b.x + ((c.x - b.x) / second) * r;
  const p2y = b.y + ((c.y - b.y) / second) * r;
  const u = 1 - t;
  out.x = u * u * p0x + 2 * u * t * b.x + t * t * p2x;
  out.y = u * u * p0y + 2 * u * t * b.y + t * t * p2y;
}

/**
 * Writes the position `share` (0 to 1) of the way along `points` into `out`, and the piece's
 * facing. A corner is rounded off with a small curve (`CORNER`) so a pet turns through it instead
 * of pivoting on the spot; the facing stays that of the piece the pet is on.
 */
export function along(points: readonly Point[], length: number, share: number, out: PetState): void {
  let left = Math.min(1, Math.max(0, share)) * length;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const piece = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= piece || i === points.length - 1) {
      const s = piece === 0 ? 1 : Math.min(1, left / piece);
      out.x = a.x + (b.x - a.x) * s;
      out.y = a.y + (b.y - a.y) * s;
      const into = piece === 0 ? 0 : left;
      const next = points[i + 1];
      const before = points[i - 2];
      if (next && piece - into < CORNER) round(a, b, next, piece - into, true, out);
      else if (before && into < CORNER) round(before, a, b, into, false, out);
      out.facing = facingOfStep(a, b) ?? out.facing;
      return;
    }
    left -= piece;
  }
}

/** Reads one plan at `t` (ms on the server clock) into `out`. */
export function stateInPlan(plan: SegmentPlan, t: number, out: PetState = createPetState()): PetState {
  const into = t - plan.k * SEGMENT_MS;
  let i = 0;
  while (i < plan.legs.length - 1 && into >= plan.legs[i]!.to) i++;
  const leg = plan.legs[i]!;
  out.pose = leg.pose;
  out.phase = Math.max(0, into - leg.from);
  out.facing = leg.facing;
  out.ball = leg.ball;
  if (leg.points.length === 1) {
    out.x = leg.points[0]!.x;
    out.y = leg.points[0]!.y;
  } else {
    along(leg.points, leg.length, easedShare((into - leg.from) / (leg.to - leg.from)), out);
  }
  if (leg.ball === "rolling" && leg.ballPath) {
    // The ball rolls ahead of the dog, slowing, and comes to rest before the dog reaches it.
    const u = Math.min(1, ((into - leg.from) / (leg.to - leg.from)) * 1.45);
    const s = 1 - (1 - u) ** 2.2;
    // Three bounces, each lower than the last.
    out.ballZ = Math.abs(Math.sin(u * Math.PI * 3)) * 9 * (1 - u) ** 2;
    out.ballX = leg.ballPath[0].x + (leg.ballPath[1].x - leg.ballPath[0].x) * s;
    out.ballY = leg.ballPath[0].y + (leg.ballPath[1].y - leg.ballPath[0].y) * s;
  } else if (leg.ball === "lying" && leg.ballPath) {
    out.ballX = leg.ballPath[1].x;
    out.ballY = leg.ballPath[1].y;
    // Let go just before the chase; picked up again soon after the pounce.
    out.ballHeld =
      plan.legs[i + 1]?.ball === "rolling"
        ? 1 - smoothstep((into - leg.to + 300) / 260)
        : smoothstep((into - leg.from - 160) / 240);
  }
  return out;
}

/** The last plans built per pet: a plan lasts a whole segment, and a move blends from the ones around it. */
const plans = new Map<string, SegmentPlan[]>();
const KEPT_PLANS = 5;

/** The plan of segment `k`, built once and kept while the pet is in it or the next. */
export function planOf(pet: RoomPet, k: number): SegmentPlan {
  let kept = plans.get(pet.id);
  if (!kept) {
    kept = [];
    plans.set(pet.id, kept);
  }
  for (const plan of kept) if (plan.k === k) return plan;
  const plan = planSegment(pet, k);
  // The oldest goes.
  if (kept.length >= KEPT_PLANS) kept.shift();
  kept.push(plan);
  return plan;
}

/**
 * Where `pet` is at `t` (ms on the server's clock) and what it is doing. Pure in effect: every
 * call with the same pet and time gives the same answer, on any browser. Building a plan happens
 * once per segment per pet; frames in between only read it, writing into `out` without allocating.
 */
export function petStateAt(pet: RoomPet, t: number, out: PetState = createPetState()): PetState {
  return stateInPlan(planOf(pet, segmentOf(t)), t, out);
}

/** The spot a pet holds when the person asked for less motion: its first nap spot, or the middle of its first zone. */
export function restingSpot(pet: RoomPet): { at: Point; pose: PetPose } {
  const area = PET_AREAS[pet.room]!;
  const nap = area.naps[0];
  if (nap) return { at: { x: nap.x, y: nap.y }, pose: pet.species === "cat" ? "sleep" : "sit" };
  const zone = area.roam[0]!;
  return { at: { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 }, pose: "sit" };
}

/** Whether `p` is somewhere a pet may stand at all: on the floor and out of every block. For tests and the layer. */
export function petMayStand(room: LobbyRoomDef, p: Point): boolean {
  const c = clampToWalk(room, p);
  return Math.abs(c.x - p.x) < 1e-9 && Math.abs(c.y - p.y) < 1e-9 && !isBlocked(forFeet(room), p);
}

/** Whether `p` keeps the pet clearance from every block (stricter than `petMayStand`). */
export const petClearOfBlocks = (room: LobbyRoomDef, p: Point): boolean =>
  !petBlocks(room).some((block) => inRect(block, p));
