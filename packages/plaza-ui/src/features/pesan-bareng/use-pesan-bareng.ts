import type { OrderDetail, OrderListView } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import * as api from "./api";

const ROOT = ["pesan-bareng"] as const;
const orderKey = (id: string) => [...ROOT, "order", id] as const;

export const useOrders = (view: OrderListView) =>
  useQuery({ queryKey: [...ROOT, "list", view], queryFn: () => api.fetchOrders(view), refetchInterval: 30_000 });
export const useOutstanding = () =>
  useQuery({ queryKey: [...ROOT, "outstanding"], queryFn: api.fetchOutstanding, refetchInterval: 60_000 });

/** Polls every 15 s while the order is open (people are adding items), and stops once it is not. */
export const useOrder = (id: string) =>
  useQuery({
    queryKey: orderKey(id),
    queryFn: () => api.fetchOrder(id),
    refetchInterval: (query) => (query.state.data?.status === "open" ? 15_000 : false),
    retry: (count, error) => !(error instanceof Error && "status" in error && error.status === 404) && count < 2,
  });

/** Active members whose name matches `q`, for the payee picker. Waits 250 ms after the last keystroke. */
export function usePeople(q: string) {
  const [settled, setSettled] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  return useQuery({
    queryKey: [...ROOT, "people", settled],
    queryFn: () => api.fetchPeople(settled),
    staleTime: 30_000,
  });
}

/** After a write: put the fresh order in the cache and refresh the lists and the outstanding card. */
function useRefresh() {
  const client = useQueryClient();
  return (order?: OrderDetail, id?: string) => {
    if (order) client.setQueryData(orderKey(order.id), order);
    else if (id) void client.invalidateQueries({ queryKey: orderKey(id) });
    void client.invalidateQueries({ queryKey: [...ROOT, "list"] });
    void client.invalidateQueries({ queryKey: [...ROOT, "outstanding"] });
  };
}

export function useCreateOrder() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: api.createOrder, onSuccess: (order) => refresh(order) });
}

/** Every write on one order. The answer is the fresh order, except for leaving (204). */
export function useOrderAction<V = void>(id: string, run: (variables: V) => Promise<OrderDetail | undefined>) {
  const refresh = useRefresh();
  return useMutation({ mutationFn: run, onSuccess: (order) => refresh(order, id) });
}
