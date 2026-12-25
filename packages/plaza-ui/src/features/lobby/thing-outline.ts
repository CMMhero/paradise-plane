import { doorSide, isPrivateSeat, stallSeatId, type LobbyRoomDef, type RoomObject, type Seat } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import { doorBox, type GapTo } from "./interact-hover";
import { canvasOf, HALO_PX, LINE_PX } from "./interact-outline";
import type { InteractTarget } from "./interact-targets";
import { bodyOf, gapTo, outlinePixels, shapeHash, type Body, type Box } from "./outline-pixels";
import { drawFoliage } from "./prop-green";
import { lightOf, paintDecor, paintItem, type RoomItem } from "./room-art";
import { recordingPaint, richPaint, SHADOW, type Paint, type PaintCall, type PathPen } from "./room-art-kit";
import { onFurniture } from "./room-art-props";
import { OUTDOOR } from "./room-art-world";
import { skyAt } from "./sky";
import { drawLiveParts, hasLiveParts } from "./world-draw";
import { playFrame } from "./world-play";

/**
 * The picked thing's own edge, lit: a line in the accent colour with a pale one outside it, round
 * exactly what is drawn. One way for every object, seat and door: its own painters (the still one and
 * the one that draws its moving parts) paint it alone on a clear canvas, and the line is taken from
 * those pixels (outline-pixels.ts). So a redrawn prop is right by itself, and the pointer
 * (`gapToItem`) goes by the same pixels as the line.
 *
 * Kept per thing, zoom and shape. A thing with moving parts is looked at small a few times a second
 * and gets a new line only when its shape changed.
 */

type Ctx = CanvasRenderingContext2D;

/** Room round an item's box for the parts that stick out of it, in room units. */
const MARGIN = 48;
/** Things this small (room units squared, margin included) are looked at with two pixels a unit. */
const FINE = 60_000;
/** Pieces this close, in room units, are one part of a thing: the leaflets of a fern. */
const JOIN = 2;
/** A piece smaller than this (room units squared) standing apart is a letter or a drop, not a part. */
const LEAST = 40;
/** The most pixels one outline is painted at: past it a big thing close up is scaled up, its line the same width. */
const EDGE_PIXELS = 600_000;
const KEPT = 32;
/** While the zoom glides an edge is scaled by up to this before it is painted again. */
const STRETCH = 1.14;
/** Looking at a moving thing takes at most this share of the time. */
const LOOK_SHARE = 0.05;
const LOOK_MS = 33;
/** One whose shape keeps the same (a screen, a tank of fish) is looked at less and less, down to this often. */
const CALM_MS = 400;

/** The same painter without the shadows and light a thing throws: only the thing. */
function bare(ctx: Ctx, p: Paint): Paint {
  const none = () => {};
  const paint = ((x, y, w, h, fill) => (fill === SHADOW ? undefined : p(x, y, w, h, fill))) as Paint;
  return Object.assign(paint, {
    rect: p.rect,
    box: (x, y, w, h, fill, r) => p.box(x, y, w, h, fill, r),
    ellipse: (cx, cy, rx, ry, fill) => p.ellipse(cx, cy, rx, ry, fill),
    shape: (box, fill, draw) => p.shape(box, fill, draw),
    stroke: p.stroke,
    clip: p.clip,
    contact: none,
    shadow: none,
    glow: none,
    // A sprite holds its item's contact shadow: here the item is painted afresh, without.
    sprite: (_key, x, y, _w, _h, draw, zoom = 1) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(zoom, zoom);
      draw(paint, 0, 0);
      ctx.restore();
    },
    // The leaves in front of a plant are drawn every frame (world-ambient.ts): here with the rest of it.
    mark: (kind, x, y) => drawFoliage(ctx, { kind, x, y }, 0, p.scale),
    rich: p.rich,
    scale: p.scale,
    light: p.light,
    lampsOn: false,
  } satisfies Partial<Paint>);
}

