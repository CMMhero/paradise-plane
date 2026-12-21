/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza pack tiers for the God Mode pack forms
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPlazaPackKind, TPlazaPackLevel } from "@plane/types";

export const PACK_TIERS: { kind: TPlazaPackKind; rank: string; name: string; cards: number; hint: string }[] = [
  { kind: "standard", rank: "Bronze", name: "Standard pack", cards: 5, hint: "Any rarity" },
  { kind: "premium", rank: "Silver", name: "Premium pack", cards: 6, hint: "Guaranteed rare or better" },
  { kind: "deluxe", rank: "Gold", name: "Deluxe pack", cards: 6, hint: "No commons, guaranteed epic or better" },
  { kind: "elite", rank: "Platinum", name: "Elite pack", cards: 7, hint: "Guaranteed legendary or better" },
  { kind: "god", rank: "God", name: "God Pack", cards: 8, hint: "All epic or better, 2 legendary or better" },
];

export const tierOf = (kind: string) => PACK_TIERS.find((t) => t.kind === kind) ?? PACK_TIERS[0];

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
