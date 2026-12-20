/**
 * The grid engine behind every widget board (Plaza Home and the Standby display). Pure geometry:
 * it knows tiles as rectangles with an id and nothing about widgets.
 *
 * A board is a grid of `cols` columns and at most `rows` rows. With `gravity` (Home) tiles float
 * up so the board never has holes; without it (a display, which fills a screen) tiles stay where
 * they were put and empty cells are allowed.
 */

export type Rect = { x: number; y: number; w: number; h: number };
export type Placed = Rect & { id: string };
export type GridBounds = { cols: number; rows: number; gravity: boolean };

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const inside = (r: Rect, bounds: GridBounds): boolean =>
  r.x >= 0 && r.y >= 0 && r.x + r.w <= bounds.cols && r.y + r.h <= bounds.rows;

/** Top to bottom, then left to right: the order a phone shows tiles in, and the order keyboard focus takes. */
export function readingOrder<T extends Placed>(tiles: readonly T[]): T[] {
  return [...tiles].sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
}

/** Rows the tiles use. */
export const usedRows = (tiles: readonly Rect[]): number => tiles.reduce((rows, t) => Math.max(rows, t.y + t.h), 0);

/** Every tile moved up as far as it goes, in reading order. */
export function compact<T extends Placed>(tiles: readonly T[]): T[] {
  const placed: T[] = [];
  for (const tile of readingOrder(tiles)) {
    let y = tile.y;
    while (y > 0 && !placed.some((p) => overlaps(p, { ...tile, y: y - 1 }))) y--;
    placed.push({ ...tile, y });
  }
  return placed;
}

/**
 * Put tile `id` at `rect`, clamped into the columns. A tile it lands on first tries the space the
 * moving tile left (so dragging onto a neighbour swaps them), then moves down. Returns null when
 * that pushes anything past the last row: the move is refused and the board stays as it was.
 */
export function place<T extends Placed>(tiles: readonly T[], id: string, rect: Rect, bounds: GridBounds): T[] | null {
  return settle(tiles, id, rect, bounds, true);
}

/**
 * Put tile `id` at `rect` and push every tile it lands on straight down (and what those land on,
 * and so on), without trying to swap. Tiles nothing lands on stay where they are.
 */
export function pushDown<T extends Placed>(
  tiles: readonly T[],
  id: string,
  rect: Rect,
  bounds: GridBounds,
): T[] | null {
  return settle(tiles, id, rect, bounds, false);
}

/** How many tiles other than `except` sit somewhere else in `after` than in `before`, and how far they went in cells. */
export function displacement(
  before: readonly Placed[],
  after: readonly Placed[],
  except: string,
): { tiles: number; cells: number } {
  const was = new Map(before.map((t) => [t.id, t]));
  let tiles = 0;
  let cells = 0;
  for (const t of after) {
    const old = was.get(t.id);
    if (t.id === except || !old) continue;
    const moved = Math.abs(t.x - old.x) + Math.abs(t.y - old.y) + Math.abs(t.w - old.w) + Math.abs(t.h - old.h);
    if (moved > 0) {
      tiles++;
      cells += moved;
    }
  }
  return { tiles, cells };
}

/**
 * The drop a person means: tile `id` at `rect` with the fewest other tiles moved. Candidates are a
 * swap (the tile it lands on takes the place it left: `place`) and an insert that pushes what it
 * lands on down (`pushDown`). Fewest tiles moved wins, then the fewest cells travelled, then the
 * swap. With gravity both are compacted, so the board never has a hole. Never overlaps; null when
 * neither fits the bounds.
 */
export function placeBest<T extends Placed>(
  tiles: readonly T[],
  id: string,
  rect: Rect,
  bounds: GridBounds,
): T[] | null {
  let best: { tiles: T[]; score: [number, number] } | null = null;
  for (const next of [place(tiles, id, rect, bounds), pushDown(tiles, id, rect, bounds)]) {
    if (!next) continue;
    const moved = displacement(tiles, next, id);
    const score: [number, number] = [moved.tiles, moved.cells];
    if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1]))
      best = { tiles: next, score };
  }
  return best?.tiles ?? null;
}

function settle<T extends Placed>(
  tiles: readonly T[],
  id: string,
  rect: Rect,
  bounds: GridBounds,
  swapFirst: boolean,
): T[] | null {
  const moving = tiles.find((t) => t.id === id);
  if (!moving) return null;
  const w = Math.min(Math.max(1, rect.w), bounds.cols);
  const h = Math.max(1, rect.h);
  const target = { x: Math.min(Math.max(0, rect.x), bounds.cols - w), y: Math.max(0, rect.y), w, h };
  const dx = target.x - moving.x;
  const dy = target.y - moving.y;

  const settled: T[] = [{ ...moving, ...target }];
  const free = (r: Rect) => inside(r, bounds) && !settled.some((s) => overlaps(s, r));
  for (const tile of readingOrder(tiles.filter((t) => t.id !== id))) {
    if (free(tile)) {
      settled.push(tile);
      continue;
    }
    const hits = swapFirst && overlaps(tile, target);
    const candidates: Rect[] = hits
      ? [
          { ...tile, x: tile.x - dx, y: tile.y - dy },
          { ...tile, x: moving.x, y: moving.y },
          { ...tile, x: tile.x - dx },
          { ...tile, y: tile.y - dy },
        ]
      : [];
    const swap = candidates.find(free);
    if (swap) {
      settled.push({ ...tile, x: swap.x, y: swap.y });
      continue;
    }
    let y = tile.y;
    while (y + tile.h <= bounds.rows && !free({ ...tile, y })) y++;
    if (y + tile.h > bounds.rows) return null;
    settled.push({ ...tile, y });
  }
  if (settled.some((t) => !inside(t, bounds))) return null;
  return bounds.gravity ? compact(settled) : settled;
}

