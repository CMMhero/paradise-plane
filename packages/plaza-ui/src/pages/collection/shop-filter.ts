import {
  packItem,
  SHOP_ITEMS,
  shopRarity,
  type CollectionMe,
  type PackRarity,
  type ShopItem,
  type ShopShelfId,
} from "@plaza/contracts";
import { partLabel } from "../../features/lobby/avatar-parts";
import type { UnlockField } from "@plaza/contracts";
import { howFor } from "./item-how";

/** One thing on the shelf, joined with what the Collection says about it for this person. */
export type ShopEntry = ShopItem & {
  owned: boolean;
  /** Worn now. */
  worn: boolean;
  /** Every way to get it, in words with the person's progress. */
  requirement: string;
  /** The tile's hint: how it was got, or every way to get it. */
  how: string;
};

export type ShopSort = "price" | "price-desc" | "name";
export type ShopFilter = {
  shelf: ShopShelfId | "all";
  rarities: readonly PackRarity[];
  /** Only what the balance covers. */
  affordable: boolean;
  showOwned: boolean;
  query: string;
  sort: ShopSort;
};
export const NO_SHOP_FILTER: ShopFilter = {
  shelf: "all",
  rarities: [],
  affordable: false,
  showOwned: false,
  query: "",
  sort: "price",
};

const OWN_NAME = new Set(["item", "title", "border", "name_style", "card_style", "background"]);

/** What the shop calls an item: its own name when it has one (pack items too), else "Crown hat", "Fox pet". */
export const shopName = (item: ShopItem): string =>
  OWN_NAME.has(item.kind) || packItem(item.key) ? item.name : partLabel(item.kind as UnlockField, item.value);

/** The Collection's id of a shop item (gadgets are listed as `gadget:`), and back. */
export const shopKeyOf = (collectionId: string): string => collectionId.replace(/^gadget:/, "item:");

export function shopEntries(me: CollectionMe): ShopEntry[] {
  const rows = new Map(
    [
      ...me.cosmetics.map((row) => [shopKeyOf(row.id), row] as const),
      ...(["border", "name_style", "card_style", "background"] as const).flatMap((kind) =>
        me[kind].map((row) => [`${kind}:${row.id}`, row] as const),
      ),
    ].map(([key, row]) => [key, row]),
  );
  const how = howFor(me);
  return SHOP_ITEMS.flatMap((item) => {
    const row = rows.get(item.key);
    // Not listed by the server (an older one, or an item it does not know): it cannot be sold.
    if (!row) return [];
    return [
      {
        ...item,
        name: shopName(item),
        owned: row.owned,
        worn: row.equipped,
        requirement: row.requirement,
        how: how(row),
      },
    ];
  });
}

const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function filterShop(entries: readonly ShopEntry[], filter: ShopFilter, coins: number): ShopEntry[] {
  const words = fold(filter.query).split(/\s+/).filter(Boolean);
  const byName = (a: ShopEntry, b: ShopEntry) => a.name.localeCompare(b.name);
  return entries
    .filter(
      (e) =>
        (filter.shelf === "all" || e.shelf === filter.shelf) &&
        (filter.rarities.length === 0 || filter.rarities.includes(shopRarity(e.rarity))) &&
        (filter.showOwned || !e.owned) &&
        (!filter.affordable || e.owned || e.price <= coins) &&
        words.every((word) => fold(`${e.name} ${e.kind} ${e.rarity}`).includes(word)),
    )
    .sort((a, b) =>
      filter.sort === "name"
        ? byName(a, b)
        : (filter.sort === "price" ? a.price - b.price : b.price - a.price) || byName(a, b),
    );
}
