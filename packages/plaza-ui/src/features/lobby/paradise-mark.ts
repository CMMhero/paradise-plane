import type { Paint, PathPen } from "./room-art-kit.ts";

/**
 * The Paradise Perkasa mark (Space's `Company_Logo/Paradise_Perkasa.png`), traced on its own
 * 652 × 582 grid: one outer outline and two window holes, all straight edges.
 */
export const MARK_W = 652;
export const MARK_H = 582;
export const MARK_RED = "#ed1c24";

type Pt = readonly [number, number];

const OUTER: readonly Pt[] = [
  [0, 120],
  [326, 0],
  [652, 120],
  [652, 237],
  [555, 200],
  [555, 500],
  [652, 537],
  [652, 582],
  [0, 582],
  [0, 537],
  [97, 500],
  [97, 200],
  [0, 237],
];

const HOLES: readonly (readonly Pt[])[] = [
  [
    [228, 152],
    [326, 115],
    [424, 152],
    [424, 195],
    [326, 160],
    [228, 197],
  ],
  [
    [228, 280],
    [326, 237],
    [424, 278],
    [424, 496],
    [228, 496],
  ],
];

type Pen = Pick<PathPen, "moveTo" | "lineTo" | "closePath">;

/** Traces `pts` scaled so the mark is `h` tall with its centre at (`cx`, `cy`). */
function trace(pen: Pen, pts: readonly Pt[], cx: number, cy: number, h: number) {
  const s = h / MARK_H;
  const ox = cx - (MARK_W * s) / 2;
  const oy = cy - h / 2;
  pts.forEach(([x, y], i) => (i === 0 ? pen.moveTo(ox + x * s, oy + y * s) : pen.lineTo(ox + x * s, oy + y * s)));
  pen.closePath();
}

/** The mark through a room painter: the outline in `fill`, the windows painted over in `hole`. */
export function paintParadiseMark(p: Paint, cx: number, cy: number, h: number, fill: string, hole: string) {
  const w = (MARK_W * h) / MARK_H;
  const box = { x: cx - w / 2, y: cy - h / 2, w, h };
  p.shape(box, fill, (pen) => trace(pen, OUTER, cx, cy, h));
  for (const pts of HOLES) p.shape(box, hole, (pen) => trace(pen, pts, cx, cy, h));
}

/** The mark straight on a canvas, windows cut out (even-odd), so whatever is behind shows through. */
export function drawParadiseMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, h: number, fill: string) {
  ctx.beginPath();
  trace(ctx, OUTER, cx, cy, h);
  for (const pts of HOLES) trace(ctx, pts, cx, cy, h);
  ctx.fillStyle = fill;
  ctx.fill("evenodd");
}
