import {
  compact,
  freeSlot,
  HOME_GRID,
  nearestSize,
  overlaps,
  pack,
  place,
  placeBest,
  readingOrder,
  reflow,
  sizeOf,
  stepSize,
  usedRows,
  WIDGETS,
  type Direction,
  type GridBounds,
  type LayoutTile,
  type WidgetDef,
  type WidgetKey,
} from "@plaza/contracts";

export const HOME_BOUNDS: GridBounds = { cols: HOME_GRID.cols, rows: HOME_GRID.rows, gravity: true };
export const displayBounds = (grid: { cols: number; rows: number }): GridBounds => ({ ...grid, gravity: false });

/**
 * Every edit a board can make. `move` is in the coordinates of the grid on screen: on a phone the
 * reflowed one, so the move becomes a reorder.
 */
export type BoardOp =
  | { kind: "move"; id: string; x: number; y: number }
  | { kind: "resize"; id: string; w: number; h: number }
  | { kind: "nudge"; id: string; direction: Direction }
  | { kind: "step"; id: string; direction: Direction }
  | { kind: "remove"; id: string };

const STEP: Record<Direction, { dx: number; dy: number }> = {
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
};

/** The widget's allowed sizes that fit `cols`. */
export function sizesFor(widget: WidgetKey, cols: number) {
  const def: WidgetDef = WIDGETS[widget];
  return def.sizes.map(sizeOf).filter((size) => size.w <= cols);
}

/** A new tile id that no tile on the board has. */
export function newTileId(widget: WidgetKey, tiles: readonly LayoutTile[]): string {
  const taken = new Set(tiles.map((t) => t.id));
  if (!taken.has(widget)) return widget;
  let n = 2;
  while (taken.has(`${widget}-${n}`)) n++;
  return `${widget}-${n}`;
}

/** The widget at its default size in the first free slot, or null when no slot fits it. */
export function addWidget(
  tiles: readonly LayoutTile[],
  widget: WidgetKey,
  bounds: GridBounds,
  at?: { x: number; y: number },
): LayoutTile[] | null {
  const sizes = sizesFor(widget, bounds.cols);
  if (sizes.length === 0) return null;
  const preferred = sizeOf(WIDGETS[widget].defaultSize as never);
  const candidates = [nearestSize(sizes, preferred), ...[...sizes].sort((a, b) => a.w * a.h - b.w * b.h)];
  const fitsAt = (spot: { x: number; y: number }, size: { w: number; h: number }) =>
    spot.x + size.w <= bounds.cols &&
    spot.y + size.h <= bounds.rows &&
    !tiles.some((t) => overlaps(t, { ...spot, ...size }));
  for (const size of candidates) {
    const slot = at ? (fitsAt(at, size) ? at : null) : freeSlot(tiles, size.w, size.h, bounds);
    if (slot) {
      const tile: LayoutTile = { id: newTileId(widget, tiles), widget, ...slot, ...size, options: {} };
      return bounds.gravity ? compact([...tiles, tile]) : [...tiles, tile];
    }
  }
  return null;
}

/** Every tile of a widget taken off the board. */
export function removeWidget(tiles: readonly LayoutTile[], widget: WidgetKey, bounds: GridBounds): LayoutTile[] {
  const kept = tiles.filter((t) => t.widget !== widget);
  return bounds.gravity ? compact(kept) : kept;
}

