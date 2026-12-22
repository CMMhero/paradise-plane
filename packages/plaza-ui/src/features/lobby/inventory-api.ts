import { LobbyInventory, PutCarry, type InventoryItemId } from "@plaza/contracts";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "../common/http";
import { SHOWCASE_CANDIDATES_KEY } from "./showcase-api";

/** The lobby inventory (contracts lobby-inventory.ts): what you own, what you carry, what is still shut. */

const Carried = z.object({ carried: PutCarry.shape.item });

export const fetchInventory = () => apiJson(LobbyInventory, "/lobby/inventory");
export const putCarry = (item: InventoryItemId | null) =>
  apiJson(Carried, "/lobby/inventory/carry", { method: "PUT", body: PutCarry.parse({ item }) });

export const INVENTORY_KEY = ["lobby", "inventory"] as const;

/** Reading grants newly unlocked items on the server, so it refetches when the panel opens. */
export function useInventory() {
  return useQuery({ queryKey: INVENTORY_KEY, queryFn: fetchInventory, staleTime: 15_000 });
}

/** Carry an owned item or put it away. Shows at once; the room hears it from the server. */
export function useCarry() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (item: InventoryItemId | null) => putCarry(item),
    onMutate: async (item) => {
      await client.cancelQueries({ queryKey: INVENTORY_KEY });
      const before = client.getQueryData<LobbyInventory>(INVENTORY_KEY);
      if (before) client.setQueryData<LobbyInventory>(INVENTORY_KEY, { ...before, carried: item });
      return { before };
    },
    onError: (_error, _item, context) => {
      if (context?.before) client.setQueryData(INVENTORY_KEY, context.before);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: INVENTORY_KEY });
      // A first read may have granted items the showcase can now pin.
      void client.invalidateQueries({ queryKey: SHOWCASE_CANDIDATES_KEY });
    },
  });
}
