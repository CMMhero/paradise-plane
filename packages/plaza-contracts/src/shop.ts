import { z } from "zod";
import type { Rarity } from "./cards.ts";
import { rulesPrice, type UnlockRule } from "./collection-unlocks.ts";
import { COSMETIC_KINDS, COSMETICS, TITLES } from "./cosmetics.ts";
import { packItem, PACK_RARITIES } from "./item-pack-pool.ts";
import { INVENTORY_ITEMS } from "./lobby-inventory.ts";
import { allUnlockPairs, unlockRules } from "./lobby-unlocks.ts";
import type { LobbyAvatar } from "./lobby.ts";
import { lookRarity } from "./unlock-ways.ts";

/*
 * The coin shop (2.46): one item bought directly, next to the packs. What is sold and for how much
 * comes from the rules (`waysOf` adds a `shop` rule), so an item added anywhere is sold without a line
 * here. Buying writes the same `item_owned` row a pack draw does, so every gate that knows pack items
 * (avatar save, styles, titles, the inventory grant) knows a bought one.
 */

/** The shelves of the shop, in order, with the item kinds (`<kind>:`) on each. */
export const SHOP_SHELVES = [
  { id: "clothes", name: "Clothes", kinds: ["outfit", "pants", "shoes"] },
  { id: "hats", name: "Hats, glasses and masks", kinds: ["hat", "glasses", "face_mask"] },
  { id: "hair", name: "Hair", kinds: ["hair", "hair_color", "beard"] },
  {
    id: "face",
    name: "Face and body",
    kinds: ["shape", "eyes", "eye_color", "brows", "nose", "mouth", "cheeks", "ears"],
  },
  { id: "extras", name: "Extras", kinds: ["extra"] },
  { id: "pets", name: "Pets and auras", kinds: ["pet", "pet_coat", "pet_extra", "aura"] },
  { id: "lobby", name: "Chat bubbles and arrivals", kinds: ["chat_bubble", "arrival"] },
  { id: "gadgets", name: "Gadgets", kinds: ["item"] },
  { id: "profile", name: "Profile styles", kinds: ["border", "name_style", "card_style", "background"] },
  { id: "titles", name: "Titles", kinds: ["title"] },
] as const;
export type ShopShelfId = (typeof SHOP_SHELVES)[number]["id"];

export type ShopItem = {
  /** `hat:crown`, `border:shimmer`, `title:torque-boss`, `item:kite`. */
  key: string;
  kind: string;
  value: string;
  name: string;
  rarity: Rarity;
  price: number;
  shelf: ShopShelfId;
  /** Every way in, the shop included. */
  rules: readonly UnlockRule[];
};

const shelfOf = (kind: string): ShopShelfId =>
  SHOP_SHELVES.find((shelf) => (shelf.kinds as readonly string[]).includes(kind))?.id ?? "extras";

const words = (value: string) => value.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase());

const sold = (kind: string, value: string, name: string, rarity: Rarity, rules: readonly UnlockRule[]): ShopItem[] => {
  const price = rulesPrice(rules);
  if (price === null) return [];
  return [{ key: `${kind}:${value}`, kind, value, name, rarity, price, shelf: shelfOf(kind), rules }];
};

/** Everything the shop sells one by one. */
export const SHOP_ITEMS: readonly ShopItem[] = [
  ...allUnlockPairs().flatMap(({ field, value }) => {
    const rules = unlockRules(field, value as LobbyAvatar[typeof field]);
    const name = packItem(`${field}:${value}`)?.name ?? words(value);
    return sold(field, value, name, lookRarity(rules), rules);
  }),
  ...INVENTORY_ITEMS.flatMap((def) => sold("item", def.id, def.name, def.rarity, def.rules)),
  ...COSMETIC_KINDS.flatMap((kind) =>
    COSMETICS[kind].flatMap((def) => sold(kind, def.id, def.name, def.rarity, def.rules)),
  ),
  ...TITLES.flatMap((def) => sold("title", def.id, def.name, def.rarity, def.rules)),
];

const BY_KEY = new Map(SHOP_ITEMS.map((item) => [item.key, item]));
export const shopItem = (key: string): ShopItem | undefined => BY_KEY.get(key);

/** The rarity a price sits at, for the shop's filter (everything above legendary counts as legendary). */
export const shopRarity = (rarity: Rarity): (typeof PACK_RARITIES)[number] =>
  PACK_RARITIES.find((r) => r === rarity) ?? "legendary";

// REST

/**
 * `POST /api/packs/buy`: buy one item. `request_id` makes a retry or a double click buy once (the
 * second call answers `created: false`). 409 `{error: "coins"}` when short, `{error: "owned"}` when the
 * person already has it (drawn, bought or earned), 404 for a key that is not sold.
 */
export const BuyItem = z.object({ item: z.string().min(1).max(80), request_id: z.uuid() });
export type BuyItem = z.infer<typeof BuyItem>;
export const BoughtItem = z.object({
  item: z.string(),
  price: z.int().nonnegative(),
  coins: z.int(),
  created: z.boolean(),
});
export type BoughtItem = z.infer<typeof BoughtItem>;
