/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza pack tiers for the God Mode pack forms
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { PACK_CATEGORIES, PACK_KINDS, PACK_SPECS, packSummary, type PackCategory } from "@plaza/contracts";
import type { TPlazaPackCategory, TPlazaPackKind, TPlazaPackLevel } from "@plane/types";

export type PackTier = {
  kind: TPlazaPackKind;
  /** The material, Bronze to God. */
  rank: string;
  name: string;
  /** XS to XL, or "God" for the pack outside the size ladder. */
  size: string;
  cards: number;
  hint: string;
};

/** Every pack kind, smallest first, read from Plaza's own specs so the counts never drift. */
export const PACK_TIERS: PackTier[] = PACK_KINDS.map((kind) => {
  const spec = PACK_SPECS[kind];
  return { kind, rank: spec.tier, name: spec.label, size: spec.sizeLabel, cards: spec.size, hint: spec.hint };
});

export const tierOf = (kind: string): PackTier => PACK_TIERS.find((t) => t.kind === kind) ?? PACK_TIERS[1]!;

/** "Standard pack, S, 5 cards" for the kind selects. */
export const tierOptionLabel = (t: PackTier): string =>
  t.size === "God" ? `${t.name}, ${t.cards} cards` : `${t.name}, ${t.size}, ${t.cards} cards`;

/** Category choices for the pickers: Mixed (null) first, then the released collections. */
export const CATEGORY_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Mixed" },
  ...PACK_CATEGORIES.map((c) => ({ value: c.id, label: c.name })),
];

/** A select value ("" is Mixed) as the category the API takes. */
export const categoryFromValue = (value: string): TPlazaPackCategory => (value === "" ? null : value);

/** "Flanges pack, L, 12 cards" for a kind and category, as Plaza words it. */
export const packLine = (kind: TPlazaPackKind, category?: TPlazaPackCategory): string =>
  packSummary(kind, (category ?? null) as PackCategory);

export const LEVEL_NAMES: Record<TPlazaPackLevel, string> = {
  staff: "Staff",
  leader: "Leader",
  supervisor: "Supervisor",
  assistant_manager: "Assistant manager",
  manager: "Manager",
  branch_manager: "Branch manager",
  secretary: "Secretary",
  director: "Director",
};

export const errorText = (e: unknown): string | null =>
  typeof (e as { error?: unknown })?.error === "string" ? (e as { error: string }).error : null;
