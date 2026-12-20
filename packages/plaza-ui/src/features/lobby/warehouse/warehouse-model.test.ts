import { roomById, type WarehouseSummary } from "@plaza/contracts";
import { describe, expect, test, vi } from "vite-plus/test";
import { objectHandler, objectVerb } from "../world-objects";
import {
  categoryBars,
  crateCount,
  formatQty,
  freshness,
  itemsQueryString,
  shortQty,
  STALE_MS,
  tallyOf,
  tickerText,
} from "./warehouse-model";
import { drawRackStock, drawStockBoard } from "./warehouse-draw";
import { createWarehouseStore, REFRESH_MS, RETRY_MS } from "./warehouse-store";

const tally = (lines: number, inStock: number) => ({
  lines,
  in_stock: inStock,
  low: 0,
  out: lines - inStock,
  qty_available: lines * 10,
  qty_free: inStock * 10,
});

const SUMMARY: WarehouseSummary = {
  source: "demo",
  demo: true,
  imported_at: "2026-12-20T03:00:00.000Z",
  row_count: 30,
  total: tally(30, 24),
  categories: [
    { category: "pipes", ...tally(10, 9) },
    { category: "flanges", ...tally(5, 5) },
    { category: "elbows", ...tally(5, 0) },
    { category: "fittings", ...tally(4, 4) },
    { category: "valves", ...tally(3, 3) },
    { category: "gaskets", ...tally(3, 3) },
    { category: "other", ...tally(0, 0) },
  ],
  plants: [{ plant: "PP01", ...tally(30, 24) }],
};

describe("warehouse model", () => {
  test("query strings leave blanks out", () => {
    expect(itemsQueryString({})).toBe("?limit=50");
    expect(itemsQueryString({ category: "pipes", q: " s80 ", size: "1 1/2", plant: "", inStock: true }, "12", 20)).toBe(
      "?category=pipes&q=s80&size=1+1%2F2&in_stock=true&limit=20&cursor=12",
    );
  });

  test("numbers", () => {
    expect(formatQty(1234)).toBe("1,234");
    expect(formatQty(12.34)).toBe("12.3");
    expect(shortQty(950)).toBe("950");
    expect(shortQty(1_234)).toBe("1.2k");
    expect(shortQty(15_700)).toBe("16k");
    expect(shortQty(2_500_000)).toBe("2.5M");
  });

  test("bars: scaled to the busiest category, other left out while empty", () => {
    const bars = categoryBars(SUMMARY);
    expect(bars.map((bar) => bar.category)).toEqual(["pipes", "flanges", "elbows", "fittings", "valves", "gaskets"]);
    expect(bars[0]).toMatchObject({ size: 1, share: 0.9, label: "Pipes" });
    expect(bars[1]).toMatchObject({ size: 0.5, share: 1 });
    expect(bars[2]!.share).toBe(0);
  });

  test("tallyOf gives zeros for a missing category", () => {
    expect(tallyOf(SUMMARY, "pipes").lines).toBe(10);
    expect(tallyOf(null, "pipes")).toEqual(tally(0, 0));
  });

  test("freshness", () => {
    const at = Date.parse("2026-12-20T03:00:00Z");
    expect(freshness(null, at)).toEqual({ text: "never", stale: true });
    expect(freshness("2026-12-20T03:00:00Z", at + 10_000)).toEqual({ text: "just now", stale: false });
    expect(freshness("2026-12-20T03:00:00Z", at + 12 * 60_000).text).toBe("12 min ago");
    expect(freshness("2026-12-20T03:00:00Z", at + 3 * 3_600_000).text).toBe("3 h ago");
    expect(freshness("2026-12-20T03:00:00Z", at + STALE_MS + 1).stale).toBe(true);
    expect(freshness("2026-12-20T03:00:00Z", at + 72 * 3_600_000).text).toBe("3 days ago");
  });

  test("crates follow the in-stock share, at least one while anything is free", () => {
    expect(crateCount(null)).toBe(0);
    expect(crateCount(tally(0, 0))).toBe(0);
    expect(crateCount(tally(10, 0))).toBe(0);
    expect(crateCount(tally(100, 1))).toBe(1);
    expect(crateCount(tally(10, 5))).toBe(3);
    expect(crateCount(tally(10, 10))).toBe(6);
  });

  test("the ticker", () => {
    expect(tickerText(SUMMARY)).toBe(
      "DEMO DATA · PIPES 9/10 · FLANGES 5/5 · ELBOWS 0/5 · FITTINGS 4/4 · VALVES 3/3 · GASKETS 3/3",
    );
    expect(tickerText({ ...SUMMARY, demo: false })).not.toContain("DEMO");
  });
});

