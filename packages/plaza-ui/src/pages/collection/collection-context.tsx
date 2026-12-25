import type { EquippedStyles } from "@plaza/contracts";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { StyleKind, ViewItem } from "./collection-model";

/** What every tile and detail dialog in the hub needs: who is looking, what they wear, and how to wear. */
export type CollectionActions = {
  name: string;
  wearing: EquippedStyles;
  onEquip: (kind: StyleKind, id: string) => void;
  equipPending: boolean;
  /** How a tile's item was got, or how to get it (`item-how.ts`). */
  how: (item: ViewItem) => string;
};

const Context = createContext<CollectionActions | null>(null);

export function CollectionProvider({
  name,
  wearing,
  onEquip,
  equipPending,
  how,
  children,
}: CollectionActions & { children: ReactNode }) {
  const value = useMemo(
    () => ({ name, wearing, onEquip, equipPending, how }),
    [name, wearing, onEquip, equipPending, how],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The hub's shared actions. Outside a `CollectionProvider` this throws: a tile cannot work without them. */
export function useCollectionActions(): CollectionActions {
  const value = useContext(Context);
  if (!value) throw new Error("useCollectionActions needs a CollectionProvider");
  return value;
}
