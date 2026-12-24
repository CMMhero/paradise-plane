import type { LobbyRoomDef, RoomObject, Seat } from "@plaza/contracts";
import { onCanvasReset } from "./canvas-reset";
import type { GapTo } from "./interact-hover";
import type { InteractTarget } from "./interact-targets";
import { lightOf, paintItem } from "./room-art";
import { richPaint, SHADOW, type Paint } from "./room-art-kit";
import { skyAt } from "./sky";

/**
 * The picked thing's own edge, lit: a thin line in the accent colour (with a pale one outside it, so
 * it reads on any floor) round exactly what is drawn, never a box or a ring over the room. Items and
 * seats are painted alone once and their edge kept; people and pets move, so theirs is taken from
 * the frame being drawn (`outlined`). No pulse: it marks, it does not call.
 */

type Ctx = CanvasRenderingContext2D;

/** Line widths in CSS pixels, whatever the zoom. */
const LINE_PX = 2;
const HALO_PX = 1;
/** Room round an item's box for the parts that stick out of it, in room units. */
const MARGIN = 40;
/** A pixel this solid is the thing; less is its shadow or a glow. */
const SOLID = 160;
const KEPT = 48;
/** A live outline larger than this (device pixels a side) is left out rather than costing the frame. */
const LIVE_MAX = 1_400;

const TURN = Math.PI * 2;
const STEPS = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TURN), Math.sin((i / 12) * TURN)] as const);

type Edge = { image: HTMLCanvasElement; x: number; y: number; w: number; h: number };
/** By room, item, scale and colour; null for one that paints nothing of its own (it is part of the decor). */
const edges = new Map<string, Edge | null>();
onCanvasReset(() => edges.clear());

/** The same painter without the shadows and light a thing throws: only the thing. */
function bare(p: Paint): Paint {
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
    rich: p.rich,
    scale: p.scale,
  } satisfies Partial<Paint>);
}

const canvasOf = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

/** `shape` stamped round itself in `colour`, `px` thick, onto `ctx` at (`x`, `y`). */
function stampRound(ctx: Ctx, shape: CanvasImageSource, x: number, y: number, px: number) {
  for (const [dx, dy] of STEPS) ctx.drawImage(shape, x + dx * px, y + dy * px);
}

/** Fills everything solid on `ctx` with `colour`. */
function tint(ctx: Ctx, colour: string) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

type Item = { object: RoomObject } | { seat: Seat };

/** The box an item is painted in, with room for the parts that stick out. */
function boxOf(item: Item) {
  const at = "object" in item ? item.object : { x: item.seat.x - 20, y: item.seat.y - 30, w: 40, h: 60 };
  return { x: at.x - MARGIN, y: at.y - MARGIN, w: at.w + MARGIN * 2, h: at.h + MARGIN * 2 };
}

/** The item alone, painted at `scale` on a canvas of its box. */
function paintAlone(room: LobbyRoomDef, item: Item, box: ReturnType<typeof boxOf>, scale: number): Ctx | null {
  const ctx = canvasOf(Math.ceil(box.w * scale), Math.ceil(box.h * scale)).getContext("2d", {
    willReadFrequently: true,
  });
  if (!ctx) return null;
  ctx.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
  paintItem(bare(richPaint(ctx, { scale, light: lightOf(room, skyAt(Date.now())), lampsOn: false }).p), room, item);
  return ctx;
}

/** Where an item is solid, one byte a room unit; `bottom` is its lowest edge. Null when it paints nothing of its own. */
type Shape = { x: number; y: number; w: number; h: number; bottom: number; solid: Uint8Array };
/** Painted once per thing and kept while its room is up: the pointer asks for them every frame. */
let shapes: { room: LobbyRoomDef | null; of: Map<RoomObject | Seat, Shape | null> } = { room: null, of: new Map() };
onCanvasReset(() => shapes.of.clear());

function shapeOf(room: LobbyRoomDef, item: Item): Shape | null {
  if (typeof document === "undefined") return null;
  if (shapes.room !== room) shapes = { room, of: new Map() };
  const key = "object" in item ? item.object : item.seat;
  const kept = shapes.of.get(key);
  if (kept !== undefined) return kept;
  const box = boxOf(item);
  const ctx = paintAlone(room, item, box, 1);
  let shape: Shape | null = null;
  if (ctx) {
    const { width: w, height: h } = ctx.canvas;
    const { data } = ctx.getImageData(0, 0, w, h);
    const solid = new Uint8Array(w * h);
    let bottom = -1;
    for (let i = 0; i < solid.length; i++)
      if (data[i * 4 + 3]! >= SOLID) {
        solid[i] = 1;
        bottom = Math.floor(i / w);
      }
    if (bottom >= 0) shape = { x: box.x, y: box.y, w, h, bottom: box.y + bottom + 1, solid };
  }
  shapes.of.set(key, shape);
  return shape;
}

