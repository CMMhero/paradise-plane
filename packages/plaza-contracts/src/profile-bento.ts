import { packDense } from "./board.ts";

/**
 * The profile page's sections as a bento of widgets: a grid of `cols` equal columns and rows of
 * one least height (`BENTO_ROW_REM`), each card spanning whole cells, `w` columns across and `h`
 * rows down. Built on the widget boards' grid engine (`packDense` in `board.ts`), so a profile
 * packs like Home does: in the owner's order, a later small card fills a hole an earlier wide one
 * left. Then the holes that are left are filled by growing the cards beside them (`fillHoles`), so
 * a page never shows an empty cell.
 *
 * Both renderers (the public HTML page and the card inside Space) place cards from this, at each of
 * `BENTO_COLUMNS`, and switch between the three with container queries. No script needed. A card
 * whose content is taller than its cells scrolls inside the card; it never spills out.
 *
 * `arrangeBento` is the editor's "Auto arrange": it picks sizes within each card's range so every
 * row of the 4-column grid is full without moving any card.
 */

/** Columns at each breakpoint: wide, medium, phone. */
export const BENTO_COLUMNS = [4, 2, 1] as const;
export type BentoCols = (typeof BENTO_COLUMNS)[number];

/** Container width (rem) from which the 4- and 2-column grids apply; below the second, one column. */
export const BENTO_BREAKPOINTS_REM = { 4: 40, 2: 24 } as const;

/**
 * The least height of one bento row (rem). A card `h` rows tall is at least `h` of these plus the gaps between them,
 * and its rows grow with what is in it. Low enough that a short card (a wide stat tile) is not left half empty.
 */
export const BENTO_ROW_REM = 5;

/** The most rows a card may span. Stored `h` is validated against this. */
export const BENTO_ROWS_MAX = 4;

type Range = { min: number; max: number; initial: number };

/**
 * Sizes a card may take: `min..max` columns of the 4-column grid, and `rows.min..rows.max` rows.
 * `initial` is the size a card has until the owner changes it.
 */
export const SECTION_SPANS = {
  streak: { min: 1, max: 4, initial: 1, rows: { min: 1, max: 2, initial: 1 } },
  xp: { min: 1, max: 4, initial: 1, rows: { min: 1, max: 2, initial: 1 } },
  level: { min: 1, max: 4, initial: 1, rows: { min: 1, max: 2, initial: 1 } },
  cards_owned: { min: 1, max: 4, initial: 1, rows: { min: 1, max: 2, initial: 1 } },
  achievements: { min: 1, max: 4, initial: 2, rows: { min: 1, max: 4, initial: 2 } },
  collection: { min: 1, max: 4, initial: 2, rows: { min: 1, max: 3, initial: 2 } },
  cards: { min: 2, max: 4, initial: 4, rows: { min: 2, max: 4, initial: 3 } },
  trophies: { min: 1, max: 4, initial: 2, rows: { min: 1, max: 4, initial: 2 } },
  recent: { min: 1, max: 4, initial: 2, rows: { min: 1, max: 4, initial: 2 } },
  seasons: { min: 1, max: 4, initial: 2, rows: { min: 1, max: 4, initial: 2 } },
  heatmap: { min: 2, max: 4, initial: 4, rows: { min: 2, max: 3, initial: 2 } },
  about: { min: 1, max: 4, initial: 4, rows: { min: 1, max: 3, initial: 1 } },
  links: { min: 1, max: 4, initial: 4, rows: { min: 1, max: 3, initial: 1 } },
} as const satisfies Record<string, Range & { rows: Range }>;
export type BentoKey = keyof typeof SECTION_SPANS;

const snapInto = ({ min, max, initial }: Range, value: number | null | undefined): number =>
  typeof value !== "number" || !Number.isFinite(value) ? initial : Math.min(max, Math.max(min, Math.round(value)));

/** A card's width snapped into its range; an unknown or missing size is the card's initial width. */
export const snapSpan = (key: BentoKey, w: number | null | undefined): number => snapInto(SECTION_SPANS[key], w);

