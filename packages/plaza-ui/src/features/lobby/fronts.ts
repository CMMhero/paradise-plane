import {
  CAFE_TABLES,
  groundOf,
  isBlocked,
  OBJECT_GROUND,
  SEAT_GROUND,
  SOLE,
  type LobbyRoomDef,
  type LobbyRoomId,
  type Point,
  type RoomObject,
  type Seat,
} from "@plaza/contracts";
import { onCanvasReset, releaseCanvas } from "./canvas-reset";
import { canvasOf } from "./interact-outline";
import { clamp01, lerp, smoothstep } from "./procedural";
import { greensOf, type RoomItem } from "./room-art";
import { onFurniture } from "./room-art-props";
import { sharpPart, sharpScale, sharpStep } from "./sharp-scale";
import { paintThing } from "./thing-outline";
import { drawVehicle } from "./vehicles-draw";
import { vehiclesIn, type VehiclePose } from "./vehicles";

/**
 * Standing behind things. The room and everything in it is one picture under everybody, so whoever walks behind a
 * rack or a tree has to get its front drawn over them again: here, right after the last of those behind it and before
 * the first in front. Where it would hide somebody it fades until they show through, like the warehouse's crane.
 *
 * A front is not painted again. Before anybody is drawn the frame already holds it, with its light and its moving
 * parts, so the piece of the frame round whoever is behind it is kept, cut out by the thing's silhouette, and put
 * back. Around them it falls on itself, pixel for pixel, and nothing shows; with nobody behind anything it costs a
 * few comparisons.
 *
 * Every object with a foot on the floor takes part by itself, as do plants, trees and vehicles. What a room's decor
 * paints is listed in `DECOR_FRONTS`. A thing nobody can get behind (against the wall, too low) is left out.
 */

type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
type Pose = { room: LobbyRoomDef; now: number; k: number; dtMs: number; reducedMotion: boolean };

/** What the decor paints that people get behind, by its picture's box. */
export const DECOR_FRONTS: Partial<
  Record<LobbyRoomId, readonly (readonly [x: number, y: number, w: number, h: number])[]>
> = {
  hallway: [
    [870, 134, 20, 34],
    [1030, 134, 20, 34],
    ...[831, 911, 991, 1071].map((x) => [x, 547, 18, 51] as const),
    [653, 466, 138, 90],
    [544, 552, 152, 174],
    [1238, 653, 125, 78],
    [32, 272, 60, 73],
    [32, 560, 60, 73],
    [1463, 368, 44, 57],
    [1463, 500, 44, 57],
  ],
  lounge: [
    [815, 192, 30, 76],
    [230, 240, 140, 62],
    [262, 624, 76, 72],
  ],
  library: [
    [706, 214, 88, 168],
    [695, 466, 202, 70],
    [695, 596, 202, 70],
    [940, 247, 30, 55],
    [940, 357, 30, 55],
  ],
  cafe: [[60, 420, 115, 79], [176, 421, 115, 78], ...CAFE_TABLES.map(({ x, y }) => [x - 22, y - 20, 44, 45] as const)],
  pantry: [
    [297, 344, 67, 66],
    [597, 344, 67, 66],
  ],
  rest: [
    [1049, 270, 34, 94],
    [566, 434, 38, 36],
  ],
  garden: [
    [1776, 698, 72, 104],
    [1722, 494, 60, 47],
    [34, 192, 44, 98],
    ...(
      [
        [50, 100],
        [490, 90],
        [1370, 140],
        [1360, 500],
        [354, 536],
        [1150, 860],
        [1750, 390],
        [1820, 410],
        [1620, 500],
      ] as const
    ).map(([x, y]) => [x, y, 60, 34] as const),
    // The palms, by their crowns.
    ...(
      [
        [1008, 136],
        [148, 770],
        [1288, 470],
      ] as const
    ).map(([x, y]) => [x - 72, y - 110, 168, 132] as const),
    ...[417, 637, 877].map((x) => [x, 781, x === 877 ? 163 : 183, 56] as const),
  ],
  office: [
    [1112, 580, 172, 60],
    [1096, 234, 220, 92],
    [58, 549, 154, 107],
  ],
  training: [[937, 183, 34, 53]],
  warehouse: [
    [377, 842, 327, 76],
    [722, 842, 350, 76],
    [1433, 600, 109, 76],
    [1484, 683, 55, 45],
    [1320, 756, 120, 104],
  ],
  garage: [
    [396, 169, 70, 93],
    [785, 297, 553, 75],
    [1060, 590, 464, 122],
    [62, 617, 108, 87],
    [183, 649, 72, 33],
    [1483, 218, 36, 57],
    [1422, 241, 48, 45],
  ],
  gym: [[911, 585, 68, 74]],
  server: [
    [962, 380, 80, 178],
    [972, 210, 60, 52],
    [56, 462, 170, 90],
    [200, 622, 28, 38],
  ],
  archive: [
    [1001, 182, 105, 218],
    [901, 632, 209, 96],
    [660, 556, 150, 74],
    [820, 166, 150, 80],
  ],
  meeting: [
    [727, 543, 132, 69],
    [368, 226, 160, 322],
  ],
  "meeting-valve": [
    [663, 457, 132, 69],
    [352, 226, 128, 198],
  ],
  "meeting-pipe": [
    [37, 457, 132, 69],
    [352, 226, 128, 198],
  ],
  "restroom-men": [[599, 260, 29, 37]],
  "restroom-women": [[599, 260, 29, 37]],
};
/** How far a plant's leaves reach round where it is marked (prop-green.ts), by kind. */
const GREEN: Readonly<Record<string, Box>> = {
  plant: { x: -44, y: -52, w: 88, h: 74 },
  bigPlant: { x: -84, y: -84, w: 168, h: 116 },
  tree: { x: -96, y: -190, w: 192, h: 230 },
};
/** Their silhouette changes while they are used. */
const CHANGES: ReadonlySet<string> = new Set(["carlift", "carwash", "evcharger"]);

