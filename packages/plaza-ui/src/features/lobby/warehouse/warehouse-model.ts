import {
  RACK_CATEGORIES,
  stockBand,
  WAREHOUSE_CATEGORY_INFO,
  type StockBand,
  type WarehouseCategory,
  type WarehouseSummary,
  type WarehouseTally,
} from "@plaza/contracts";

/** Pure helpers behind the warehouse panels and the canvas widgets. No React, no canvas. */

export type ItemsFilter = {
  category?: WarehouseCategory | undefined;
  q?: string;
  size?: string;
  plant?: string;
  inStock?: boolean;
};

/** `?category=pipes&q=s80&in_stock=true&limit=50&cursor=12`: blanks left out. */
export function itemsQueryString(filter: ItemsFilter, cursor?: string | null, limit = 50): string {
  const params = new URLSearchParams();
  if (filter.category) params.set("category", filter.category);
  if (filter.q?.trim()) params.set("q", filter.q.trim());
  if (filter.size) params.set("size", filter.size);
  if (filter.plant) params.set("plant", filter.plant);
  if (filter.inStock) params.set("in_stock", "true");
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  return `?${params.toString()}`;
}

/** `1,234`, `12.5`: whole numbers grouped, fractions to one place. */
export function formatQty(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

/** `12k`, `1.2M`: for the board's tiny type. */
export function shortQty(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

export const BAND_LABEL: Record<StockBand, string> = { out: "Out of stock", low: "Low stock", ok: "In stock" };

/** Share of a tally's lines with free stock, 0 to 1 (0 for an empty tally). */
export const inStockShare = (tally: Pick<WarehouseTally, "lines" | "in_stock">): number =>
  tally.lines > 0 ? tally.in_stock / tally.lines : 0;

export type CategoryBar = {
  category: WarehouseCategory;
  label: string;
  color: string;
  tally: WarehouseTally;
  /** Lines against the busiest category, 0 to 1, for bar length. */
  size: number;
  /** In-stock share, 0 to 1. */
  share: number;
};

/** One bar per category with lines (racks first, `other` last when it has any), scaled to the largest. */
export function categoryBars(summary: Pick<WarehouseSummary, "categories">, racksOnly = false): CategoryBar[] {
  const rows = summary.categories.filter(
    (row) =>
      (racksOnly ? (RACK_CATEGORIES as readonly string[]).includes(row.category) : true) &&
      (row.category !== "other" || row.lines > 0),
  );
  const max = Math.max(1, ...rows.map((row) => row.lines));
  return rows.map(({ category, ...tally }) => ({
    category,
    label: WAREHOUSE_CATEGORY_INFO[category].label,
    color: WAREHOUSE_CATEGORY_INFO[category].color,
    tally,
    size: tally.lines / max,
    share: inStockShare(tally),
  }));
}

/** The category's tally, or zeros. */
export function tallyOf(
  summary: Pick<WarehouseSummary, "categories"> | null,
  category: WarehouseCategory,
): WarehouseTally {
  const row = summary?.categories.find((entry) => entry.category === category);
  if (!row) return { lines: 0, in_stock: 0, low: 0, out: 0, qty_available: 0, qty_free: 0 };
  const { category: _, ...tally } = row;
  return tally;
}

/** Older than this, the terminal warns the snapshot may be stale. */
export const STALE_MS = 26 * 60 * 60_000;

/** "just now", "12 min ago", "3 h ago", "2 days ago", and whether it is stale. */
export function freshness(importedAt: string | null, now: number): { text: string; stale: boolean } {
  if (!importedAt) return { text: "never", stale: true };
  const age = Math.max(0, now - Date.parse(importedAt));
  const stale = age > STALE_MS;
  const minutes = Math.floor(age / 60_000);
  if (minutes < 1) return { text: "just now", stale };
  if (minutes < 60) return { text: `${minutes} min ago`, stale };
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return { text: `${hours} h ago`, stale };
  return { text: `${Math.floor(hours / 24)} days ago`, stale };
}

/**
 * How many crates of stock a rack shows on its shelves, 0 to `max`: by the share of its lines in
 * stock, with at least one while anything is in stock. An empty or unknown rack shows none.
 */
export function crateCount(tally: Pick<WarehouseTally, "lines" | "in_stock"> | null, max = 6): number {
  if (!tally || tally.lines === 0 || tally.in_stock === 0) return 0;
  return Math.max(1, Math.round(inStockShare(tally) * max));
}

/** The board's ticker: `PIPES 9/10 · FLANGES 8/10 · ...` (in stock / lines). */
export function tickerText(summary: Pick<WarehouseSummary, "categories" | "demo">): string {
  const parts = categoryBars(summary).map(
    (bar) => `${bar.label.toUpperCase()} ${bar.tally.in_stock}/${bar.tally.lines}`,
  );
  return `${summary.demo ? "DEMO DATA · " : ""}${parts.join(" · ")}`;
}

/** The chip a line wears. */
export const bandOf = (qtyFree: number): StockBand => stockBand(qtyFree);
