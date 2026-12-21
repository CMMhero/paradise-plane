/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: row filtering for the Plaza collectibles catalog
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPlazaCatalogCategoryId, TPlazaCatalogItem } from "@plane/types";

export type OwnedFilter = "all" | "owned" | "nobody";

/** The share as "12%", and "<1%" for a sliver so a real owner never reads as zero. */
export const catalogShare = (pct: number, owners: number): string =>
  owners > 0 && pct < 0.01 ? "<1%" : `${Math.round(pct * 100)}%`;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();

/** One category's rows, narrowed by a search over name, group, series and requirement, and by who owns them. */
export function filterCatalogItems(
  items: readonly TPlazaCatalogItem[],
  { category, query, owned }: { category: TPlazaCatalogCategoryId; query: string; owned: OwnedFilter }
): TPlazaCatalogItem[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (item.category !== category) return false;
    if (owned === "owned" && !((item.owned_by ?? 0) > 0)) return false;
    if (owned === "nobody" && !(item.released && item.owned_by === 0)) return false;
    if (tokens.length === 0) return true;
    const text = normalize(
      [
        item.name,
        item.group ?? "",
        item.series ?? "",
        item.requirement,
        item.rarity ?? "",
        item.released ? "" : "not released",
      ].join(" ")
    );
    return tokens.every((token) => text.includes(token));
  });
}