/** Whoever stands this little past the back of what a thing stands on is beside it already, not behind. */
const DEEP = 3;

/** Left to see of a thing somebody is hidden behind. */
export const VEIL = 0.36;
const FADE_MS = 200;
/** This much of a body behind a thing and it fades, this much out again and it closes. */
const HIDDEN = 0.4;
const SEEN = 0.28;
/** A silhouette's grain when it is only looked up, room units. */
const CELL = 2;
/** The most pixels a whole silhouette takes; zoomed in further, what is needed of it comes in sharp tiles. */
const MOST = 1_000_000;

/** The one behind it that is still behind `front` and how far it has cleared. */
type Fade = { hidden: boolean; clear: number; at: number };
type Front = Fade & {
  box: Box;
  /** A room y: soles above it are behind the thing, below it in front. */
  depth: number;
  object: RoomObject | null;
  seat: Seat | null;
  changes: boolean;
  /** Where it is solid, by `CELL`; null until it is looked at. */
  grid: Uint8Array | null;
  cut: { image: HTMLCanvasElement; k: number; at: number } | null;
};

let rooms = new WeakMap<LobbyRoomDef, Front[]>();
const rolling = new Map<string, Fade>();
onCanvasReset(() => {
  rooms = new WeakMap();
  pads.length = 0;
});

