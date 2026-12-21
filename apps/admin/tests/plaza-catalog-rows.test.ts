/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza collectibles catalog rows
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import type { TPlazaCatalogItem } from "@plane/types";
import { catalogShare, filterCatalogItems } from "../app/(all)/(dashboard)/plaza/plaza-catalog-rows";

const row = (over: Partial<TPlazaCatalogItem>): TPlazaCatalogItem => ({
  id: "x",
  category: "border",
  group: null,
  series: null,
  name: "X",
  rarity: "rare",
  tier: null,
  requirement: "Level 8",
  released: true,
  hidden: false,
  animated: false,
  owned_by: 0,
  owned_pct: 0,
  emoji: null,
  note: null,
  card: null,
  tiers: [],
  pack: null,
  ...over,
});

const items = [
  row({ id: "rare", name: "Duplex ring", owned_by: 3, owned_pct: 0.25 }),
  row({ id: "mythic", name: "Titanium ring", rarity: "mythic", requirement: "Level 18", owned_by: 0 }),
  row({ id: "gold", category: "covers", name: "Gold", released: false, requirement: "Coming with Wrapped" }),
];

describe("plaza catalog rows", () => {
  it("keeps one category and searches name and requirement", () => {
    expect(filterCatalogItems(items, { category: "border", query: "", owned: "all" })).toHaveLength(2);
    expect(filterCatalogItems(items, { category: "border", query: "level 18", owned: "all" }).map((i) => i.id)).toEqual(
      ["mythic"]
    );
    expect(filterCatalogItems(items, { category: "covers", query: "wrapped", owned: "all" })).toHaveLength(1);
  });

  it("separates owned from owned by nobody, and an unreleased item is never 'nobody'", () => {
    expect(filterCatalogItems(items, { category: "border", query: "", owned: "owned" }).map((i) => i.id)).toEqual([
      "rare",
    ]);
    expect(filterCatalogItems(items, { category: "border", query: "", owned: "nobody" }).map((i) => i.id)).toEqual([
      "mythic",
    ]);
    expect(filterCatalogItems(items, { category: "covers", query: "", owned: "nobody" })).toHaveLength(0);
  });

  it("rounds the share without hiding a real owner", () => {
    expect(catalogShare(0.004, 1)).toBe("<1%");
    expect(catalogShare(0.456, 5)).toBe("46%");
    expect(catalogShare(0, 0)).toBe("0%");
  });
});