/** A card's height in rows snapped into its range; missing is the card's initial height. */
export const snapRows = (key: BentoKey, h: number | null | undefined): number => snapInto(SECTION_SPANS[key].rows, h);

export type BentoItem = { key: BentoKey; w?: number | undefined; h?: number | undefined };
export type BentoCell = { key: BentoKey; x: number; y: number; w: number; h: number };

/** Every cell the cards cover, as `x,y` strings. */
const covered = (cells: readonly BentoCell[], skip?: BentoCell): Set<string> => {
  const out = new Set<string>();
  for (const cell of cells) {
    if (cell === skip) continue;
    for (let y = cell.y; y < cell.y + cell.h; y++) for (let x = cell.x; x < cell.x + cell.w; x++) out.add(`${x},${y}`);
  }
  return out;
};

/** Empty cells inside the rows the cards use, row by row. */
export function bentoHoles(cells: readonly BentoCell[], cols: number): { x: number; y: number }[] {
  const taken = covered(cells);
  const rows = cells.reduce((most, cell) => Math.max(most, cell.y + cell.h), 0);
  const holes: { x: number; y: number }[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!taken.has(`${x},${y}`)) holes.push({ x, y });
  return holes;
}

/**
 * Holes filled by growing the cards around them, within each card's range. Rows are cut into bands
 * no card crosses. In a band, cards first grow down into the empty cells under them; a band whose
 * cards then all run its full height is a shelf, and its spare columns go to the narrowest cards
 * (the later one on a tie), so two small cards split a row evenly. Any other band grows a card
 * sideways into the hole beside it. Mutates `cells`.
 */
function fillHoles(cells: BentoCell[], cols: number): void {
  const maxW = (cell: BentoCell) => Math.min(SECTION_SPANS[cell.key].max, cols);
  const maxH = (cell: BentoCell) => SECTION_SPANS[cell.key].rows.max;
  const rows = cells.reduce((most, cell) => Math.max(most, cell.y + cell.h), 0);
  // Band edges: rows no card runs across.
  const edges = [0];
  for (let y = 1; y <= rows; y++) if (!cells.some((cell) => cell.y < y && y < cell.y + cell.h)) edges.push(y);
  for (let band = 0; band + 1 < edges.length; band++) {
    const top = edges[band]!;
    const bottom = edges[band + 1]!;
    const inBand = cells.filter((cell) => cell.y >= top && cell.y < bottom);
    // Down: each card, in reading order, takes the free cells right under it.
    for (const cell of inBand) {
      while (cell.h < maxH(cell) && cell.y + cell.h < bottom) {
        const taken = covered(cells, cell);
        let free = true;
        for (let x = cell.x; x < cell.x + cell.w; x++) if (taken.has(`${x},${cell.y + cell.h}`)) free = false;
        if (!free) break;
        cell.h += 1;
      }
    }
    const shelf = inBand.every((cell) => cell.y === top && cell.y + cell.h === bottom);
    if (shelf) {
      const ordered = [...inBand].sort((a, b) => a.x - b.x);
      let spare = cols - ordered.reduce((sum, cell) => sum + cell.w, 0);
      while (spare > 0) {
        const grow = ordered
          .filter((cell) => cell.w < maxW(cell))
          .reduce<BentoCell | undefined>((best, cell) => (!best || cell.w <= best.w ? cell : best), undefined);
        if (!grow) break;
        grow.w += 1;
        spare -= 1;
      }
      let x = 0;
      for (const cell of ordered) {
        cell.x = x;
        x += cell.w;
      }
      continue;
    }
    // Sideways: a card beside a hole widens into it when the whole column next to it is free.
    let changed = true;
    while (changed) {
      changed = false;
      for (const hole of bentoHoles(cells, cols).filter((spot) => spot.y >= top && spot.y < bottom)) {
        const taken = covered(cells);
        const columnFree = (x: number, cell: BentoCell) => {
          for (let y = cell.y; y < cell.y + cell.h; y++) if (taken.has(`${x},${y}`)) return false;
          return true;
        };
        const left = inBand.find(
          (cell) => cell.x + cell.w === hole.x && cell.y <= hole.y && hole.y < cell.y + cell.h && cell.w < maxW(cell),
        );
        if (left && columnFree(hole.x, left)) {
          left.w += 1;
          changed = true;
          break;
        }
        const right = inBand.find(
          (cell) => cell.x === hole.x + 1 && cell.y <= hole.y && hole.y < cell.y + cell.h && cell.w < maxW(cell),
        );
        if (right && columnFree(hole.x, right)) {
          right.x -= 1;
          right.w += 1;
          changed = true;
          break;
        }
      }
    }
  }
}