/**
 * How far the pointer is from what is drawn of an item (interact-hover.ts), 0 on it. A thing painted as
 * part of the room's decor has no silhouette of its own: its box stands in, or a figure's width for a seat.
 */
export const gapToItem =
  (room: LobbyRoomDef): GapTo =>
  (item, p, max) => {
    const box = boxOf(item);
    if (p.x < box.x - max || p.x > box.x + box.w + max || p.y < box.y - max || p.y > box.y + box.h + max) return null;
    const shape = shapeOf(room, item);
    if (!shape) {
      const gap =
        "seat" in item
          ? Math.max(0, Math.hypot(p.x - item.seat.x, p.y - item.seat.y) - 22)
          : Math.hypot(
              Math.max(item.object.x - p.x, 0, p.x - item.object.x - item.object.w),
              Math.max(item.object.y - p.y, 0, p.y - item.object.y - item.object.h),
            );
      return gap <= max ? gap : null;
    }
    const px = p.x - shape.x;
    const py = p.y - shape.y;
    let best = max * max;
    let found = false;
    for (let y = Math.max(0, Math.floor(py - max)); y <= Math.min(shape.h - 1, py + max); y++)
      for (let x = Math.max(0, Math.floor(px - max)); x <= Math.min(shape.w - 1, px + max); x++) {
        if (!shape.solid[y * shape.w + x]) continue;
        // To the pixel's own square, so anywhere on it is 0.
        const dx = Math.max(x - px, 0, px - x - 1);
        const dy = Math.max(y - py, 0, py - y - 1);
        const d = dx * dx + dy * dy;
        if (d === 0) return 0;
        if (d <= best) {
          best = d;
          found = true;
        }
      }
    return found ? Math.sqrt(best) : null;
  };

/** The lower edge of a seat's furniture in room units, for a hint under a bed; null when it has none of its own. */
export const seatBottom = (room: LobbyRoomDef, seat: Seat): number | null => shapeOf(room, { seat })?.bottom ?? null;

function edgeOf(room: LobbyRoomDef, target: InteractTarget, k: number, accent: string, dpr: number): Edge | null {
  const item =
    target.kind === "object" ? { object: target.object } : target.kind === "seat" ? { seat: target.seat } : null;
  if (!item) return null;
  const scale = Math.min(6, Math.max(1, Math.round(k * 2) / 2));
  const key = `${room.id}|${target.id}|${scale}|${accent}`;
  const kept = edges.get(key);
  if (kept !== undefined) return kept;
  const box = boxOf(item);
  const shape = paintAlone(room, item, box, scale);
  const line = shape && canvasOf(shape.canvas.width, shape.canvas.height).getContext("2d");
  let edge: Edge | null = null;
  if (shape && line) {
    const { width: w, height: h } = shape.canvas;
    // Only what is solid counts, at full strength, so a soft edge does not make a soft line.
    const pixels = shape.getImageData(0, 0, w, h);
    let solid = 0;
    for (let i = 3; i < pixels.data.length; i += 4) {
      const on = pixels.data[i]! >= SOLID;
      pixels.data[i] = on ? 255 : 0;
      if (on) solid += 1;
    }
    if (solid > 0) {
      shape.putImageData(pixels, 0, 0);
      const px = (LINE_PX * dpr * scale) / k;
      const halo = px + (HALO_PX * dpr * scale) / k;
      tint(shape, "#ffffff");
      line.globalAlpha = 0.9;
      stampRound(line, shape.canvas, 0, 0, halo);
      line.globalAlpha = 1;
      tint(shape, accent);
      stampRound(line, shape.canvas, 0, 0, px);
      line.globalCompositeOperation = "destination-out";
      line.drawImage(shape.canvas, 0, 0);
      edge = { image: line.canvas, ...box };
    }
  }
  if (edges.size >= KEPT) edges.delete(edges.keys().next().value!);
  edges.set(key, edge);
  return edge;
}

export type OutlineArgs = {
  room: LobbyRoomDef;
  target: InteractTarget | null;
  accent: string;
  /** Device pixels per room unit, and per CSS pixel. */
  k: number;
  dpr: number;
};

/** The picked item's or seat's edge, or a door's frame. People and pets are outlined as they are drawn. */
export function drawInteractOutline(ctx: Ctx, { room, target, accent, k, dpr }: OutlineArgs): void {
  if (!target) return;
  if (target.kind === "train") return;
  const edge = typeof document === "undefined" ? null : edgeOf(room, target, k, accent, dpr);
  if (edge) return ctx.drawImage(edge.image, edge.x, edge.y, edge.w, edge.h);
  // A doorway, or a thing painted as part of the room: a hairline on its own bounds.
  const box = target.rect;
  if (!box) return;
  ctx.save();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 4);
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = ((LINE_PX + HALO_PX) * dpr) / k;
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = ((LINE_PX - 0.5) * dpr) / k;
  ctx.stroke();
  ctx.restore();
}

