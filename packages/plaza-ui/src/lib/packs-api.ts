import {
  BoughtItem,
  BoughtItemPack,
  ItemPacksMe,
  OpenedItemPack,
  PlazaVisit,
  type ItemPackKind,
} from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./api-client";

/*
 * The item packs API (`apps/server/src/modules/packs`, 2.44): coins, the shop, opening.
 */

export const ITEM_PACKS_KEY = ["packs", "me"] as const;

const json = { Accept: "application/json", "Content-Type": "application/json" };

/** A refused call, with the server's `error` code (`coins` when the balance is short, `owned` when the item is theirs already). */
export class PacksApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function call<T>(path: string, init: RequestInit, parse: (body: unknown) => T): Promise<T> {
  const response = await apiFetch(path, { ...init, headers: json });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new PacksApiError(response.status, body?.error ?? `http_${response.status}`);
  }
  return parse(await response.json());
}

export const fetchItemPacks = () => call("/packs/me", { method: "GET" }, (b) => ItemPacksMe.parse(b));

export function useItemPacks(enabled = true) {
  return useQuery({ queryKey: ITEM_PACKS_KEY, queryFn: fetchItemPacks, enabled, staleTime: 10_000 });
}

/** Puts today on the viewer's visit card. Call when somebody uses Plaza, not from a timer. Safe to repeat. */
export const postVisit = () => call("/packs/visit", { method: "POST" }, (b) => PlazaVisit.parse(b));

/** Buy one pack. `requestId` (a fresh uuid per click) makes a retry buy once. */
export const buyItemPack = (kind: ItemPackKind, requestId: string) =>
  call("/packs/shop", { method: "POST", body: JSON.stringify({ kind, request_id: requestId }) }, (b) =>
    BoughtItemPack.parse(b),
  );

/** Buy one item. The same `requestId` again (a retry after a lost answer) buys once. */
export const buyShopItem = (item: string, requestId: string) =>
  call("/packs/buy", { method: "POST", body: JSON.stringify({ item, request_id: requestId }) }, (b) =>
    BoughtItem.parse(b),
  );

export const openItemPack = (packId: string) =>
  call(`/packs/items/${encodeURIComponent(packId)}/open`, { method: "POST" }, (b) => OpenedItemPack.parse(b));
