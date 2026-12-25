/** Says that something was bought in the shop, in this browser only: the lobby's cashier thanks the buyer. */
const listeners = new Set<() => void>();

export const shopBought = () => listeners.forEach((listener) => listener());

/** Calls `listener` after each purchase. Returns the unsubscribe. */
export function onShopBuy(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
