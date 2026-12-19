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
    const hits = overlaps(tile, target);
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

/** The same tiles on a narrower grid (a phone), in reading order. */
export const reflow = <T extends Placed>(tiles: readonly T[], cols: number): T[] => pack(readingOrder(tiles), cols);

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
