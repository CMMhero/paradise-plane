import { lookRarity, RARITIES, unlockRules, type LobbyAvatar, type Rarity, type UnlockField } from "@plaza/contracts";

/** What the part grids show: everything, what you own, or what is still locked, in one rarity or all. */
export type LookFilter = { own: "all" | "owned" | "locked"; rarity: Rarity | "any" };
export const NO_FILTER: LookFilter = { own: "all", rarity: "any" };

/** The rarities a look part can have, lowest first. */
export const LOOK_RARITIES: readonly Rarity[] = RARITIES.filter((rarity) =>
  ["common", "uncommon", "rare", "epic", "legendary", "mythic"].includes(rarity),
);

export const rarityOfPart = (field: UnlockField, value: string): Rarity =>
  lookRarity(unlockRules(field, value as LobbyAvatar[typeof field]));

/** Whether a part passes. What you have on always shows, so its grid never looks unpicked. */
export function passesFilter(
  part: { locked: boolean; worn: boolean; rarity: () => Rarity },
  { own, rarity }: LookFilter,
): boolean {
  if (part.worn) return true;
  if (own !== "all" && part.locked !== (own === "locked")) return false;
  return rarity === "any" || part.rarity() === rarity;
}

export const filterCount = (filter: LookFilter): number =>
  (filter.own === "all" ? 0 : 1) + (filter.rarity === "any" ? 0 : 1);
