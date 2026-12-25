import type { LobbyRoomDef } from "@plaza/contracts";
import { canvasEpoch, canvasUsable, releaseCanvas, watchCanvas } from "./canvas-reset";
import { reportOnce } from "./draw-guard";
import { canvasSize, type PartBox, type RoomRecord } from "./room-art";
import type { Weather } from "./sky";

/**
 * The room up close. The whole-room layer (room-layer.ts) has a size cap, so past some zoom it is
 * stretched. From there this paints the part on screen again, at exactly the display scale, in
 * square tiles on a grid fixed to the room's picture: a tile's edge is a whole device pixel of that
 * picture, so tiles meet without a seam and land exactly where the layer under them shows the same.
 *
 * - The room is written down once per zoom and light (room-list.ts), in a frame of its own; a tile
 *   then repeats only the steps that reach it.
 * - One tile a frame, the ones nearest the middle of the view first, then those the view is moving
 *   towards, so walking finds them ready. Until a tile is there the layer under it shows, a little soft.
 * - A new zoom starts a new set once it has settled; the old one stays up, scaled, until then.
 * - Another light (dusk, the sun outdoors) repaints tiles one by one in place. Another theme drops
 *   them: half a room in other colours would look broken.
 * - Never more pixels than `tileBudget`: the tile seen longest ago goes first, none in view.
 * - A tile that fails to paint is tried again later, and the layer shows meanwhile; a GPU reset
 *   drops them all.
 */

export const TILE = 512;
/** Tiles start where the layer would be stretched by more than this. */
const SOFT = 1.01;

type Tile = { image: HTMLCanvasElement; i: number; j: number; w: number; h: number; light: string; seen: number };
/** A tile set: all of one scale. */
type Sheet = { scale: number; tiles: Map<number, Tile> };
/** The view in device pixels of the room's picture at the display scale. */
export type DetailView = { k: number; x: number; y: number; w: number; h: number };
/** One copy: a canvas and where it goes, in whole device pixels from the room's corner. */
export type DetailCopy = { image: CanvasImageSource; x: number; y: number; w: number; h: number; exact: boolean };
export type DetailFrame = { copies: readonly DetailCopy[]; covers: boolean };

/** `record` writes the room down for a scale and a light, once; `part` paints a part of it from that. */
export type DetailPainter<R> = {
  record: (scale: number, at: number, weather: Weather | undefined) => R;
  part: (record: R, scale: number, part: PartBox) => HTMLCanvasElement;
};

/** The most pixels the tiles may hold for a view of `w` by `h`: all it can touch, and a row and a column ahead of it. */
export const tileBudget = (w: number, h: number): number =>
  (Math.ceil(w / TILE) + 2) * (Math.ceil(h / TILE) + 2) * TILE * TILE;

/** `eager`: every tile in view at once (a picture being saved). `settleMs`: how long a zoom must hold still. */
export type DetailOptions = { settleMs: number; eager?: boolean };

const keyOf = (i: number, j: number) => j * 4096 + i;
const NONE: DetailFrame = { copies: [], covers: false };

export class RoomDetail<R = RoomRecord> {
  private sheet: Sheet | null = null;
  /** The last zoom's tiles, shown scaled until the new ones cover the view. */
  private old: Sheet | null = null;
  private epoch = -1;
  private theme = "";
  private pending: { scale: number; since: number } | null = null;
  private retryAt = -Infinity;
  private failures = 0;
  private frames = 0;
  private last: { x: number; y: number } | null = null;
  /** Which way the view last moved, -1, 0 or 1 each way. */
  private way = { x: 0, y: 0 };
  /** How many tiles were painted, for tests and the bench, and what the last one took. */
  builds = 0;
  lastBuildMs = 0;

  private readonly room: LobbyRoomDef;
  private readonly paint: DetailPainter<R>;
  private record: { of: R; key: string } | null = null;
  private readonly options: DetailOptions;

  constructor(room: LobbyRoomDef, paint: DetailPainter<R>, options: DetailOptions) {
    this.room = room;
    this.paint = paint;
    this.options = options;
  }

  /** Pixels held now. */
  get pixels(): number {
    let n = 0;
    for (const sheet of [this.sheet, this.old]) if (sheet) for (const t of sheet.tiles.values()) n += t.w * t.h;
    return n;
  }