describe("warehouse store", () => {
  test("refreshes only when old, one fetch at a time, and backs off after a failure", async () => {
    const store = createWarehouseStore();
    const load = vi.fn(async () => store.set(SUMMARY, 1_000));
    store.refresh(1_000, load);
    store.refresh(1_001, load);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(store.get()).toBe(SUMMARY));
    // Let the `finally` that clears the in-flight flag run.
    await new Promise((resolve) => setTimeout(resolve, 0));
    store.refresh(1_000 + REFRESH_MS - 1, load);
    expect(load).toHaveBeenCalledTimes(1);
    store.refresh(1_000 + REFRESH_MS, load);
    expect(load).toHaveBeenCalledTimes(2);

    const failing = createWarehouseStore();
    const boom = vi.fn(async () => {
      throw new Error("down");
    });
    failing.refresh(0, boom);
    await vi.waitFor(() => expect(boom).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    failing.refresh(RETRY_MS - 1, boom);
    expect(boom).toHaveBeenCalledTimes(1);
    failing.refresh(RETRY_MS, boom);
    expect(boom).toHaveBeenCalledTimes(2);
  });
});

describe("warehouse handlers", () => {
  const warehouse = roomById("warehouse");
  const byId = (id: string) => warehouse.objects.find((object) => object.id === id)!;

  test("every rack, the terminal and the board have a panel; racks and the board draw", () => {
    for (const object of warehouse.objects.filter((o) => o.kind === "shelf")) {
      const handler = objectHandler(object);
      expect(handler?.Panel).toBeTypeOf("function");
      expect(handler?.draw).toBeTypeOf("function");
    }
    expect(objectVerb(byId("rack-pipes"))).toBe("Check the pipes");
    expect(objectVerb(byId("rack-gaskets"))).toBe("Check the gaskets and bolts");
    expect(objectVerb(byId("terminal"))).toBe("Open the stock terminal");
    expect(objectHandler(byId("board"))?.draw).toBeTypeOf("function");
  });
});

/** A canvas context that records fills, enough for the widgets. */
function recorder() {
  const fills: { style: string; x: number; y: number; w: number; h: number }[] = [];
  const texts: string[] = [];
  const ctx = {
    fillStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect(x: number, y: number, w: number, h: number) {
      fills.push({ style: String(this.fillStyle), x, y, w, h });
    },
    fillText(text: string) {
      texts.push(text);
    },
    measureText: (text: string) => ({ width: text.length * 4 }),
    beginPath() {},
    rect() {},
    clip() {},
    arc() {},
    fill() {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills, texts };
}

describe("warehouse canvas widgets", () => {
  const warehouse = roomById("warehouse");
  const board = warehouse.objects.find((object) => object.id === "board")!;
  const rack = (id: string) => warehouse.objects.find((object) => object.id === id)!;

  test("the board says it is loading, then shows a bar per rack and the demo tag", () => {
    const loading = recorder();
    drawStockBoard(loading.ctx, board, 0, null, true);
    expect(loading.texts).toContain("Loading…");
    const live = recorder();
    drawStockBoard(live.ctx, board, 0, SUMMARY, true);
    expect(live.texts).toContain("DEMO");
    expect(live.texts).toEqual(expect.arrayContaining(["PIPE", "FLAN", "ELBO", "FITT", "VALV", "GASK"]));
    expect(live.texts.some((text) => text.startsWith("DEMO DATA · PIPES 9/10"))).toBe(true);
  });

  test("racks get crates by stock, none and a bare shelf when nothing is free", () => {
    const crates = (r: ReturnType<typeof recorder>) => r.fills.filter((fill) => fill.style === "#a8743f").length;
    const pipes = recorder();
    drawRackStock(pipes.ctx, rack("rack-pipes"), SUMMARY);
    expect(crates(pipes)).toBe(crateCount(tallyOf(SUMMARY, "pipes")));
    const elbows = recorder();
    drawRackStock(elbows.ctx, rack("rack-elbows"), SUMMARY);
    expect(crates(elbows)).toBe(0);
    expect(elbows.fills.some((fill) => fill.style.startsWith("rgba(20,24,32"))).toBe(true);
    const none = recorder();
    drawRackStock(none.ctx, rack("rack-pipes"), null);
    expect(none.fills).toEqual([]);
  });
});
