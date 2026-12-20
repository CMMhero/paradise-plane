import { WarehouseItemsPage, WarehouseSummary } from "@plaza/contracts";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { apiJson } from "../../common/http";
import { itemsQueryString, type ItemsFilter } from "./warehouse-model";
import { warehouseStore } from "./warehouse-store";

export const WAREHOUSE_SUMMARY_KEY = ["warehouse", "summary"] as const;

/** The summary; every fetch also feeds the canvas widgets (`warehouseStore`). */
export async function fetchWarehouseSummary(): Promise<WarehouseSummary> {
  const summary = await apiJson(WarehouseSummary, "/warehouse/summary");
  warehouseStore.set(summary, Date.now());
  return summary;
}

export const fetchWarehouseItems = (filter: ItemsFilter, cursor?: string | null, limit?: number) =>
  apiJson(WarehouseItemsPage, `/warehouse/items${itemsQueryString(filter, cursor, limit)}`);

export function useWarehouseSummary() {
  return useQuery({
    queryKey: WAREHOUSE_SUMMARY_KEY,
    queryFn: fetchWarehouseSummary,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
}

/** Stock lines for a filter, a page at a time ("Show more"). The last results stay up while a new search loads. */
export function useWarehouseItems(filter: ItemsFilter) {
  return useInfiniteQuery({
    queryKey: ["warehouse", "items", filter] as const,
    queryFn: ({ pageParam }) => fetchWarehouseItems(filter, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}
