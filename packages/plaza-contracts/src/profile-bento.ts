import { packDense } from "./board.ts";

/**
 * The profile page's sections as a bento: a grid of `cols` equal columns, rows as tall as their
 * content, each card spanning whole cells. Built on the widget boards' grid engine (`packDense` in
 * `board.ts`), so a profile packs like Home does: in the owner's order, a later small card fills a
 * hole an earlier wide one left. Then every row is filled edge to edge by widening its narrowest
 * cards, so a page never shows an empty cell (a Season card left alone on a row grows to the full
 * width, two small cards split it).
 *
 * Both renderers (the public HTML page and the card inside Space) place cards from this, at each of
 * `BENTO_COLUMNS`, and switch between the three with container queries. No script needed.
 */

/** Columns at each breakpoint: wide, medium, phone. */
export const BENTO_COLUMNS = [4, 2, 1] as const;
export type BentoCols = (typeof BENTO_COLUMNS)[number];

/** Container width (rem) from which the 4- and 2-column grids apply; below the second, one column. */
export const BENTO_BREAKPOINTS_REM = { 4: 40, 2: 24 } as const;

/** Spans a card may take, in columns of the 4-column grid. The owner picks within `min..max`. */
export const SECTION_SPANS = {
  streak: { min: 1, max: 4, initial: 1 },
  xp: { min: 1, max: 4, initial: 1 },
  level: { min: 1, max: 4, initial: 1 },
  cards_owned: { min: 1, max: 4, initial: 1 },
  achievements: { min: 1, max: 4, initial: 2 },
  collection: { min: 1, max: 4, initial: 2 },
  cards: { min: 2, max: 4, initial: 4 },
  trophies: { min: 1, max: 4, initial: 2 },
  recent: { min: 1, max: 4, initial: 2 },
  seasons: { min: 1, max: 4, initial: 2 },
  heatmap: { min: 2, max: 4, initial: 4 },
  about: { min: 1, max: 4, initial: 4 },
  links: { min: 1, max: 4, initial: 4 },
} as const;
export type BentoKey = keyof typeof SECTION_SPANS;

/** A card's span snapped into its range; an unknown or missing size is the card's initial span. */
export function snapSpan(key: BentoKey, w: number | null | undefined): number {
  const { min, max, initial } = SECTION_SPANS[key];
  if (typeof w !== "number" || !Number.isFinite(w)) return initial;
  return Math.min(max, Math.max(min, Math.round(w)));
}

export type BentoItem = { key: BentoKey; w?: number | undefined };
export type BentoCell = { key: BentoKey; x: number; y: number; w: number };

/**
 * Where each card goes on a grid `cols` wide. Cards are one row tall; `w` is the owner's span on the
 * 4-column grid, capped at `cols`. Every row comes back full: leftover cells go to the row's
 * narrowest cards that can still grow, so a hole can't survive.
 */
export function bento(items: readonly BentoItem[], cols: number): BentoCell[] {
  // Owner's order as reading order: one row each, so `packDense` keeps it and backfills holes.
  const packed = packDense(
    items.map((item, index) => ({
      id: item.key,
      key: item.key,
      x: 0,
      y: index,
      w: Math.min(snapSpan(item.key, item.w), cols),
      h: 1,
    })),
    cols,
  );
  const rows = new Map<number, typeof packed>();
  for (const tile of packed) rows.set(tile.y, [...(rows.get(tile.y) ?? []), tile]);
  const cells: BentoCell[] = [];
  for (const [y, row] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    const ordered = [...row].sort((a, b) => a.x - b.x).map((tile) => ({ key: tile.key, w: tile.w }));
    let free = cols - ordered.reduce((sum, tile) => sum + tile.w, 0);
    while (free > 0) {
      // The narrowest card that can still grow takes the next cell (the later one on a tie), so
      // two small cards split a row evenly instead of one stretching across it.
      const growable = ordered.filter((tile) => tile.w < Math.min(SECTION_SPANS[tile.key].max, cols));
      const grow = growable.reduce<(typeof growable)[number] | undefined>(
        (best, tile) => (!best || tile.w <= best.w ? tile : best),
        undefined,
      );
      if (!grow) break;
      grow.w += 1;
      free -= 1;
    }
    let x = 0;
    for (const tile of ordered) {
      cells.push({ key: tile.key, x, y, w: tile.w });
      x += tile.w;
    }
  }
  return cells;
}

/** The card's place at every breakpoint as CSS grid lines (`<col> / span <w>`, `<row>`), keyed by columns. */
export type BentoPlacement = Record<BentoCols, { column: string; row: string }>;

/** Each card's placement at all three widths, for renderers that switch by container query. */
export function bentoPlacements(items: readonly BentoItem[]): Map<BentoKey, BentoPlacement> {
  const out = new Map<BentoKey, BentoPlacement>();
  for (const cols of BENTO_COLUMNS) {
    for (const cell of bento(items, cols)) {
      const place = out.get(cell.key) ?? ({} as BentoPlacement);
      place[cols] = { column: `${cell.x + 1} / span ${cell.w}`, row: String(cell.y + 1) };
      out.set(cell.key, place);
    }
  }
  return out;
}
