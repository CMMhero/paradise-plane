import {
  PACK_KINDS,
  type Achievement,
  type CollectionItem,
  type CollectionProgress,
  type PackKind,
  type UnlockRule,
} from "@plaza/contracts";
import { RARITY_INFO, type Rarity } from "../../components/cards/card-model";

/** The sections that hold gated items the hub can equip (`cosmetics` are worn in the lobby instead). */
export const STYLE_KINDS = ["border", "name_style", "card_style", "background"] as const;
export type StyleKind = (typeof STYLE_KINDS)[number];

export const PROGRESS_SECTIONS = [
  "cards",
  "cosmetics",
  "border",
  "name_style",
  "card_style",
  "background",
  "achievements",
] as const;

/** An item with its owned/worn state resolved for what is on screen (real, or simulated). */
export type ViewItem = CollectionItem & { field?: string; value?: string };

/**
 * Re-judges items. In the simulation `isOpen` (the simulated context) decides `owned`; otherwise the
 * server's answer stands. `wornId`, when given, replaces the server's `equipped` flag.
 */
export function resolveItems<T extends CollectionItem>(
  items: readonly T[],
  options: { simulated: boolean; isOpen: (rules: readonly UnlockRule[]) => boolean; wornId?: string },
): T[] {
  return items.map((item) => ({
    ...item,
    owned: options.simulated ? options.isOpen(item.rules) : item.owned,
    equipped: options.wornId === undefined ? item.equipped : item.id === options.wornId,
  }));
}

/** Whether the person holds an achievement (its first tier), or pretends to in the simulation. */
export function achievementHeld(
  achievement: Achievement,
  sim: { active: boolean; unlockAll: boolean; badges: readonly string[] },
): boolean {
  if (achievement.tiers.some((tier) => tier.awarded_at !== null)) return true;
  return sim.active && (sim.unlockAll || sim.badges.includes(achievement.code));
}

export const countOwned = (items: readonly { owned: boolean }[]): CollectionProgress => ({
  owned: items.filter((item) => item.owned).length,
  total: items.length,
});

/** `owned / total` in 0..1; an empty section reads as complete. */
export const fraction = (progress: CollectionProgress) => (progress.total === 0 ? 1 : progress.owned / progress.total);

/** The one overall number: every section counted once, owned over total. */
export function overallCompletion(sections: Record<string, CollectionProgress>): number {
  let owned = 0;
  let total = 0;
  for (const key of PROGRESS_SECTIONS) {
    const part = sections[key];
    if (!part) continue;
    owned += part.owned;
    total += part.total;
  }
  return total === 0 ? 0 : owned / total;
}

export const percent = (value: number) => `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;

/** The cards' rarity colour, so the hub reads in the same scale as the binder. */
export const rarityColor = (rarity: Rarity) => RARITY_INFO[rarity].color;
export const rarityLabel = (rarity: Rarity) => RARITY_INFO[rarity].label;

export type PackCounts = { kind: PackKind; count: number }[];

/** Waiting packs per kind, empty kinds left out. */
export function packCounts(byKind: Partial<Record<PackKind, number>>): PackCounts {
  return PACK_KINDS.flatMap((kind) => {
    const count = byKind[kind] ?? 0;
    return count > 0 ? [{ kind, count }] : [];
  });
}