/** Whose edge the frame loop lights as it draws them: a person's sub or a pet's id. */
export const livingTarget = (target: InteractTarget | null): { sub?: string; pet?: string } =>
  target?.kind === "person" || target?.kind === "showcase"
    ? { sub: target.sub }
    : target?.kind === "pet"
      ? { pet: target.petId }
      : {};

let figure: Ctx | null = null;
let mask: Ctx | null = null;
let ring: Ctx | null = null;
/** What `ring` holds, for someone standing still: their edge hardly changes from one frame to the next. */
let kept = { key: "", at: 0, half: 0 };
const forget = () => {
  kept = { key: "", at: 0, half: 0 };
};
onCanvasReset(() => {
  figure = mask = ring = null;
  forget();
});
/** A still figure's edge is taken again this often: it only breathes. */
const STILL_MS = 90;

/** How far from the origin the edge is lit, in room units: a body with what it wears and holds, not a kite far above. */
const LIT = { side: 54, up: 74, down: 34 };

/** `ctx`'s canvas at least `w` by `h` and clear. Only growing it reallocates; the unused rest is never read. */
function wiped(ctx: Ctx, w: number, h: number): void {
  const { canvas } = ctx;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
}

/**
 * Runs `paint` with its edge lit in `accent`. `reach` is how far from the current origin it draws,
 * in the units of the current transform. `still` names what is drawn (who, facing where) while it
 * does not move, so its edge can be kept a few frames. Without a canvas to spare, `paint` simply runs.
 */
export function outlined(
  ctx: Ctx,
  accent: string,
  dpr: number,
  reach: number,
  paint: (ctx: Ctx) => void,
  still?: { key: string; now: number } | null,
): void {
  if (typeof document === "undefined" || typeof ctx.getTransform !== "function") return paint(ctx);
  const m = ctx.getTransform();
  const half = Math.ceil(reach * Math.hypot(m.a, m.b)) + 8;
  if (half * 2 > LIVE_MAX) return paint(ctx);
  figure ??= canvasOf(1, 1).getContext("2d");
  mask ??= canvasOf(1, 1).getContext("2d");
  ring ??= canvasOf(1, 1).getContext("2d");
  if (!figure || !mask || !ring) return paint(ctx);
  // The lit part inside the figure's square: its silhouette is all that gets stamped.
  const unit = half / reach;
  const x = Math.max(0, Math.floor(half - LIT.side * unit));
  const y = Math.max(0, Math.floor(half - LIT.up * unit));
  const w = (half - x) * 2;
  const h = Math.min(half * 2, Math.ceil(half + LIT.down * unit)) - y;
  const left = Math.floor(m.e) - half;
  const top = Math.floor(m.f) - half;
  const key = still ? `${still.key}|${accent}|${dpr}` : "";
  if (still && kept.key === key && kept.half === half && still.now >= kept.at && still.now - kept.at < STILL_MS) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ring.canvas, 0, 0, w, h, left + x, top + y, w, h);
    ctx.restore();
    return paint(ctx);
  }
  wiped(figure, half * 2, half * 2);
  wiped(mask, w, h);
  wiped(ring, w, h);
  // Whole pixels, so the figure lands as sharp as if drawn straight on. Saved round the paint: the
  // canvas is kept, so whatever state a painter leaves must not be.
  figure.save();
  figure.setTransform(m.a, m.b, m.c, m.d, m.e - left, m.f - top);
  paint(figure);
  figure.restore();
  mask.globalCompositeOperation = "source-over";
  mask.drawImage(figure.canvas, x, y, w, h, 0, 0, w, h);
  mask.globalCompositeOperation = "source-in";
  // Halo first, the accent line over it. Only `source-in` fills, so the second tint keeps the shape.
  for (const [colour, px] of [
    ["#ffffff", (LINE_PX + HALO_PX) * dpr],
    [accent, LINE_PX * dpr],
  ] as const) {
    mask.fillStyle = colour;
    mask.fillRect(0, 0, w, h);
    // Whole pixels here too: a copy, where a fraction would be resampled two dozen times a frame.
    for (const [dx, dy] of STEPS)
      ring.drawImage(mask.canvas, 0, 0, w, h, Math.round(dx * px), Math.round(dy * px), w, h);
  }
  if (still) kept = { key, at: still.now, half };
  else forget();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(ring.canvas, 0, 0, w, h, left + x, top + y, w, h);
  ctx.drawImage(figure.canvas, 0, 0, half * 2, half * 2, left, top, half * 2, half * 2);
  ctx.restore();
}