const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Every thing of `room` somebody can stand behind, farthest first. */
export function frontsOf(room: LobbyRoomDef): readonly Pick<Front, "box" | "depth" | "object" | "seat">[] {
  return listOf(room);
}
function listOf(room: LobbyRoomDef): Front[] {
  let list = rooms.get(room);
  if (list) return list;
  list = [];
  const ground = groundOf(room);
  const add = (box: Box, item: RoomItem | null, own?: readonly Box[]) => {
    const foot = { x: box.x + 4, y: box.y + box.h - 14, w: box.w - 8, h: 26 };
    const object = item && "object" in item ? item.object : null;
    const seat = item && "seat" in item ? item.seat : null;
    const under = own?.length ? own : ground.filter((g) => meets(g, foot) && g.w <= box.w + 30);
    if (under.length === 0) return;
    const y0 = Math.min(...under.map((g) => g.y));
    const y1 = Math.max(...under.map((g) => g.y + g.h));
    const x0 = Math.min(...under.map((g) => g.x));
    const x1 = Math.max(...under.map((g) => g.x + g.w));
    // Too low to hide a shoe, or with no floor behind it. An object may be drawn over its box.
    if (y0 - box.y < (object ? -20 : 12)) return;
    let behind = false;
    for (let x = Math.max(room.walk.minX, x0 - 6); x <= Math.min(room.walk.maxX, x1 + 6); x += 6) {
      const at = { x, y: y0 - SOLE - 2 };
      if (at.y >= room.walk.minY && !isBlocked(room, at)) behind = true;
    }
    if (!behind) return;
    list!.push({
      box, depth: y0 + Math.min(DEEP, y1 - y0), object, seat, changes: object !== null && CHANGES.has(object.kind),
      grid: null, cut: null, hidden: false, clear: 0, at: 0,
    }); // prettier-ignore
  };
  for (const [x, y, w, h] of DECOR_FRONTS[room.id] ?? []) add({ x, y, w, h }, null);
  for (const o of room.objects) {
    if (onFurniture(o) || o.kind === "vacuum" || o.kind === "umbrella") continue;
    // A bit round it: arms, leaves and handles stick out of its box.
    const box = { x: o.x - 40, y: o.y - 40, w: o.w + 80, h: o.h + 50 };
    const own = ((o.bind && OBJECT_GROUND[o.bind]) || OBJECT_GROUND[o.kind])?.(o);
    const bare = { x: o.x, y: o.y, w: o.w, h: o.h };
    const before = list.length;
    add(bare, { object: o }, own);
    if (list.length > before) list[before]!.box = box;
  }
  // The back of a sofa or a bench that faces us.
  for (const seat of room.seats) {
    if ((seat.kind !== "sofa" && seat.kind !== "bench") || seat.facing !== "down") continue;
    add({ x: seat.x - 44, y: seat.y - 44, w: 88, h: 72 }, { seat }, SEAT_GROUND[seat.kind]?.(seat, room.id));
  }
  for (const { kind, x, y } of greensOf(room)) {
    const by = GREEN[kind];
    // One that is an object has been through already.
    if (!by || list.some((f) => f.object?.bind === "fern" && Math.abs(f.object.x + 20 - x) < 12)) continue;
    add(
      { x: x + by.x, y: y + by.y, w: by.w, h: by.h },
      null,
      ground.filter((g) => Math.abs(g.x + g.w / 2 - x) < 14 && g.y > y - 8 && g.y < y + 34),
    );
  }
  list.sort((a, b) => a.depth - b.depth);
  rooms.set(room, list);
  return list;
}

/** Paints `f` alone on `ctx`, whose pixel (0, 0) is at (`x`, `y`) in room units times `s`. */
const paintAt = (ctx: Ctx, room: LobbyRoomDef, f: Front, x: number, y: number, s: number, now: number) =>
  paintThing(ctx, room, f.object ? { object: f.object } : f.seat ? { seat: f.seat } : null, f.box, x, y, s, now);

function gridOf(room: LobbyRoomDef, f: Front, now: number): Uint8Array {
  if (f.grid) return f.grid;
  const w = Math.ceil(f.box.w / CELL);
  const h = Math.ceil(f.box.h / CELL);
  const grid = new Uint8Array(w * h);
  f.grid = grid;
  const ctx = canvasOf(w, h).getContext("2d", { willReadFrequently: true });
  if (!ctx) return grid;
  try {
    paintAt(ctx, room, f, f.box.x / CELL, f.box.y / CELL, 1 / CELL, now);
    const { data } = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < grid.length; i++) grid[i] = data[i * 4 + 3]! > 110 ? 1 : 0;
  } catch {
    // A foreign picture on it cannot be read: it hides nobody.
  }
  return grid;
}

/** From a body's middle: what of it is looked at. */
const ACROSS = [-9, -3, 3, 9] as const;
const TALL = 52;
const DOWN = 5;
/** How much of whoever has their soles at (`x`, `soles`) lies behind the solid cells of `grid`, 0..1. */
export function hiddenShare(grid: Uint8Array, box: Box, x: number, soles: number, tall = TALL): number {
  const wide = Math.ceil(box.w / CELL);
  const high = Math.ceil(box.h / CELL);
  let hit = 0;
  let all = 0;
  for (let up = 2; up < tall; up += DOWN)
    for (const dx of ACROSS) {
      all += 1;
      const c = Math.floor((x + dx - box.x) / CELL);
      const r = Math.floor((soles - up - box.y) / CELL);
      if (c >= 0 && r >= 0 && c < wide && r < high) hit += grid[r * wide + c]!;
    }
  return hit / all;
}