/**
 * Where each card goes on a grid `cols` wide. `w` is the owner's span on the 4-column grid, capped
 * at `cols` (a phone ignores it: every card is the full width); `h` is the card's rows, which one column
 * ignores too. Cards keep the owner's order, later small ones back-fill holes, and the holes left are
 * filled by growing cards within their ranges.
 */
export function bento(items: readonly BentoItem[], cols: number): BentoCell[] {
  // Owner's order as reading order: each starts on its own row, so `packDense` keeps it and backfills holes.
  const packed = packDense(
    items.map((item, index) => ({
      id: item.key,
      key: item.key,
      x: 0,
      y: index,
      w: Math.min(snapSpan(item.key, item.w), cols),
      // Alone in its row a card is as tall as what is in it: a taller span would only add empty space.
      h: cols === 1 ? 1 : snapRows(item.key, item.h),
    })),
    cols,
  );
  const cells: BentoCell[] = packed.map((tile) => ({ key: tile.key, x: tile.x, y: tile.y, w: tile.w, h: tile.h }));
  fillHoles(cells, cols);
  return [...cells].sort((a, b) => a.y - b.y || a.x - b.x);
}

/** The card's place at every breakpoint as CSS grid lines (`<col> / span <w>`, `<row> / span <h>`), keyed by columns. */
export type BentoPlacement = Record<BentoCols, { column: string; row: string }>;

/** Each card's placement at all three widths, for renderers that switch by container query. */
export function bentoPlacements(items: readonly BentoItem[]): Map<BentoKey, BentoPlacement> {
  const out = new Map<BentoKey, BentoPlacement>();
  for (const cols of BENTO_COLUMNS) {
    for (const cell of bento(items, cols)) {
      const place = out.get(cell.key) ?? ({} as BentoPlacement);
      place[cols] = { column: `${cell.x + 1} / span ${cell.w}`, row: `${cell.y + 1} / span ${cell.h}` };
      out.set(cell.key, place);
    }
  }
  return out;
}

/* Auto arrange. */

/** A tile for `packRows`: the size it has now (preferred) and the range it may take. */
export type PackItem = { w: number; h: number; minW: number; maxW: number; minH: number; maxH: number };

/** Cost of one empty cell: far above any resize, so a hole is only left when nothing else fits. */
const HOLE = 1000;
/** Making a tile narrower than the owner chose costs more than making it wider. */
const SHRINK = 2;

type Shelf = { cost: number; sizes: { w: number; h: number }[] };