/** The box round what a path pen is led along. */
function pathBox(draw: (path: PathPen) => void): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const at = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  const rect = (x: number, y: number, w: number, h: number) => (at(x, y), at(x + w, y + h));
  draw({
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (cx, cy, x, y) => (at(cx, cy), at(x, y)),
    bezierCurveTo: (ax, ay, bx, by, x, y) => (at(ax, ay), at(bx, by), at(x, y)),
    arc: (x, y, r) => rect(x - r, y - r, r * 2, r * 2),
    ellipse: (x, y, rx, ry) => rect(x - rx, y - ry, rx * 2, ry * 2),
    closePath: () => {},
    roundRect: rect,
    rect,
  });
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Room for a part to stick out of the place of a thing the room's decor paints. */
const DECOR_SLACK = 14;
/** The same for what the decor hangs in a doorway (the warehouse's roller gate). */
const GATE_SLACK = 60;

/** `p`, painting only what lies in `place`: one thing out of a painter that does the whole room. */
function within(p: Paint, place: Box, slack = DECOR_SLACK): Paint {
  const inside = (x: number, y: number, w: number, h: number) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    return (
      cx >= place.x &&
      cx <= place.x + place.w &&
      cy >= place.y &&
      cy <= place.y + place.h &&
      x >= place.x - slack &&
      y >= place.y - slack &&
      x + w <= place.x + place.w + slack &&
      y + h <= place.y + place.h + slack
    );
  };
  const paint = ((x, y, w, h, fill) => inside(x, y, w, h) && p(x, y, w, h, fill)) as Paint;
  return Object.assign(paint, {
    rect: (x, y, w, h, fill) => inside(x, y, w, h) && p.rect(x, y, w, h, fill),
    box: (x, y, w, h, fill, r) => inside(x, y, w, h) && p.box(x, y, w, h, fill, r),
    ellipse: (cx, cy, rx, ry, fill) => inside(cx - rx, cy - ry, rx * 2, ry * 2) && p.ellipse(cx, cy, rx, ry, fill),
    shape: (box, fill, draw) => inside(box.x, box.y, box.w, box.h) && p.shape(box, fill, draw),
    stroke: (colour, width, draw, dash) => {
      const { x, y, w, h } = pathBox(draw);
      if (inside(x, y, w, h)) p.stroke(colour, width, draw, dash);
    },
    clip: p.clip,
    contact: p.contact,
    shadow: p.shadow,
    glow: p.glow,
    mark: (kind, x, y) => inside(x, y, 0, 0) && p.mark?.(kind, x, y),
    sprite: (key, x, y, w, h, draw, zoom = 1) =>
      inside(x, y, w * zoom, h * zoom) && p.sprite?.(key, x, y, w, h, draw, zoom),
    rich: p.rich,
    scale: p.scale,
    light: p.light,
    lampsOn: p.lampsOn,
  } satisfies Partial<Paint>);
}

/** The strip of a side wall a door is in, where the decor may hang a gate; null for the others. */
function gateOf(room: LobbyRoomDef, door: LobbyRoomDef["doors"][number]): Box | null {
  const side = OUTDOOR.has(room.id) ? null : doorSide(room, door);
  if (side !== "left" && side !== "right") return null;
  return { x: side === "left" ? 0 : room.size.width - 14, y: door.y, w: 14, h: door.h };
}

/** A stall or a urinal is a spot to stand on: what stands for it is its door or its bowl. */
function shownAs(room: LobbyRoomDef, item: RoomItem): RoomItem {
  if (!("seat" in item) || !isPrivateSeat(item.seat)) return item;
  const object = room.objects.find((one) => one.id !== item.seat.id && stallSeatId(one.id) === item.seat.id);
  return object ? { object } : item;
}