// ---------------------------------------------------------------------------------------------
// A frame
// ---------------------------------------------------------------------------------------------

/** Whoever may be behind something: their soles, half their width and how tall, what they wear included. `busy`: their hands are on a thing. */
type Body = { x: number; soles: number; half: number; tall: number; small: boolean; busy: boolean };
const bodies: Body[] = [];
let count = 0;
const body = (x: number, soles: number, half: number, tall: number, small: boolean, busy: boolean) => {
  const b = (bodies[count] ??= { x: 0, soles: 0, half: 0, tall: 0, small: false, busy: false });
  count += 1;
  b.x = x;
  b.soles = soles;
  b.half = half;
  b.tall = tall;
  b.small = small;
  b.busy = busy;
};

/** What was kept of the frame for one thing: where it goes back, and how solid. */
type Kept = { depth: number; alpha: number; pad: Ctx; x: number; y: number; w: number; h: number };
const kept: Kept[] = [];
const pads: Ctx[] = [];
let used = 0;
/** The pieces round those behind the thing at hand: people apart from each other have one each. */
type Span = { x0: number; y0: number; x1: number; y1: number };
const spans: Span[] = [];
let pieces = 0;

/** Finds the pieces of `box` somebody is in who stands behind `depth`; false when nobody does. */
const roomFor = (depth: number, box: Box): boolean => {
  pieces = 0;
  for (let i = 0; i < count; i++) {
    const b = bodies[i]!;
    if (b.soles > depth || b.soles + 8 < box.y || b.soles - b.tall > box.y + box.h) continue;
    if (b.x + b.half < box.x || b.x - b.half > box.x + box.w) continue;
    const one = (spans[pieces] ??= { x0: 0, y0: 0, x1: 0, y1: 0 });
    one.x0 = b.x - b.half;
    one.x1 = b.x + b.half;
    one.y0 = b.soles - b.tall;
    one.y1 = b.soles + 8;
    // Two that touch are one piece: put back twice, the thing would be twice as solid there.
    for (let j = 0; j < pieces;) {
      const other = spans[j]!;
      if (other.x0 >= one.x1 || one.x0 >= other.x1) {
        j += 1;
        continue;
      }
      one.x0 = Math.min(one.x0, other.x0);
      one.x1 = Math.max(one.x1, other.x1);
      one.y0 = Math.min(one.y0, other.y0);
      one.y1 = Math.max(one.y1, other.y1);
      pieces -= 1;
      spans[j] = spans[pieces]!;
      // `one` moves up behind the ones still there; the other's place is free for the next.
      spans[pieces] = one;
      spans[pieces + 1] = other;
      j = 0;
    }
    pieces += 1;
  }
  return pieces > 0;
};

/** The most of anybody hidden by a thing: `share` for one body. */
function step(f: Fade, most: number, dtMs: number, now: number, still: boolean): number {
  // Not looked at for a while: nobody was near, and it starts closed.
  if (now - f.at > 500 || now < f.at) {
    f.hidden = false;
    f.clear = 0;
  }
  f.at = now;
  f.hidden = most > (f.hidden ? SEEN : HIDDEN);
  f.clear = still ? (f.hidden ? 1 : 0) : clamp01(f.clear + ((f.hidden ? 1 : -1) * dtMs) / FADE_MS);
  return lerp(1, VEIL, smoothstep(f.clear));
}