/** The cheapest way to make `group` one full row of `cols`, or null when it can't share a row. */
function shelfOf(group: readonly PackItem[], cols: number): Shelf | null {
  const lo = group.map((item) => Math.min(item.minW, cols));
  const hi = group.map((item, i) => Math.max(lo[i]!, Math.min(item.maxW, cols)));
  if (lo.reduce((a, b) => a + b, 0) > cols) return null;
  // One height for the whole shelf, inside every tile's range, nearest the heights they have now.
  const floor = Math.max(...group.map((item) => item.minH));
  const ceiling = Math.min(...group.map((item) => item.maxH));
  if (floor > ceiling) return null;
  let height = floor;
  let heightCost = Infinity;
  for (let h = floor; h <= ceiling; h++) {
    const cost = group.reduce((sum, item) => sum + Math.abs(h - item.h), 0);
    if (cost < heightCost) [height, heightCost] = [h, cost];
  }
  const widths = group.map((item, i) => Math.min(hi[i]!, Math.max(lo[i]!, item.w)));
  let spare = cols - widths.reduce((a, b) => a + b, 0);
  // Too wide: the widest tile that can give a column gives it (the later one on a tie).
  while (spare < 0) {
    let pick = -1;
    widths.forEach((w, i) => {
      if (w > lo[i]! && (pick < 0 || w >= widths[pick]!)) pick = i;
    });
    widths[pick]! -= 1;
    spare += 1;
  }
  // Too narrow: the narrowest tile that can grow takes the column (the later one on a tie).
  while (spare > 0) {
    let pick = -1;
    widths.forEach((w, i) => {
      if (w < hi[i]! && (pick < 0 || w <= widths[pick]!)) pick = i;
    });
    if (pick < 0) break;
    widths[pick]! += 1;
    spare -= 1;
  }
  const widthCost = group.reduce((sum, item, i) => {
    const d = widths[i]! - item.w;
    return sum + (d < 0 ? -d * SHRINK : d);
  }, 0);
  return { cost: widthCost + heightCost + spare * height * HOLE, sizes: widths.map((w) => ({ w, h: height })) };
}

/**
 * Sizes that make every row full, in the given order: tiles are cut into consecutive shelves, each
 * one row band as wide as `cols`, and each shelf picks one height and widths within every tile's
 * range. Of all the ways to cut, the one that changes sizes least wins (shrinking counts double,
 * an empty cell counts far more than any change). Order never changes. Deterministic: on a tie the
 * earliest cut found wins.
 */
export function packRows(items: readonly PackItem[], cols: number): { w: number; h: number }[] {
  const n = items.length;
  // best[i]: the cheapest packing of the first i tiles, and where its last shelf starts.
  const best: { cost: number; from: number; shelf: Shelf | null }[] = [{ cost: 0, from: 0, shelf: null }];
  for (let i = 1; i <= n; i++) {
    let pick = { cost: Infinity, from: i - 1, shelf: null as Shelf | null };
    for (let j = i - 1; j >= 0; j--) {
      const shelf = shelfOf(items.slice(j, i), cols);
      if (!shelf) {
        // A wider group than this one only gets wider; stop once even the minimums overflow.
        if (items.slice(j, i).reduce((sum, item) => sum + Math.min(item.minW, cols), 0) > cols) break;
        continue;
      }
      const cost = best[j]!.cost + shelf.cost;
      if (cost < pick.cost) pick = { cost, from: j, shelf };
    }
    best.push(pick);
  }
  const sizes: { w: number; h: number }[] = [];
  for (let i = n; i > 0; i = best[i]!.from) sizes.unshift(...best[i]!.shelf!.sizes);
  return sizes;
}

/**
 * "Auto arrange": a width and height for each card, within its `SECTION_SPANS` range, so every row
 * of the 4-column grid is full and no card moves. `pinned` keeps one card at the size it has (the
 * one the owner just resized), so the others make room around it.
 */
export function arrangeBento(
  items: readonly BentoItem[],
  cols: number = BENTO_COLUMNS[0],
  pinned?: BentoKey,
): { key: BentoKey; w: number; h: number }[] {
  const specs = items.map((item): PackItem => {
    const spans = SECTION_SPANS[item.key];
    const w = Math.min(snapSpan(item.key, item.w), cols);
    const h = snapRows(item.key, item.h);
    return item.key === pinned
      ? { w, h, minW: w, maxW: w, minH: h, maxH: h }
      : { w, h, minW: spans.min, maxW: spans.max, minH: spans.rows.min, maxH: spans.rows.max };
  });
  return packRows(specs, cols).map((size, i) => ({ key: items[i]!.key, ...size }));
}
