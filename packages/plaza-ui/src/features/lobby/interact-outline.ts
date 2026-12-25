import { onCanvasReset } from "./canvas-reset";
import type { InteractTarget } from "./interact-targets";

/**
 * The edge of whoever is picked, person or pet: a thin line in the accent colour with a pale one
 * outside it. They move all the time, so it is taken from the frame being drawn (`outlined`).
 * Things, seats and doors have theirs in thing-outline.ts.
 */

type Ctx = CanvasRenderingContext2D;

/** Line widths in CSS pixels, whatever the zoom. */
export const LINE_PX = 2;
export const HALO_PX = 1;
/** A live outline larger than this (device pixels a side) is left out rather than costing the frame. */
const LIVE_MAX = 1_400;

const TURN = Math.PI * 2;
const STEPS = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TURN), Math.sin((i / 12) * TURN)] as const);

export const canvasOf = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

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
