import {
  DOODLE_BURST,
  DOODLE_COLOURS,
  DOODLE_GRID,
  DOODLE_MAX_POINTS,
  DOODLE_PER_S,
  DOODLE_WIDTHS,
  type DoodleStroke,
  type RoomObject,
} from "@plaza/contracts";
import { doodleStrokes } from "./doodle-store";
import { onCanvasReset } from "./canvas-reset";

/** The drawing board's pure parts: grid maths, stroke splitting, the send queue and painting (see panel-doodle.tsx). */

export const BOARD_W = 160;
export const BOARD_H = 96;
const BOARD_BG = DOODLE_COLOURS[0];

/** A pixel position inside `rect` as a grid point (clamped to the board). */
export function toGrid(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
) {
  const unit = (value: number, size: number) =>
    Math.max(0, Math.min(DOODLE_GRID, Math.round((value / Math.max(1, size)) * DOODLE_GRID)));
  return { x: unit(clientX - rect.left, rect.width), y: unit(clientY - rect.top, rect.height) };
}

/**
 * Cuts a drag (x, y pairs) into strokes of at most `DOODLE_MAX_POINTS` points. Each piece starts at
 * the last point of the one before, so the line stays whole.
 */
export function splitStroke(points: readonly number[], c: number, w: number): DoodleStroke[] {
  const strokes: DoodleStroke[] = [];
  const total = points.length / 2;
  if (total === 0) return strokes;
  for (let from = 0; ;) {
    const to = Math.min(total, from + DOODLE_MAX_POINTS);
    strokes.push({ c, w, p: points.slice(from * 2, to * 2) });
    if (to >= total) break;
    from = to - 1;
  }
  return strokes;
}

/** Paints strokes onto a canvas context of `width` x `height` pixels (white board first). */
export function paintStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: readonly DoodleStroke[],
  width: number,
  height: number,
): void {
  ctx.fillStyle = BOARD_BG;
  ctx.fillRect(0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const sx = width / DOODLE_GRID;
  const sy = height / DOODLE_GRID;
  for (const stroke of strokes) {
    const size = Math.max(1, DOODLE_WIDTHS[stroke.w]! * sx);
    const colour = DOODLE_COLOURS[stroke.c]!;
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = size;
    if (stroke.p.length <= 2) {
      ctx.beginPath();
      ctx.arc(stroke.p[0]! * sx, stroke.p[1]! * sy, size / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(stroke.p[0]! * sx, stroke.p[1]! * sy);
    for (let i = 2; i < stroke.p.length; i += 2) ctx.lineTo(stroke.p[i]! * sx, stroke.p[i + 1]! * sy);
    ctx.stroke();
  }
}

/**
 * Sends strokes without going over the server's limits: a bucket a little smaller than
 * `DOODLE_BURST` that refills a little slower than `DOODLE_PER_S`. What does not fit waits its turn.
 */
export function createStrokeSender(
  send: (stroke: DoodleStroke) => void,
  now: () => number = Date.now,
  schedule: (fn: () => void, ms: number) => unknown = (fn, ms) => window.setTimeout(fn, ms),
) {
  const capacity = Math.max(1, DOODLE_BURST - 1);
  const rate = DOODLE_PER_S * 0.8;
  const queue: DoodleStroke[] = [];
  let tokens = capacity;
  let last = now();
  let waiting = false;
  const pump = () => {
    waiting = false;
    const t = now();
    tokens = Math.min(capacity, tokens + ((t - last) / 1000) * rate);
    last = t;
    while (queue.length > 0 && tokens >= 1) {
      tokens -= 1;
      send(queue.shift()!);
    }
    if (queue.length > 0 && !waiting) {
      waiting = true;
      schedule(pump, Math.ceil(((1 - tokens) / rate) * 1000));
    }
  };
  return {
    push(stroke: DoodleStroke) {
      queue.push(stroke);
      pump();
    },
    /** Forgets strokes still waiting (the board is being cleared). */
    drop() {
      queue.length = 0;
    },
    waiting: () => queue.length,
  };
}

type Cached = { strokes: readonly DoodleStroke[]; canvas: HTMLCanvasElement };
const cache = new Map<string, Cached>();
// A GPU reset wipes the boards blank (canvas-reset.ts): repaint them from their strokes.
onCanvasReset(() => cache.clear());

/** Paints the board's strokes onto its footprint. Redrawn into a small canvas only when the strokes change. */
export function drawDoodleBoard(ctx: CanvasRenderingContext2D, object: RoomObject, _now: number): void {
  const strokes = doodleStrokes(object.id);
  let entry = cache.get(object.id);
  if (!entry || entry.strokes !== strokes) {
    const canvas = entry?.canvas ?? document.createElement("canvas");
    canvas.width = Math.ceil(object.w * 2);
    canvas.height = Math.ceil(object.h * 2);
    const own = canvas.getContext("2d");
    if (!own) return;
    paintStrokes(own, strokes, canvas.width, canvas.height);
    entry = { strokes, canvas };
    cache.set(object.id, entry);
  }
  ctx.drawImage(entry.canvas, object.x, object.y, object.w, object.h);
}
