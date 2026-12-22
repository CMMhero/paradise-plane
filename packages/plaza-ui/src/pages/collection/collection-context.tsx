import type { EquippedStyles } from "@plaza/contracts";
import { createContext, useContext, type ReactNode } from "react";
import type { StyleKind } from "./collection-model";
import { useShowcasePins, type ShowcasePins } from "./use-showcase-pins";

/** What every tile and detail dialog in the hub needs: who is looking, what they wear, how to wear, and the showcase. */
export type CollectionActions = {
  name: string;
  wearing: EquippedStyles;
  onEquip: (kind: StyleKind, id: string) => void;
  equipPending: boolean;
  pins: ShowcasePins;
};

const Context = createContext<CollectionActions | null>(null);

export function CollectionProvider({
  name,
  wearing,
  onEquip,
  equipPending,
  children,
}: Omit<CollectionActions, "pins"> & { children: ReactNode }) {
  const pins = useShowcasePins();
  return <Context.Provider value={{ name, wearing, onEquip, equipPending, pins }}>{children}</Context.Provider>;
}

/** The hub's shared actions. Outside a `CollectionProvider` this throws: a tile cannot work without them. */
export function useCollectionActions(): CollectionActions {
  const value = useContext(Context);
  if (!value) throw new Error("useCollectionActions needs a CollectionProvider");
  return value;
}
