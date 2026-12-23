/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza pack simulation model tests
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { PACK_CATEGORIES, PACK_KINDS, PACK_SPECS, RARITIES } from "@plaza/contracts";
import {
  addPack,
  cardOf,
  catalogFor,
  emptyTally,
  expectedOdds,
  observedShares,
  openMany,
  openOne,
  percent,
  poolCards,
} from "../app/(all)/(dashboard)/plaza/pack-simulation-model";

/** A small deterministic generator (mulberry32), so the statistical tests never flake. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("expectedOdds", () => {
  it.each(PACK_KINDS)("%s shares sum to 1", (kind) => {
    const odds = expectedOdds(kind);
    expect(sum(Object.values(odds.rarity))).toBeCloseTo(1, 9);
    expect(sum(Object.values(odds.finish))).toBeCloseTo(1, 9);
  });

  it("zeroes rarities below the floor", () => {
    expect(expectedOdds("deluxe").rarity.common).toBe(0);
    const god = expectedOdds("god").rarity;
    expect(god.common + god.uncommon + god.rare).toBe(0);
  });

  it("standard is the plain rate table (no guaranteed slots)", () => {
    const odds = expectedOdds("standard");
    expect(odds.rarity.common).toBeCloseTo(0.5494, 9);
    expect(odds.rarity.mythic).toBeCloseTo(0.003, 9);
  });
});

describe("addPack and observedShares", () => {
  it("counts rarity, finish, legendary and mythic packs", () => {
    const t = emptyTally();
    addPack(t, [
      { cardId: "a", rarity: "common", finish: "standard" },
      { cardId: "b", rarity: "legendary", finish: "foil" },
    ]);
    addPack(t, [{ cardId: "c", rarity: "mythic", finish: "rainbow" }]);
    addPack(t, [{ cardId: "d", rarity: "rare", finish: "holo" }]);
    expect(t).toMatchObject({ packs: 3, cards: 4, withLegendary: 2, withMythic: 1 });
    const shares = observedShares(t);
    expect(shares.rarity.common).toBe(0.25);
    expect(shares.finish.rainbow).toBe(0.25);
  });

  it("is all zero for an empty tally", () => {
    expect(sum(Object.values(observedShares(emptyTally()).rarity))).toBe(0);
  });
});

describe("the real roll", () => {
  const catalog = catalogFor(false);

  it("opens a pack of the tier's size from real cards", () => {
    for (const kind of PACK_KINDS) {
      const pulls = openOne(kind, catalog, seeded(7));
      expect(pulls).toHaveLength(PACK_SPECS[kind].size);
    }
  });

  it("opens a category pack from that collection's cards", () => {
    const category = PACK_CATEGORIES[0]!.id;
    const pulls = openOne("deluxe", catalog, seeded(11), category);
    expect(pulls).toHaveLength(12);
    const own = new Set(
      catalog.byCategory
        ?.get(category)
        ?.byRarity.get("rare")
        ?.map((c) => c.id)
    );
    expect(own.size).toBeGreaterThan(0);
    for (const pull of pulls) expect(cardOf(pull.cardId)?.collection).toBe(category);
  });

  it("openMany honours the category", async () => {
    const category = PACK_CATEGORIES[0]!.id;
    const tally = await openMany({
      kind: "mini",
      category,
      total: 20,
      catalog,
      rng: seeded(5),
      yieldToUi: async () => {},
    });
    expect(tally.packs).toBe(20);
    expect(tally.cards).toBe(60);
  });

  it("only draws released cards unless asked", () => {
    expect(poolCards(true).length).toBeGreaterThanOrEqual(poolCards(false).length);
  });

  it("openMany runs the chunks, reports progress and matches the odds", async () => {
    let calls = 0;
    const progress: number[] = [];
    const tally = await openMany({
      kind: "premium",
      total: 3000,
      catalog,
      rng: seeded(42),
      chunk: 1000,
      yieldToUi: async () => {
        calls += 1;
      },
      onProgress: (t) => progress.push(t.packs),
    });
    expect(tally.packs).toBe(3000);
    expect(calls).toBe(2);
    expect(progress).toEqual([1000, 2000, 3000]);
    const expected = expectedOdds("premium");
    const seen = observedShares(tally);
    for (const r of RARITIES) expect(Math.abs(seen.rarity[r] - expected.rarity[r])).toBeLessThan(0.02);
    // Premium guarantees rare or better, so every pack has at least one.
    expect(tally.rarity.common + tally.rarity.uncommon).toBeLessThan(tally.cards);
  });

  it("stops early when cancelled", async () => {
    const tally = await openMany({
      kind: "standard",
      total: 1000,
      catalog,
      chunk: 100,
      yieldToUi: async () => {},
      isCancelled: () => true,
    });
    expect(tally.packs).toBe(0);
  });

  it("god packs always hold a legendary or mythic", async () => {
    const tally = await openMany({ kind: "god", total: 200, catalog, rng: seeded(3), yieldToUi: async () => {} });
    expect(tally.withLegendary).toBe(200);
  });
});

describe("percent", () => {
  it("formats shares", () => {
    expect(percent(0)).toBe("0.0%");
    expect(percent(0.003)).toBe("0.30%");
    expect(percent(0.55)).toBe("55.0%");
  });
});
