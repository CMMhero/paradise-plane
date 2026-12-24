import {
  LobbyHeldCard,
  LobbyInventory,
  PutCarry,
  PutHeldCard,
  type Finish,
  type InventoryItemId,
} from "@plaza/contracts";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "../common/http";

/** The lobby inventory (contracts lobby-inventory.ts): what you own, what you carry, what is still shut. */

const Carried = z.object({ carried: PutCarry.shape.item });

export const fetchInventory = () => apiJson(LobbyInventory, "/lobby/inventory");
export const putCarry = (item: InventoryItemId | null) =>
  apiJson(Carried, "/lobby/inventory/carry", { method: "PUT", body: PutCarry.parse({ item }) });

const Held = z.object({ card: LobbyHeldCard });
export const putHeldCard = (card: PutHeldCard["card"]) =>
  apiJson(Held, "/lobby/inventory/card", { method: "PUT", body: PutHeldCard.parse({ card }) });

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
      // An item in the hand puts a card away.
      if (before)
        client.setQueryData<LobbyInventory>(INVENTORY_KEY, {
          ...before,
          carried: item,
          ...(item === null ? {} : { held_card: null }),
        });
      return { before };
    },
    onError: (_error, _item, context) => {
      if (context?.before) client.setQueryData(INVENTORY_KEY, context.before);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: INVENTORY_KEY });
    },
  });
}

/** Hold an owned card (by card and finish) or put it away. Shows at once; the room hears it from the server. */
export function useHoldCard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (card: { id: string; finish: Finish } | null) => putHeldCard(card),
    onMutate: async (card) => {
      await client.cancelQueries({ queryKey: INVENTORY_KEY });
      const before = client.getQueryData<LobbyInventory>(INVENTORY_KEY);
      // A card in the hand puts the item away.
      if (before)
        client.setQueryData<LobbyInventory>(INVENTORY_KEY, {
          ...before,
          held_card: card,
          ...(card === null ? {} : { carried: null }),
        });
      return { before };
    },
    onError: (_error, _card, context) => {
      if (context?.before) client.setQueryData(INVENTORY_KEY, context.before);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: INVENTORY_KEY });
    },
  });
}
