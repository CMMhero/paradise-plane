import { z } from "zod";

/**
 * Warehouse stock (`/api/warehouse/*`): a read-only copy of the company stock from the Inquiry
 * Stock app (SAP report ZMMR001 "Live Stock"), pushed in by the operator's export job and shown
 * on the warehouse racks, the stock terminal and the stock board in the lobby.
 *
 * Only what the room needs is kept: code, description, category, size and spec, unit and the two
 * quantities. Prices, SRP, HS codes and brands never reach Plaza; the server drops those columns
 * even when a feed sends them. See docs/warehouse-stock.md.
 */

/** Rack categories. The first six are the warehouse racks' `bind` ids; `other` holds the rest. */
export const WAREHOUSE_CATEGORIES = ["pipes", "flanges", "elbows", "fittings", "valves", "gaskets", "other"] as const;
export const WarehouseCategory = z.enum(WAREHOUSE_CATEGORIES);
export type WarehouseCategory = z.infer<typeof WarehouseCategory>;

/** The categories that have a rack in the room, in rack order. */
export const RACK_CATEGORIES = [
  "pipes",
  "flanges",
  "elbows",
  "fittings",
  "valves",
  "gaskets",
] as const satisfies readonly WarehouseCategory[];

export const WAREHOUSE_CATEGORY_INFO: Record<WarehouseCategory, { label: string; emoji: string; color: string }> = {
  pipes: { label: "Pipes", emoji: "🟫", color: "#8d959c" },
  flanges: { label: "Flanges", emoji: "⚙️", color: "#5b8def" },
  elbows: { label: "Elbows", emoji: "↪️", color: "#3fb68b" },
  fittings: { label: "Fittings", emoji: "🔩", color: "#e9b824" },
  valves: { label: "Valves", emoji: "🚰", color: "#e5533d" },
  gaskets: { label: "Gaskets", emoji: "⭕", color: "#9b6ad6" },
  other: { label: "Other", emoji: "📦", color: "#7a8088" },
};

/** The category a rack's `bind` names, or null for a bind that is not a category. */
export const categoryOfBind = (bind: string | undefined): WarehouseCategory | null => {
  const parsed = WarehouseCategory.safeParse(bind);
  return parsed.success ? parsed.data : null;
};

/** A stock line as members see it. One per material and plant. */
export const WarehouseItem = z.object({
  id: z.number().int(),
  material_code: z.string(),
  description: z.string(),
  category: WarehouseCategory,
  /** The product type within the category: `WN`, `ELBOW 90 LR`, `GATE`, from the code prefix or description. */
  type: z.string().nullable(),
  /** Nominal size as written (`1/2`, `1 1/2`, `4`), inches. */
  size_in: z.string().nullable(),
  /** Rating, schedule and grade found in the description (`150# S40 A105`). */
  spec: z.string().nullable(),
  unit: z.string(),
  /** AIW: on hand. */
  qty_available: z.number(),
  /** AFS: free to sell (not reserved). */
  qty_free: z.number(),
  plant: z.string().nullable(),
  /** The storage location holding most of it (`WP01 - DDP 178`). */
  bin: z.string().nullable(),
});
export type WarehouseItem = z.infer<typeof WarehouseItem>;

export const WarehouseItemsPage = z.object({
  items: z.array(WarehouseItem),
  /** Pass back as `cursor` for the next page; null on the last page. */
  next_cursor: z.string().nullable(),
});
export type WarehouseItemsPage = z.infer<typeof WarehouseItemsPage>;

export const WAREHOUSE_PAGE_MAX = 100;
export const WAREHOUSE_PAGE_DEFAULT = 50;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

/** `GET /api/warehouse/items` query. Blank values mean "no filter". */
export const WarehouseItemsQuery = z.object({
  category: z
    .union([WarehouseCategory, z.literal("")])
    .optional()
    .transform((value) => value || undefined),
  q: optionalText(80),
  size: optionalText(16),
  plant: optionalText(16),
  in_stock: z
    .enum(["true", "false", "1", "0", ""])
    .optional()
    .transform((value) => value === "true" || value === "1"),
  limit: z.coerce.number().int().min(1).max(WAREHOUSE_PAGE_MAX).default(WAREHOUSE_PAGE_DEFAULT),
  cursor: z
    .string()
    .regex(/^\d{1,12}$/)
    .optional(),
});
export type WarehouseItemsQuery = z.infer<typeof WarehouseItemsQuery>;

const Tally = z.object({
  /** Stock lines. */
  lines: z.number().int(),
  /** Lines with some free stock. */
  in_stock: z.number().int(),
  /** Lines with free stock under `LOW_STOCK`. */
  low: z.number().int(),
  /** Lines with no free stock. */
  out: z.number().int(),
  /** Sum of AIW and AFS. Mixed units (pieces and metres), so a rough size only. */
  qty_available: z.number(),
  qty_free: z.number(),
});
export type WarehouseTally = z.infer<typeof Tally>;

export const WarehouseSummary = z.object({
  /** `demo`: the built-in sample rows, until the first real push replaces them. */
  source: z.string(),
  demo: z.boolean(),
  imported_at: z.iso.datetime().nullable(),
  row_count: z.number().int(),
  total: Tally,
  categories: z.array(Tally.extend({ category: WarehouseCategory })),
  plants: z.array(Tally.extend({ plant: z.string().nullable() })),
});
export type WarehouseSummary = z.infer<typeof WarehouseSummary>;

/** Free stock under this many units counts as low. */
export const LOW_STOCK = 10;

export type StockBand = "out" | "low" | "ok";

/** How a line's free stock reads: none, low, or fine. */
export const stockBand = (qtyFree: number): StockBand => (qtyFree <= 0 ? "out" : qtyFree < LOW_STOCK ? "low" : "ok");

/** What the push endpoint answers. */
export const WarehousePushResult = z.object({
  format: z.enum(["json", "json-raw", "csv", "xlsx"]),
  imported: z.number().int(),
  skipped: z.number().int(),
  /** Columns the server threw away (prices, brands, anything it does not map). */
  dropped_columns: z.array(z.string()),
  imported_at: z.iso.datetime(),
});
export type WarehousePushResult = z.infer<typeof WarehousePushResult>;
