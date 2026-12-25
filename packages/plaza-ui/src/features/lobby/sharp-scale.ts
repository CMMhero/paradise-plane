import { onCanvasReset, releaseCanvas } from "./canvas-reset";

/**
 * How sharp the lobby's cached pictures are painted. The room can be shown at up to `SHARPEST`
 * device pixels a unit (600% on a dense screen), and a sprite painted smaller than it is shown is
 * blurry. So everything is painted at the scale it is shown at, rounded up to one of a few steps
 * (a zoom does not repaint every frame), and what would be too big a canvas that way is painted in
 * tiles, only where it can be seen (`sharpPart`).
 */

/** Twice the widest view's scale, times the closest zoom, times the pixel ratio the room is drawn at. */
export const SHARPEST = 24;
const STEPS = [8, 10, 12, 16, 20, SHARPEST] as const;

/** The step at or over `px` device pixels a unit: halves up to 6, wider after. 0 when `px` cannot be read. */
export function sharpStep(px: number): number {
  if (!(px > 0)) return 0;
  if (px <= 6) return Math.max(1, Math.ceil(px * 2 - 1e-6) / 2);
  return STEPS.find((step) => px <= step + 1e-6) ?? SHARPEST;
}
/** The same, held down so a `w` by `h` picture stays within `most` pixels. */
export const sharpScale = (px: number, w: number, h: number, most: number): number =>
  Math.min(sharpStep(px), Math.max(1, Math.floor(Math.sqrt(most / Math.max(1, w * h)) * 4) / 4));

type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
type Tile = { image: HTMLCanvasElement; seen: number };

const TILE = 512;
/** All tiles together, in pixels: a full dense screen twice over. */
const MOST = 14_000_000;
/** Painting tiles takes at most this much of a frame; the softer whole picture shows until they are all there. */
const FRAME_MS = 5;
/** A tile not drawn for this many frames (5 to 10 seconds) is freed: zoomed out, or walked away. */
export const IDLE_FRAMES = 300;
const tiles = new Map<string, Tile>();
let held = 0;
let frame = 0;
let spent = 0;
const drop = (key: string, tile: Tile) => {
  held -= tile.image.width * tile.image.height;
  releaseCanvas(tile.image);
  tiles.delete(key);
};
/** Frees every tile (a GPU reset, or the room was left). */
export function sharpClear(): void {
  for (const [key, tile] of tiles) drop(key, tile);
}
onCanvasReset(sharpClear);
/** A new frame of the room begins (lobby-draw.ts). Tiles nobody looked at for a while go. */
export function sharpFrame(): void {
  frame += 1;
  spent = 0;
  // Used last is at the end of the map, so the first one still in use ends the search.
  for (const [key, tile] of tiles) {
    if (frame - tile.seen <= IDLE_FRAMES) break;
    drop(key, tile);
  }
}
export const sharpHeld = (): number => held;

/**
 * Draws what can be seen of the picture `key`, which fills `box` in the units of `ctx`, at exactly
 * the step it is shown at, from tiles painted by `paint` (its canvas is already in those units;
 * `view` is the part wanted). False, with nothing drawn, while tiles are still missing: the caller
 * draws its whole, softer picture instead.
 */
export function sharpPart(ctx: Ctx, key: string, box: Box, paint: (g: Ctx, scale: number, view: Box) => void): boolean {
  const m = ctx.getTransform?.();
  const { width, height } = ctx.canvas ?? {};
  if (!m || !width || !height || typeof document === "undefined") return false;
  const det = m.a * m.d - m.b * m.c;
  const scale = sharpStep(Math.hypot(m.a, m.b));
  if (scale === 0 || Math.abs(det) < 1e-9) return false;
  // The canvas's corners, back in the picture's units.
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const px of [0, width])
    for (const py of [0, height]) {
      const x = ((px - m.e) * m.d - (py - m.f) * m.c) / det;
      const y = ((py - m.f) * m.a - (px - m.e) * m.b) / det;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const unit = TILE / scale;
  const cols = Math.ceil(box.w / unit);
  const rows = Math.ceil(box.h / unit);
  const i0 = Math.max(0, Math.floor((x0 - box.x) / unit));
  const i1 = Math.min(cols - 1, Math.floor((x1 - box.x) / unit));
  const j0 = Math.max(0, Math.floor((y0 - box.y) / unit));
  const j1 = Math.min(rows - 1, Math.floor((y1 - box.y) / unit));
  // Nothing of it is on screen.
  if (i1 < i0 || j1 < j0) return true;
  const need: { tile: Tile; x: number; y: number; w: number; h: number }[] = [];
  let missing = false;
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      // A pixel more all round than its share, so neighbours meet without a hairline.
      const x = box.x + i * unit - 1 / scale;
      const y = box.y + j * unit - 1 / scale;
      const w = Math.min(TILE + 2, Math.ceil((box.x + box.w - x) * scale) + 1);
      const h = Math.min(TILE + 2, Math.ceil((box.y + box.h - y) * scale) + 1);
      const id = `${key}@${scale}:${i},${j}`;
      let tile = tiles.get(id);
      if (!tile) {
        if (missing || spent > FRAME_MS) {
          missing = true;
          continue;
        }
        const began = performance.now();
        const image = document.createElement("canvas");
        image.width = w;
        image.height = h;
        const g = image.getContext("2d");
        if (!g) return false;
        g.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
        paint(g, scale, { x, y, w: w / scale, h: h / scale });
        spent += performance.now() - began;
        tile = { image, seen: frame };
        tiles.set(id, tile);
        held += w * h;
        if (held > MOST) for (const [k, t] of tiles) if (held > MOST && t.seen < frame - 1) drop(k, t);
      } else {
        // Used last: at the end of the map, so the front is what to drop first.
        tiles.delete(id);
        tiles.set(id, tile);
      }
      tile.seen = frame;
      need.push({ tile, x, y, w: w / scale, h: h / scale });
    }
  if (missing) return false;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  for (const { tile, x, y, w, h } of need) ctx.drawImage(tile.image, x, y, w, h);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}