/** Keeps the pieces of `ctx` found by `roomFor` and inside `box`, as `cut` leaves it: `paint` draws the silhouette. */
function keep(
  ctx: Ctx,
  box: Box,
  depth: number,
  alpha: number,
  cut: (pad: Ctx, m: DOMMatrix, x: number, y: number) => void,
) {
  const m = ctx.getTransform();
  for (let i = 0; i < pieces; i++) keepPiece(ctx, m, spans[i]!, box, depth, alpha, cut);
}
function keepPiece(
  ctx: Ctx,
  m: DOMMatrix,
  span: Span,
  box: Box,
  depth: number,
  alpha: number,
  cut: (pad: Ctx, m: DOMMatrix, x: number, y: number) => void,
) {
  const { width, height } = ctx.canvas;
  const x0 = Math.max(0, Math.floor(Math.max(span.x0, box.x) * m.a + m.e));
  const y0 = Math.max(0, Math.floor(Math.max(span.y0, box.y) * m.d + m.f));
  const x1 = Math.min(width, Math.ceil(Math.min(span.x1, box.x + box.w) * m.a + m.e));
  const y1 = Math.min(height, Math.ceil(Math.min(span.y1, box.y + box.h) * m.d + m.f));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  let pad = pads[used];
  if (!pad) {
    const made = canvasOf(1, 1).getContext("2d");
    if (!made) return;
    pads[used] = pad = made;
  }
  const { canvas } = pad;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  pad.setTransform(1, 0, 0, 1, 0, 0);
  pad.globalAlpha = 1;
  pad.globalCompositeOperation = "source-over";
  pad.clearRect(0, 0, w, h);
  cut(pad, m, x0, y0);
  pad.setTransform(1, 0, 0, 1, 0, 0);
  pad.globalAlpha = 1;
  pad.globalCompositeOperation = "source-in";
  pad.drawImage(ctx.canvas, x0, y0, w, h, 0, 0, w, h);
  const one = (kept[used] ??= { depth: 0, alpha: 1, pad, x: 0, y: 0, w: 0, h: 0 });
  used += 1;
  Object.assign(one, { depth, alpha, pad, x: x0, y: y0, w, h });
}

const parked = {} as VehiclePose;
const DARK = { head: false, t: 0 };
/** A vehicle as a box over its wheels: how long and how tall (vehicle-art.ts). */
const HULL: Readonly<Record<VehiclePose["kind"], readonly [half: number, tall: number]>> = {
  boxtruck: [190, 142],
  flatbed: [150, 100],
  pickup: [116, 78],
  van: [110, 104],
  forklift: [44, 98],
};

/**
 * Call when the room is drawn and nobody is yet: finds who is behind what and keeps the fronts to go over them.
 * `drawFrontsUntil` puts them back in turn.
 */
