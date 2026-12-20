import type { WarehouseSummary } from "@plaza/contracts";

/**
 * The last warehouse summary, for the canvas widgets (the stock board, crates on the racks). They
 * draw every frame outside React, so they read this instead of a query. Drawing asks for a refresh
 * when the copy is older than `REFRESH_MS`; only people standing in the warehouse draw it, so only
 * they fetch. Panels feed it too (`fetchWarehouseSummary`).
 */

export const REFRESH_MS = 5 * 60_000;
/** After a failed fetch, wait this long before the next try. */
export const RETRY_MS = 60_000;

export type WarehouseStore = {
  get: () => WarehouseSummary | null;
  set: (summary: WarehouseSummary, at: number) => void;
  /** Starts a fetch with `load` if the copy is old and none is running. Never throws. */
  refresh: (now: number, load: () => Promise<unknown>) => void;
};

export function createWarehouseStore(): WarehouseStore {
  let summary: WarehouseSummary | null = null;
  let fetchedAt = -Infinity;
  let failedAt = -Infinity;
  let loading = false;
  return {
    get: () => summary,
    set(next, at) {
      summary = next;
      fetchedAt = at;
    },
    refresh(now, load) {
      if (loading || now - fetchedAt < REFRESH_MS || now - failedAt < RETRY_MS) return;
      loading = true;
      load()
        .catch(() => {
          failedAt = now;
        })
        .finally(() => {
          loading = false;
        });
    },
  };
}

export const warehouseStore = createWarehouseStore();
