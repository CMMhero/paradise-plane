import type { EquippedStyles } from "@plaza/contracts";
import { createContext, useContext, type ReactNode } from "react";
import type { StyleKind } from "./collection-model";

/** What every tile and detail dialog in the hub needs: who is looking, what they wear, and how to wear. */
export type CollectionActions = {
  name: string;
  wearing: EquippedStyles;
  onEquip: (kind: StyleKind, id: string) => void;
  equipPending: boolean;
};

const Context = createContext<CollectionActions | null>(null);

export function CollectionProvider({
  name,
  wearing,
  onEquip,
  equipPending,
  children,
}: CollectionActions & { children: ReactNode }) {
  return <Context.Provider value={{ name, wearing, onEquip, equipPending }}>{children}</Context.Provider>;
}

/** The hub's shared actions. Outside a `CollectionProvider` this throws: a tile cannot work without them. */
export function useCollectionActions(): CollectionActions {
  const value = useContext(Context);
  if (!value) throw new Error("useCollectionActions needs a CollectionProvider");
  return value;
}
