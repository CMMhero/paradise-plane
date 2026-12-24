import { heldCardOf, type LobbyHeldCard } from "@plaza/contracts";
import { useSyncExternalStore } from "react";
import { CardInspector } from "../../components/cards/card-inspector";

/**
 * The card someone holds, large. The person card's "Their card" button opens it (`openHeldCardInspect`)
 * and `HeldCardInspector`, mounted once in the lobby page, shows it in the shared card inspector
 * (tilts under the finger, closes on Escape or a tap outside). A tiny store outside React, like
 * showcase-inspect.ts, so any part of the page can open it.
 */
let inspecting: LobbyHeldCard = null;
const listeners = new Set<() => void>();

const set = (next: LobbyHeldCard) => {
  if (next === inspecting) return;
  inspecting = next;
  for (const listener of listeners) listener();
};

export const openHeldCardInspect = (card: LobbyHeldCard): void => set(card);
export const closeHeldCardInspect = (): void => set(null);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function HeldCardInspector() {
  const held = useSyncExternalStore(
    subscribe,
    () => inspecting,
    () => null,
  );
  const print = heldCardOf(held);
  return <CardInspector inspected={print} onClose={closeHeldCardInspect} />;
}

/** What the person card needs to offer someone's held card: its ids and name, or null for an empty hand or an unknown card. */
export function heldCardInfo(held: LobbyHeldCard | undefined): { id: string; finish: string; name: string } | null {
  const print = heldCardOf(held);
  return print ? { id: print.card.id, finish: print.finish, name: print.card.name } : null;
}