  /** What to draw over the layer, whose own scale is `under`, for this view. */
  frame(view: DetailView, under: number, light: string, theme: string, now: number, weather?: Weather): DetailFrame {
    this.frames += 1;
    if (this.epoch !== canvasEpoch() || theme !== this.theme) {
      this.dispose();
      this.epoch = canvasEpoch();
      this.theme = theme;
    }
    if (view.k <= under * SOFT) {
      this.dispose();
      return NONE;
    }
    if (this.last && (view.x !== this.last.x || view.y !== this.last.y))
      this.way = { x: Math.sign(view.x - this.last.x), y: Math.sign(view.y - this.last.y) };
    this.last = { x: view.x, y: view.y };
    this.settle(view.k, now);
    const { sheet } = this;
    if (sheet && same(sheet.scale, view.k)) this.fill(sheet, view, light, now, weather);
    return this.copies(view);
  }

  private settle(k: number, now: number) {
    if (this.sheet && same(this.sheet.scale, k)) {
      this.pending = null;
      return;
    }
    // The first set starts at once: the room was entered, or a zoom crossed the layer's cap.
    if (!this.pending || !same(this.pending.scale, k)) this.pending = { scale: k, since: now };
    if (!this.options.eager && now - this.pending.since < this.options.settleMs) return;
    if (this.old) free(this.old);
    this.old = this.sheet;
    this.sheet = { scale: k, tiles: new Map() };
    this.pending = null;
  }

  /** Paints the missing tile nearest the middle of the view, or with none missing the next one on its way. */
  private fill(sheet: Sheet, view: DetailView, light: string, now: number, weather: Weather | undefined) {
    const size = canvasSize(this.room, sheet.scale);
    const cols = Math.ceil(size.width / TILE);
    const rows = Math.ceil(size.height / TILE);
    const at = range(view, cols, rows);
    const cx = view.x + view.w / 2;
    const cy = view.y + view.h / 2;
    const budget = tileBudget(view.w, view.h);
    const limit = this.options.eager ? Infinity : 1;
    for (let n = 0; n < limit && now >= this.retryAt; n++) {
      let best: { i: number; j: number } | null = null;
      let score = Infinity;
      let missing = false;
      const way = this.options.eager ? { x: 0, y: 0 } : this.way;
      for (let j = Math.max(0, at.j0 + Math.min(0, way.y)); j <= Math.min(rows - 1, at.j1 + Math.max(0, way.y)); j++)
        for (
          let i = Math.max(0, at.i0 + Math.min(0, way.x));
          i <= Math.min(cols - 1, at.i1 + Math.max(0, way.x));
          i++
        ) {
          const tile = sheet.tiles.get(keyOf(i, j));
          const inside = i >= at.i0 && i <= at.i1 && j >= at.j0 && j <= at.j1;
          if (tile) tile.seen = this.frames + (inside ? 1 : 0);
          if (tile?.light === light) continue;
          if (inside && !tile) missing = true;
          // In view and missing, then what comes next, then what only has older light on it.
          const far = Math.hypot((i + 0.5) * TILE - cx, (j + 0.5) * TILE - cy);
          const s = far + (inside ? 0 : 1e6) + (tile ? 2e6 : 0);
          if (s < score) {
            score = s;
            best = { i, j };
          }
        }
      // The view is sharp: the last zoom's tiles have done their work.
      if (!missing && this.old) {
        free(this.old);
        this.old = null;
      }
      if (!best) return;
      const { i, j } = best;
      const key = `${sheet.scale}|${light}`;
      if (this.record?.key !== key) {
        this.record = null;
        try {
          this.record = { of: this.paint.record(sheet.scale, now, weather), key };
        } catch (error) {
          reportOnce("room detail record", error);
          this.failed(now);
          return;
        }
        if (!this.options.eager) return;
      }
      const part = { x: i * TILE, y: j * TILE, w: 0, h: 0 };
      part.w = Math.min(TILE, size.width - part.x);
      part.h = Math.min(TILE, size.height - part.y);
      const inside = i >= at.i0 && i <= at.i1 && j >= at.j0 && j <= at.j1;
      const need = sheet.tiles.has(keyOf(i, j)) ? 0 : part.w * part.h;
      if (!this.makeRoom(sheet, need, budget, inside)) return;
      this.build(sheet, i, j, part, light, now);
    }
  }