/** A thing's own place in the room, in room units: its box, a sitter's, a door with its frame. */
function placeOf(room: LobbyRoomDef, item: RoomItem): Box {
  if ("object" in item) return item.object;
  if ("seat" in item) return { x: item.seat.x - 24, y: item.seat.y - 40, w: 48, h: 76 };
  const [x0, y0, x1, y1] = doorBox(room, item.door);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const FAINT = /^rgba\(.*,\s*0?\.[0-4]\d*\)$/;

/**
 * Whether the thing has no still art of its own because the room's decor paints it (the arcade
 * cabinets, the gym's lockers): the decor then has to fill most of its place.
 */
function isDecor(room: LobbyRoomDef, item: RoomItem, place: Box): boolean {
  if ("door" in item) return false;
  const calls: PaintCall[] = [];
  const paints = () =>
    calls.some((c) => c.op !== "contact" && c.op !== "glow" && c.fill !== SHADOW && !FAINT.test(c.fill));
  paintItem(recordingPaint(calls), room, item);
  if (paints()) return false;
  calls.length = 0;
  paintDecor(within(recordingPaint(calls), place), room);
  if (!paints()) return false;
  const x0 = Math.min(...calls.map((c) => c.x));
  const x1 = Math.max(...calls.map((c) => c.x + c.w));
  const y0 = Math.min(...calls.map((c) => c.y));
  const y1 = Math.max(...calls.map((c) => c.y + c.h));
  return x1 - x0 >= place.w * 0.6 && y1 - y0 >= place.h * 0.6;
}

/** What is known of a thing: how it is painted, and its shape when it was last looked at. */
type Thing = {
  item: RoomItem;
  place: Box;
  decor: boolean;
  /** Has parts that move. Off for good once those cannot be read back (a video on a screen). */
  live: boolean;
  shape: Shape | null;
  /** When it was looked at, on the page's clock, and when to look again. */
  next: number;
  /** Looks in a row that found the same shape. */
  calm: number;
};
/** `x`, `y`: where the picture starts, in room units; `s` its pixels per unit. `hash` names the shape. */
type Shape = Body & { x: number; y: number; s: number; hash: number };

let things = new Map<object, Thing>();
let edges = new Map<string, Edge>();
/** The zoom of the last frame, to tell a glide from a zoom at rest. */
let lastK = 0;
let scratch: { ctx: Ctx; front: Ctx } | null = null;
onCanvasReset(() => {
  things = new Map();
  edges = new Map();
  scratch = null;
});

const clock = () => performance.now();
const keyOf = (item: RoomItem): object => ("object" in item ? item.object : "seat" in item ? item.seat : item.door);

/** Paints a thing alone on `ctx`, whose pixel (0, 0) is at (`x`, `y`) in room units times `s`. */
function paintAlone(ctx: Ctx, room: LobbyRoomDef, thing: Thing, x: number, y: number, s: number, now: number) {
  const { item, place } = thing;
  ctx.save();
  ctx.setTransform(s, 0, 0, s, -x, -y);
  const p = bare(ctx, richPaint(ctx, { scale: s, light: lightOf(room, skyAt(now)), lampsOn: false }).p);
  if (thing.decor) paintDecor(within(p, place), room);
  else if ("door" in item) {
    paintItem(within(p, place), room, item);
    const gate = gateOf(room, item.door);
    if (gate) paintDecor(within(p, gate, GATE_SLACK), room);
  } else paintItem(p, room, item);
  ctx.restore();
  if (!thing.live || !("object" in item)) return;
  ctx.save();
  ctx.setTransform(s, 0, 0, s, -x, -y);
  drawLiveParts(ctx, item.object, now, playFrame()?.reducedMotion ?? false);
  ctx.restore();
}

/**
 * Paints one thing of the room alone, without its shadows: an object, or what the decor stands in `place`. For its
 * front over people (fronts.ts); as `paintAlone`.
 */
export function paintThing(
  ctx: Ctx,
  room: LobbyRoomDef,
  item: RoomItem | null,
  place: Box,
  x: number,
  y: number,
  s: number,
  now: number,
): void {
  if (item) return paintAlone(ctx, room, thingOf(room, item), x, y, s, now);
  ctx.save();
  ctx.setTransform(s, 0, 0, s, -x, -y);
  const p = bare(ctx, richPaint(ctx, { scale: s, light: lightOf(room, skyAt(now)), lampsOn: false }).p);
  paintDecor(within(p, place, 6), room);
  ctx.restore();
}

/** A clear canvas of at least `w` by `h`, read back on the CPU. Kept: only growing it makes a new one. */
function clearOf(ctx: Ctx, w: number, h: number): Ctx {
  if (ctx.canvas.width < w || ctx.canvas.height < h) {
    ctx.canvas.width = Math.max(ctx.canvas.width, w);
    ctx.canvas.height = Math.max(ctx.canvas.height, h);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
  }
  return ctx;
}
function readable(): Ctx | null {
  return typeof document === "undefined" ? null : canvasOf(1, 1).getContext("2d", { willReadFrequently: true });
}
function pads() {
  if (scratch) return scratch;
  const ctx = readable();
  const front = readable();
  return ctx && front ? (scratch = { ctx, front }) : null;
}

/** The pixels of a thing painted alone, or null. One whose moving parts cannot be painted or read counts as still from then on. */
function pixelsOf(
  pad: "ctx" | "front",
  room: LobbyRoomDef,
  list: readonly Thing[],
  x: number,
  y: number,
  s: number,
  w: number,
  h: number,
  now: number,
): ImageData | null {
  for (let tries = 0; tries < 2; tries++) {
    const to = pads()?.[pad];
    if (!to) return null;
    try {
      clearOf(to, w, h);
      for (const thing of list) paintAlone(to, room, thing, x, y, s, now);
      return to.getImageData(0, 0, w, h);
    } catch {
      // A canvas that took a foreign picture can never be read again, and a painter may have left state behind.
      scratch = null;
      for (const thing of list) thing.live = false;
    }
  }
  return null;
}

function thingOf(room: LobbyRoomDef, item: RoomItem): Thing {
  const key = keyOf(item);
  let thing = things.get(key);
  if (!thing) {
    const place = placeOf(room, item);
    const live = "object" in item && hasLiveParts(item.object);
    things.set(key, (thing = { item, place, decor: isDecor(room, item, place), live, shape: null, next: 0, calm: 0 }));
  }
  return thing;
}

/** Where a thing is solid, looked at again when it has moving parts and its turn has come. Null when it paints nothing. */
function shapeOf(room: LobbyRoomDef, item: RoomItem): Shape | null {
  const thing = thingOf(room, item);
  const began = clock();
  if (began < thing.next) return thing.shape;
  const { place } = thing;
  const w = place.w + MARGIN * 2;
  const h = place.h + MARGIN * 2;
  const s = w * h <= FINE ? 2 : 1;
  const x = Math.floor(place.x - MARGIN);
  const y = Math.floor(place.y - MARGIN);
  const picture = pixelsOf("ctx", room, [thing], x * s, y * s, s, Math.ceil(w * s), Math.ceil(h * s), Date.now());
  if (picture) {
    const hash = thing.live ? shapeHash(picture.data) : 1;
    const same = thing.shape?.hash === hash;
    thing.calm = same ? thing.calm + 1 : 0;
    if (!same) {
      const box = { x: (place.x - x) * s, y: (place.y - y) * s, w: place.w * s, h: place.h * s };
      const body = bodyOf(picture.data, picture.width, picture.height, box, JOIN * s, LEAST * s * s);
      thing.shape = body && { ...body, x, y, s, hash };
    }
  }
  const took = clock() - began;
  thing.next = thing.live
    ? began + Math.max(Math.min(CALM_MS, LOOK_MS * 2 ** thing.calm), took / LOOK_SHARE)
    : Infinity;
  return thing.shape;
}

/**
 * How far the pointer is from what is drawn of a thing (interact-hover.ts), 0 on it or in a gap of it.
 * One that paints nothing at all goes by its box, or a figure's width for a seat.
 */
export const gapToItem =
  (room: LobbyRoomDef): GapTo =>
  (what, p, max) => {
    const item = shownAs(room, what);
    const place = placeOf(room, item);
    const near = MARGIN + max;
    if (p.x < place.x - near || p.x > place.x + place.w + near) return null;
    if (p.y < place.y - near || p.y > place.y + place.h + near) return null;
    const moves = "object" in item && item.object.kind === "vacuum";
    const shape = moves || typeof document === "undefined" ? null : shapeOf(room, item);
    if (shape) {
      const gap = gapTo(shape, (p.x - shape.x) * shape.s, (p.y - shape.y) * shape.s, max * shape.s);
      return gap === null ? null : gap / shape.s;
    }
    const gap =
      "seat" in item
        ? Math.max(0, Math.hypot(p.x - item.seat.x, p.y - item.seat.y) - 22)
        : Math.hypot(
            Math.max(place.x - p.x, 0, p.x - place.x - place.w),
            Math.max(place.y - p.y, 0, p.y - place.y - place.h),
          );
    return gap <= max ? gap : null;
  };

/** The lower edge of a seat's furniture in room units, for a hint under a bed; null when it has none of its own. */
export function seatBottom(room: LobbyRoomDef, seat: Seat): number | null {
  const shape = typeof document === "undefined" ? null : shapeOf(room, { seat });
  return shape && shape.y + (shape.bounds.y + shape.bounds.h) / shape.s;
}

/** `x`, `y`: where the picture's corner is, in pixels of a room drawn at `s` pixels a unit. `k`: the zoom its line is meant for. */
type Edge = { image: HTMLCanvasElement; x: number; y: number; s: number; k: number };

const colours = new Map<string, readonly [number, number, number]>();
/** Any CSS colour as bytes. */
function rgbOf(colour: string): readonly [number, number, number] {
  let rgb = colours.get(colour);
  if (!rgb) {
    const ctx = canvasOf(1, 1).getContext("2d");
    if (!ctx) return [255, 255, 255];
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    colours.set(colour, (rgb = [r!, g!, b!]));
  }
  return rgb;
}

const meet = (a: Shape, b: Shape, pad: number) => {
  const box = ({ x, y, s, bounds }: Shape) => ({
    x: x + bounds.x / s,
    y: y + bounds.y / s,
    w: bounds.w / s,
    h: bounds.h / s,
  });
  const p = box(a);
  const q = box(b);
  return p.x - pad < q.x + q.w && q.x < p.x + p.w + pad && p.y - pad < q.y + q.h && q.y < p.y + p.h + pad;
};

/** The small things standing on what a thing is part of (a phone on its desk): they stay in front of its line. */
function standingOn(room: LobbyRoomDef, item: RoomItem, shape: Shape, pad: number): Thing[] {
  if ("door" in item || ("object" in item && onFurniture(item.object))) return [];
  return room.objects.flatMap((object: RoomObject) => {
    if (!onFurniture(object)) return [];
    const other = shapeOf(room, { object });
    return other && meet(shape, other, pad) ? [thingOf(room, { object })] : [];
  });
}

function edgeOf(room: LobbyRoomDef, item: RoomItem, shape: Shape, k: number, dpr: number, accent: string): Edge | null {
  const { bounds } = shape;
  const w = bounds.w / shape.s;
  const h = bounds.h / shape.s;
  const s = Math.min(k, Math.sqrt(EDGE_PIXELS / Math.max(1, w * h)));
  const px = (dpr * s) / k;
  const pad = Math.ceil((LINE_PX + HALO_PX) * px + 2 + (s / shape.s) * 2);
  const x = Math.floor((shape.x + bounds.x / shape.s) * s) - pad;
  const y = Math.floor((shape.y + bounds.y / shape.s) * s) - pad;
  const wide = Math.ceil(w * s) + pad * 2 + 1;
  const high = Math.ceil(h * s) + pad * 2 + 1;
  const now = Date.now();
  const picture = pixelsOf("ctx", room, [thingOf(room, item)], x, y, s, wide, high, now);
  if (!picture) return null;
  // Whatever its painters drew beside it (`Shape.part`), looked up with a little give for the finer edge.
  const mine = shape.whole
    ? undefined
    : (px: number, py: number) => {
        const sx = Math.round(((px + 0.5 + x) / s - shape.x) * shape.s - 0.5);
        const sy = Math.round(((py + 0.5 + y) / s - shape.y) * shape.s - 0.5);
        for (let ny = sy - 1; ny <= sy + 1; ny++)
          for (let nx = sx - 1; nx <= sx + 1; nx++)
            if (nx >= 0 && ny >= 0 && nx < shape.w && ny < shape.h && shape.part[ny * shape.w + nx]) return true;
        return false;
      };
  outlinePixels(picture.data, wide, high, { line: LINE_PX * px, halo: HALO_PX * px, colour: rgbOf(accent) }, mine);
  const over = standingOn(room, item, shape, pad / s);
  const front = over.length > 0 ? pixelsOf("front", room, over, x, y, s, wide, high, now) : null;
  if (front)
    for (let i = 3; i < front.data.length; i += 4)
      if (front.data[i]! > 0 && picture.data[i]! > 0)
        picture.data[i] = (picture.data[i]! * (255 - front.data[i]!)) / 255;
  const image = canvasOf(wide, high);
  const to = image.getContext("2d");
  if (!to) return null;
  to.putImageData(picture, 0, 0);
  return { image, x, y, s, k };
}

export type OutlineArgs = {
  room: LobbyRoomDef;
  target: InteractTarget | null;
  accent: string;
  /** Device pixels per room unit, and per CSS pixel. */
  k: number;
  dpr: number;
};

const itemOf = (target: InteractTarget): RoomItem | null =>
  target.kind === "object"
    ? { object: target.object }
    : target.kind === "seat"
      ? { seat: target.seat }
      : target.kind === "door"
        ? { door: target.door }
        : null;

/** The picked object's, seat's or door's edge. `ctx` draws in room units at `k`. */
export function drawThingOutline(ctx: Ctx, { room, target, accent, k, dpr }: OutlineArgs): void {
  const gliding = k !== lastK;
  lastK = k;
  const picked = target && itemOf(target);
  // The robot vacuum is lit as it is drawn (vacuum.ts): it moves.
  if (!target || !picked || ("object" in picked && picked.object.kind === "vacuum")) return;
  const item = shownAs(room, picked);
  const shape = typeof document === "undefined" ? null : shapeOf(room, item);
  // Nothing to see, so nothing to outline.
  if (!shape) return;
  const key = `${room.id}|${target.id}|${shape.hash}|${accent}|${dpr}`;
  let edge = edges.get(key) ?? null;
  const stretch = edge && Math.max(edge.k / k, k / edge.k);
  if (!edge || (stretch !== 1 && !(gliding && stretch! < STRETCH))) {
    const began = clock();
    edge = edgeOf(room, item, shape, k, dpr, accent);
    if (!edge) return;
    if (edges.size >= KEPT) edges.delete(edges.keys().next().value!);
    edges.set(key, edge);
    const thing = thingOf(room, item);
    // A new line for every step of something swinging counts as looking at it.
    if (thing.live) thing.next = Math.max(thing.next, began + (clock() - began) / LOOK_SHARE);
  }
  ctx.save();
  const at = ctx.getTransform();
  const f = k / edge.s;
  // Whole pixels, where the room layer has the thing.
  ctx.setTransform(f, 0, 0, f, Math.round(at.e), Math.round(at.f));
  ctx.imageSmoothingEnabled = f !== 1;
  ctx.drawImage(edge.image, edge.x, edge.y);
  ctx.restore();
}
