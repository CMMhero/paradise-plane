/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: God Mode pack tier helpers tests
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { PACK_KINDS, PACK_SPECS } from "@plaza/contracts";
import {
  CATEGORY_OPTIONS,
  PACK_TIERS,
  categoryFromValue,
  giftHint,
  giftLine,
  isItemPack,
  packLine,
  tierOf,
  tierOptionLabel,
} from "../app/(all)/(dashboard)/plaza/pack-tiers";

describe("PACK_TIERS", () => {
  it("lists every Plaza kind, smallest first, with Plaza's own counts and sizes", () => {
    expect(PACK_TIERS.map((t) => t.kind)).toEqual([...PACK_KINDS]);
    expect(PACK_TIERS.map((t) => t.size)).toEqual(["XS", "S", "M", "L", "XL", "God"]);
    for (const t of PACK_TIERS) expect(t.cards).toBe(PACK_SPECS[t.kind].size);
  });

  it("falls back to standard for an unknown kind", () => {
    expect(tierOf("nope").kind).toBe("standard");
    expect(tierOf("mini").cards).toBe(3);
  });

  it("labels select options with the size letter", () => {
    expect(tierOptionLabel(tierOf("deluxe"))).toBe("Deluxe pack, L, 12 cards");
    expect(tierOptionLabel(tierOf("god"))).toBe("God Pack, 10 cards");
  });
});

describe("categories", () => {
  it("starts with Mixed as the empty value", () => {
    expect(CATEGORY_OPTIONS[0]).toEqual({ value: "", label: "Mixed" });
    expect(CATEGORY_OPTIONS.length).toBeGreaterThan(1);
  });

  it("maps the select value to the API category", () => {
    expect(categoryFromValue("")).toBeNull();
    expect(categoryFromValue("flanges")).toBe("flanges");
  });

  it("words a pack by size and category", () => {
    const [, first] = CATEGORY_OPTIONS;
    expect(packLine("deluxe", first!.value)).toBe(`${first!.label} pack, L, 12 cards`);
    expect(packLine("standard", null)).toBe("Standard pack, S, 5 cards");
    expect(packLine("god")).toBe("God Pack, 10 cards");
  });
});

describe("gifts", () => {
  it("words card packs and item packs", () => {
    expect(giftLine("standard", null)).toBe("Standard pack, S, 5 cards");
    expect(giftLine("wardrobe")).toBe("Wardrobe pack, 3 items");
    expect(isItemPack("gadget")).toBe(true);
    expect(isItemPack("god")).toBe(false);
    expect(giftHint("style")).toContain("Borders");
  });
});