/** The first free slot for a `w`×`h` tile in reading order, or null when the board is full. */
export function freeSlot(
  tiles: readonly Rect[],
  w: number,
  h: number,
  bounds: GridBounds,
): { x: number; y: number } | null {
  for (let y = 0; y + h <= bounds.rows; y++) {
    for (let x = 0; x + w <= bounds.cols; x++) {
      const r = { x, y, w, h };
      if (!tiles.some((t) => overlaps(t, r))) return { x, y };
    }
  }
  return null;
}

/**
 * Tiles laid out in the given order on a grid `cols` wide: each tile as wide as fits, in the first
 * free slot that doesn't come before the previous tile, so the order holds.
 */
export function pack<T extends Placed>(ordered: readonly T[], cols: number): T[] {
  const placed: T[] = [];
  let from = { x: 0, y: 0 };
  for (const tile of ordered) {
    const w = Math.min(tile.w, cols);
    let spot = { ...from };
    while (placed.some((p) => overlaps(p, { x: spot.x, y: spot.y, w, h: tile.h })) || spot.x + w > cols) {
      spot = spot.x + 1 + w > cols ? { x: 0, y: spot.y + 1 } : { x: spot.x + 1, y: spot.y };
    }
    placed.push({ ...tile, x: spot.x, w, y: spot.y });
    from = spot;
  }
  return placed;
}

/**
 * Tiles in reading order, each in the first free slot from the top, as CSS `grid-auto-flow: dense`
 * does: a later small tile fills a hole an earlier one left. Sizes are kept, and a layout with no
 * empty cell before its last tile comes back unchanged.
 */
export function packDense<T extends Placed>(tiles: readonly T[], cols: number): T[] {
  const placed: T[] = [];
  for (const tile of readingOrder(tiles)) {
    const w = Math.min(tile.w, cols);
    const spot = freeSlot(placed, w, tile.h, { cols, rows: Number.MAX_SAFE_INTEGER, gravity: true })!;
    placed.push({ ...tile, ...spot, w });
  }
  return placed;
}

/**
 * The same tiles on a narrower grid (a phone): in reading order, each no wider than the grid, and
 * packed densely so a tile that only fits on the next row leaves no hole a later small tile could fill.
 */
export const reflow = <T extends Placed>(tiles: readonly T[], cols: number): T[] => packDense(tiles, cols);

/**
 * "Tidy": the tiles packed with no hole before the last one, sizes kept. First CSS-dense packing in
 * reading order (`packDense`), so the order people set mostly holds; when that runs past a fixed
 * grid's last row, the biggest tiles go first (first fit decreasing), which fits more. Null when
 * neither fits `bounds`. A board that is already packed comes back unchanged.
 */
export function tidy<T extends Placed>(tiles: readonly T[], bounds: GridBounds): T[] | null {
  const dense = packDense(tiles, bounds.cols);
  if (usedRows(dense) <= bounds.rows) return dense;
  const placed: T[] = [];
  const biggestFirst = readingOrder(tiles).sort((a, b) => b.w * b.h - a.w * a.h);
  for (const tile of biggestFirst) {
    const w = Math.min(tile.w, bounds.cols);
    const spot = freeSlot(placed, w, tile.h, bounds);
    if (!spot) return null;
    placed.push({ ...tile, ...spot, w });
  }
  return readingOrder(placed);
}

/**
 * How a tile of `w` by `h` cells lays out its content. Renderers and CSS switch on this, so any
 * size in a widget's range gets a layout, not just the sizes a designer drew.
 *
 * - `compact`: 1x1, one number and a line.
 * - `wide`: one row, two or more columns: items side by side.
 * - `tall`: one column, two or more rows: items stacked.
 * - `large`: two or more each way: the full view.
 */
export type SizeClass = "compact" | "wide" | "tall" | "large";

export function sizeClass(w: number, h: number): SizeClass {
  if (w <= 1 && h <= 1) return "compact";
  if (h <= 1) return "wide";
  if (w <= 1) return "tall";
  return "large";
}

type Size = { w: number; h: number };
const distance = (a: Size, b: Size) => Math.abs(a.w - b.w) + Math.abs(a.h - b.h);

/** The allowed size closest to `want`; a tie goes to the earlier entry. */
export function nearestSize<S extends Size>(sizes: readonly S[], want: Size): S {
  return sizes.reduce((best, size) => (distance(size, want) < distance(best, want) ? size : best));
}

export type Direction = "left" | "right" | "up" | "down";

/** The next allowed size one step wider, narrower, taller or shorter than `current`; null when there is none. */
export function stepSize<S extends Size>(sizes: readonly S[], current: Size, direction: Direction): S | null {
  const ahead = sizes.filter((s) =>
    direction === "right"
      ? s.w > current.w
      : direction === "left"
        ? s.w < current.w
        : direction === "down"
          ? s.h > current.h
          : s.h < current.h,
  );
  return ahead.length === 0 ? null : nearestSize(ahead, current);
}