export function keepFronts(
  ctx: Ctx,
  { room, now, k, dtMs, reducedMotion }: Pose,
  people: readonly {
    pos: Point;
    entry: { person: { seat: string | null } };
    ride?: unknown;
    station?: { def: { onto?: boolean } };
  }[],
  animals: readonly { x: number; y: number }[],
  companions: readonly { st: { walk: Point } | null }[] = [],
): void {
  used = count = 0;
  if (typeof document === "undefined" || !ctx.canvas || !ctx.getTransform) return;
  // Whoever sits, rides or is on a machine is part of it, not behind it.
  for (const { pos, entry, ride, station } of people)
    if (entry.person.seat === null && !ride && !station?.def.onto)
      body(pos.x, pos.y + SOLE, 44, 88, false, station !== undefined);
  for (const { x, y } of animals) body(x, y, 20, 30, true, false);
  // What follows people is placed like them, by its middle; some of it flies.
  for (const { st } of companions) if (st) body(st.walk.x, st.walk.y + SOLE, 34, 68, true, false);
  if (count === 0) return;

  for (const f of listOf(room)) {
    if (!roomFor(f.depth, f.box)) continue;
    const grid = gridOf(room, f, now);
    let most = 0;
    for (let i = 0; i < count; i++) {
      const b = bodies[i]!;
      if (b.soles > f.depth) continue;
      const share = hiddenShare(grid, f.box, b.x, b.soles, b.small ? 18 : TALL);
      // Reaching over a table from behind it: it clears, or it would lie on their hands.
      most = Math.max(most, b.busy && share > 0 ? 1 : share);
    }
    const alpha = step(f, most, dtMs, now, reducedMotion);
    if (most === 0 && f.clear === 0 && !touches(grid, f.box)) continue;
    const s = sharpScale(k, f.box.w, f.box.h, MOST);
    const sharp = sharpStep(k) > s;
    if (sharp && f.changes) {
      // Moving, and close up: its silhouette is painted for this frame.
      keep(ctx, f.box, f.depth, alpha, (pad, m, x, y) => paintAt(pad, room, f, x - m.e, y - m.f, m.a, now));
      continue;
    }
    if (!f.cut || f.cut.k !== s || (f.changes && now - f.cut.at > 200)) {
      const image = f.cut?.k === s ? f.cut.image : canvasOf(Math.ceil(f.box.w * s), Math.ceil(f.box.h * s));
      const g = image.getContext("2d");
      if (!g) continue;
      if (f.cut && f.cut.image !== image) releaseCanvas(f.cut.image);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, image.width, image.height);
      paintAt(g, room, f, f.box.x * s, f.box.y * s, s, now);
      f.cut = { image, k: s, at: now };
    }
    const { image } = f.cut;
    keep(ctx, f.box, f.depth, alpha, (pad, m, x, y) => {
      pad.imageSmoothingEnabled = true;
      pad.setTransform(m.a, 0, 0, m.d, m.e - x, m.f - y);
      const tiled =
        sharp &&
        sharpPart(pad, `front ${room.id} ${f.box.x},${f.box.y}`, f.box, (g, scale, view) =>
          paintAt(g, room, f, view.x * scale, view.y * scale, scale, now),
        );
      if (!tiled) pad.drawImage(image, f.box.x, f.box.y, image.width / s, image.height / s);
    });
  }

  if (room.id !== "garage") return;
  for (const v of vehiclesIn(room.id, now)) {
    const [half, tall] = HULL[v.kind];
    const box = { x: v.x - half, y: v.y - tall, w: half * 2, h: tall + 4 };
    const depth = v.y - 30;
    if (!roomFor(depth, box)) continue;
    let fade = rolling.get(v.id);
    if (!fade) rolling.set(v.id, (fade = { hidden: false, clear: 0, at: 0 }));
    let most = 0;
    for (let i = 0; i < count; i++) {
      const b = bodies[i]!;
      if (b.soles > depth || Math.abs(b.x - v.x) > half) continue;
      const top = Math.max(b.soles - TALL, box.y);
      most = Math.max(most, (b.soles - top) / TALL);
    }
    const alpha = step(fade, most, dtMs, now, reducedMotion);
    Object.assign(parked, v, { engine: false, reversing: false, braking: false });
    keep(ctx, box, depth, alpha, (pad, m, x, y) => {
      pad.setTransform(m.a, 0, 0, m.d, m.e - x, m.f - y);
      drawVehicle(pad, parked, DARK);
    });
  }
  sortKept();
}

/** Whether anything solid of the thing lies in any of the pieces at all. */
function touches(grid: Uint8Array, box: Box): boolean {
  for (let i = 0; i < pieces; i++) if (solidIn(grid, box, spans[i]!)) return true;
  return false;
}
function solidIn(grid: Uint8Array, box: Box, span: Span): boolean {
  const wide = Math.ceil(box.w / CELL);
  const c0 = Math.max(0, Math.floor((span.x0 - box.x) / CELL));
  const c1 = Math.min(wide, Math.ceil((span.x1 - box.x) / CELL));
  const r1 = Math.min(Math.ceil(box.h / CELL), Math.ceil((span.y1 - box.y) / CELL));
  for (let r = Math.max(0, Math.floor((span.y0 - box.y) / CELL)); r < r1; r += 2)
    for (let c = c0; c < c1; c += 2) if (grid[r * wide + c] === 1) return true;
  return false;
}

/** The vehicles go in among the rest: a short list, so by hand. */
function sortKept() {
  for (let i = 1; i < used; i++)
    for (let j = i; j > 0 && kept[j]!.depth < kept[j - 1]!.depth; j--) {
      const one = kept[j]!;
      kept[j] = kept[j - 1]!;
      kept[j - 1] = one;
      const pad = pads[j]!;
      pads[j] = pads[j - 1]!;
      pads[j - 1] = pad;
    }
}

/** The depth of the next front from `from` that is behind `soles`, or null: what stands behind it is drawn first. */
export const frontBefore = (from: number, soles: number): number | null =>
  from < used && kept[from]!.depth < soles ? kept[from]!.depth : null;

/** Puts front `i` back over whoever is behind it. */
export function drawFront(ctx: Ctx, i: number): void {
  const { pad, x, y, w, h, alpha } = kept[i]!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pad.canvas, 0, 0, w, h, x, y, w, h);
  ctx.restore();
}
