import { RACK_CATEGORIES } from "@plaza/contracts";
import { fetchWarehouseSummary } from "./warehouse/warehouse-api";
import { drawRackStock, drawStockBoard } from "./warehouse/warehouse-draw";
import { RackPanel, StockTerminalPanel } from "./warehouse/warehouse-panels";
import { warehouseStore } from "./warehouse/warehouse-store";
import { registerObjectHandler, type ObjectHandler } from "./world-objects";

/**
 * The warehouse's room objects (docs/warehouse-stock.md): each rack opens its category's stock,
 * the stock terminal the whole warehouse, and the stock board draws live bars on the wall.
 * world-objects.ts calls `registerWarehouseHandlers` once, after its registry exists.
 */

let reduced: MediaQueryList | null | undefined;
const reducedMotion = () => {
  if (reduced === undefined)
    reduced = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  return reduced?.matches ?? false;
};

/** Canvas widgets read the store, and ask for a fresh summary when it is old (only drawn in the warehouse). */
const latest = (now: number) => {
  warehouseStore.refresh(now, fetchWarehouseSummary);
  return warehouseStore.get();
};

type Key = Parameters<typeof registerObjectHandler>[0];

/**
 * Racks, the terminal and the board, by `kind:bind`. Built inside a function, not at module load:
 * the import cycle with world-objects.ts may call `registerWarehouseHandlers` before this module's
 * own top level has run.
 */
function warehouseHandlers(): [Key, ObjectHandler][] {
  const rack: ObjectHandler = {
    verb: (object) => `Check the ${object.label?.replace(/ rack$/i, "").toLowerCase() ?? "stock"}`,
    Panel: RackPanel,
    draw: (ctx, object, now) => drawRackStock(ctx, object, latest(now)),
  };
  return [
    ...RACK_CATEGORIES.map((category): [Key, ObjectHandler] => [`shelf:${category}`, rack]),
    ["terminal:stock", { verb: () => "Open the stock terminal", Panel: StockTerminalPanel }],
    [
      "screen:warehouse-board",
      {
        verb: () => "Look at the stock board",
        Panel: StockTerminalPanel,
        draw: (ctx, object, now) => drawStockBoard(ctx, object, now, latest(now), reducedMotion()),
      },
    ],
  ];
}

/** Plugs the warehouse handlers in. Returns the function that takes them out again. */
export function registerWarehouseHandlers(): () => void {
  const offs = warehouseHandlers().map(([key, handler]) => registerObjectHandler(key, handler));
  return () => offs.forEach((off) => off());
}