  /** Makes room for `need` pixels within `budget`; false when only tiles in use are left and this one can wait. */
  private makeRoom(sheet: Sheet, need: number, budget: number, must: boolean): boolean {
    let held = this.pixels;
    if (held + need > budget && this.old) {
      // The last zoom's tiles go before any of this one's.
      free(this.old);
      this.old = null;
      held = this.pixels;
    }
    while (held + need > budget) {
      let last: Tile | null = null;
      for (const t of sheet.tiles.values())
        if (t.seen < this.frames + (must ? 1 : 0) && (!last || t.seen < last.seen)) last = t;
      if (!last) return must;
      sheet.tiles.delete(keyOf(last.i, last.j));
      held -= last.w * last.h;
      releaseCanvas(last.image);
    }
    return true;
  }

  private build(sheet: Sheet, i: number, j: number, part: PartBox, light: string, now: number) {
    const started = typeof performance === "undefined" ? 0 : performance.now();
    let image: HTMLCanvasElement | null = null;
    try {
      if (this.record) image = this.paint.part(this.record.of, sheet.scale, part);
    } catch (error) {
      reportOnce("room detail paint", error);
    }
    if (!image || !canvasUsable(image) || image.width !== part.w || image.height !== part.h) {
      releaseCanvas(image);
      this.failed(now);
      return;
    }
    this.failures = 0;
    const key = keyOf(i, j);
    const was = sheet.tiles.get(key);
    if (was) releaseCanvas(was.image);
    sheet.tiles.set(key, { image: watchCanvas(image), i, j, w: part.w, h: part.h, light, seen: this.frames });
    this.builds += 1;
    this.lastBuildMs = typeof performance === "undefined" ? 0 : performance.now() - started;
  }

  private failed(now: number) {
    this.failures += 1;
    this.retryAt = now + Math.min(8_000, 250 * 2 ** (this.failures - 1));
  }

  private copies(view: DetailView): DetailFrame {
    const out: DetailCopy[] = [];
    let covers = false;
    for (const sheet of [this.old, this.sheet]) {
      if (!sheet) continue;
      const exact = same(sheet.scale, view.k);
      const f = exact ? 1 : view.k / sheet.scale;
      let area = 0;
      for (const t of sheet.tiles.values()) {
        // Both edges rounded, so scaled tiles still meet on a whole pixel.
        const x = Math.round(t.i * TILE * f);
        const y = Math.round(t.j * TILE * f);
        const x1 = Math.round((t.i * TILE + t.w) * f);
        const y1 = Math.round((t.j * TILE + t.h) * f);
        const wide = Math.min(x1, view.x + view.w) - Math.max(x, view.x);
        const high = Math.min(y1, view.y + view.h) - Math.max(y, view.y);
        if (wide <= 0 || high <= 0) continue;
        area += wide * high;
        out.push({ image: t.image, x, y, w: x1 - x, h: y1 - y, exact });
      }
      if (area >= view.w * view.h) covers = true;
    }
    return { copies: out, covers };
  }

  /** Frees every tile (the room was left, or the layer is sharp enough by itself). */
  dispose(): void {
    if (this.sheet) free(this.sheet);
    if (this.old) free(this.old);
    this.sheet = this.old = this.pending = this.record = this.last = null;
    this.failures = 0;
    this.retryAt = -Infinity;
  }
}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(a, b);
const free = (sheet: Sheet) => {
  for (const t of sheet.tiles.values()) releaseCanvas(t.image);
  sheet.tiles.clear();
};
/** The tiles a view touches. */
export function range(view: Pick<DetailView, "x" | "y" | "w" | "h">, cols: number, rows: number) {
  const clamp = (v: number, most: number) => Math.min(most, Math.max(0, v));
  return {
    i0: clamp(Math.floor(view.x / TILE), cols - 1),
    i1: clamp(Math.ceil((view.x + view.w) / TILE) - 1, cols - 1),
    j0: clamp(Math.floor(view.y / TILE), rows - 1),
    j1: clamp(Math.ceil((view.y + view.h) / TILE) - 1, rows - 1),
  };
}
