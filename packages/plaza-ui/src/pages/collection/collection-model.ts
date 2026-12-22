import {
  PACK_KINDS,
  type Achievement,
  type CollectionItem,
  type CollectionProgress,
  type PackCategory,
  type PackKind,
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

/** A collection item as the hub shows it. */
export type ViewItem = CollectionItem & { field?: string; value?: string };

/** Whether the person holds an achievement (any tier awarded). */
export const achievementHeld = (achievement: Achievement): boolean =>
  achievement.tiers.some((tier) => tier.awarded_at !== null);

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

export type PackCounts = { kind: PackKind; count: number; category?: PackCategory }[];

/** Waiting packs grouped by kind and category (Mixed first), biggest tier first within a category. */
export function packGroups(packs: readonly { kind: PackKind; category: PackCategory }[]): PackCounts {
  const groups = new Map<string, { kind: PackKind; category: PackCategory; count: number }>();
  for (const { kind, category } of packs) {
    const key = `${category ?? ""}|${kind}`;
    const group = groups.get(key) ?? { kind, category, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) =>
      (a.category ?? "").localeCompare(b.category ?? "") || PACK_KINDS.indexOf(a.kind) - PACK_KINDS.indexOf(b.kind),
  );
}

/** Waiting packs per kind, empty kinds left out. */
export function packCounts(byKind: Partial<Record<PackKind, number>>): PackCounts {
  return PACK_KINDS.flatMap((kind) => {
    const count = byKind[kind] ?? 0;
    return count > 0 ? [{ kind, count }] : [];
  });
}