/** Apply one edit on a free grid (a desktop Home, a display). Null when the grid can't take it. */
export function applyOp(tiles: readonly LayoutTile[], op: BoardOp, bounds: GridBounds): LayoutTile[] | null {
  if (op.kind === "remove") {
    const kept = tiles.filter((t) => t.id !== op.id);
    return bounds.gravity ? compact(kept) : kept;
  }
  const tile = tiles.find((t) => t.id === op.id);
  if (!tile) return null;
  switch (op.kind) {
    case "move": {
      const moved = placeBest(tiles, op.id, { ...tile, x: op.x, y: op.y }, bounds);
      const landed = moved?.find((t) => t.id === op.id);
      if (!bounds.gravity || (landed && (landed.x !== tile.x || landed.y !== tile.y))) return moved;
      // Gravity floated the tile straight back into the hole it left: take the place of the tile it was dropped on instead.
      const target = tiles.find(
        (t) => t.id !== op.id && op.x >= t.x && op.x < t.x + t.w && op.y >= t.y && op.y < t.y + t.h,
      );
      return target
        ? moveInOrder(
            tiles,
            op.id,
            readingOrder(tiles).findIndex((t) => t.id === target.id),
            bounds,
          )
        : null;
    }
    case "nudge": {
      const { dx, dy } = STEP[op.direction];
      // With gravity a tile can't sit below a gap, so "down" means "past the tile below".
      if (bounds.gravity && dy !== 0) return reorder(tiles, op.id, dy, bounds);
      return placeBest(tiles, op.id, { ...tile, x: tile.x + dx, y: tile.y + dy }, bounds);
    }
    case "resize": {
      // A drag halfway between two sizes goes to the one in the direction it was dragged.
      const want = { w: op.w, h: op.h };
      const away = (size: { w: number; h: number }) => Math.abs(size.w - tile.w) + Math.abs(size.h - tile.h);
      const size = sizesFor(tile.widget, bounds.cols).reduce((best, next) => {
        const a = Math.abs(next.w - want.w) + Math.abs(next.h - want.h);
        const b = Math.abs(best.w - want.w) + Math.abs(best.h - want.h);
        return a < b || (a === b && away(next) > away(best)) ? next : best;
      });
      if (size.w === tile.w && size.h === tile.h) return null;
      return placeBest(tiles, op.id, { ...tile, ...size }, bounds);
    }
    case "step": {
      const size = stepSize(sizesFor(tile.widget, bounds.cols), tile, op.direction);
      return size ? placeBest(tiles, op.id, { ...tile, ...size }, bounds) : null;
    }
  }
}

/** Swap a tile with the one `by` places after it in reading order (negative: before). */
function reorder(tiles: readonly LayoutTile[], id: string, by: number, bounds: GridBounds): LayoutTile[] | null {
  const order = readingOrder(tiles);
  const index = order.findIndex((t) => t.id === id);
  const other = order[index + by];
  if (!other) return null;
  const tile = order[index]!;
  return place(tiles, id, { ...tile, x: other.x, y: other.y }, bounds);
}

/** The tiles in reading order with `id` moved to `index`, packed back onto the full grid. */
function moveInOrder(tiles: readonly LayoutTile[], id: string, index: number, bounds: GridBounds): LayoutTile[] | null {
  const order = readingOrder(tiles);
  const from = order.findIndex((t) => t.id === id);
  if (from < 0 || index < 0 || index >= order.length || index === from) return null;
  const [tile] = order.splice(from, 1);
  order.splice(index, 0, tile!);
  const packed = pack(order, bounds.cols);
  return usedRows(packed) <= bounds.rows ? packed : null;
}

/**
 * Apply one edit made on a phone, where the grid on screen is the desktop layout reflowed to
 * `cols` columns. Moving onto a tile, or past the end, reorders: the desktop layout is packed
 * again in the new order, so both show the same order. Width can't change on a phone; height can.
 */
export function applyPhoneOp(
  tiles: readonly LayoutTile[],
  op: BoardOp,
  bounds: GridBounds,
  cols: number,
): LayoutTile[] | null {
  const tile = tiles.find((t) => t.id === op.id);
  if (!tile) return null;
  const order = readingOrder(tiles);
  const index = order.findIndex((t) => t.id === op.id);
  switch (op.kind) {
    case "remove":
      return applyOp(tiles, op, bounds);
    case "nudge":
      return moveInOrder(tiles, op.id, index + (op.direction === "up" || op.direction === "left" ? -1 : 1), bounds);
    case "move": {
      const view = reflow(tiles, cols);
      const target = view.find(
        (t) => t.id !== op.id && op.x >= t.x && op.x < t.x + t.w && op.y >= t.y && op.y < t.y + t.h,
      );
      if (target)
        return moveInOrder(
          tiles,
          op.id,
          order.findIndex((t) => t.id === target.id),
          bounds,
        );
      if (op.y >= usedRows(view)) return moveInOrder(tiles, op.id, order.length - 1, bounds);
      return null;
    }
    case "resize":
    case "step": {
      const want =
        op.kind === "resize" ? op.h : tile.h + (op.direction === "down" ? 1 : op.direction === "up" ? -1 : 0);
      const sizes = sizesFor(tile.widget, bounds.cols).filter((s) => s.h === want);
      if (sizes.length === 0) return null;
      const size = nearestSize(sizes, tile);
      return placeBest(tiles, op.id, { ...tile, ...size }, bounds);
    }
  }
}

/** Heights a tile can take on a phone, for the S/M/L buttons. */
export function heightsFor(widget: WidgetKey, cols: number): number[] {
  return [...new Set(sizesFor(widget, cols).map((s) => s.h))].sort((a, b) => a - b);
}
