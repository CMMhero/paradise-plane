/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza pack simulation model (pure, God Mode only)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import {
  ALL_CARD_BY_ID,
  COLLECTIONS,
  FINISHES,
  FIXED_FINISH,
  PACK_SPECS,
  RARITIES,
  SERIES,
  SERIES_2_COLLECTIONS,
  makeCatalog,
  ratesFrom,
  rollPackOf,
  type Catalog,
  type CardDef,
  type Finish,
  type PackCategory,
  type PackKind,
  type Pull,
  type Rarity,
  type Rng,
} from "@plaza/contracts";

/*
 * Everything here is the real roll from `@plaza/contracts` (`rollPackOf` and `PACK_SPECS`) over
 * the real catalog. Nothing is saved and nothing calls the network; the only thing this file adds
 * is bookkeeping: the tally, the odds the tier promises, and a chunked runner.
 */

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#aab2bd",
  uncommon: "#4fae7a",
  rare: "#4b8fe0",
  epic: "#a46be8",
  legendary: "#f0b94a",
  mythic: "#ff9ad5",
  exotic: "#2fd6c3",
  class2500: "#ff5a36",
};

export const COLLECTION_NAME: ReadonlyMap<string, string> = new Map(
  [...COLLECTIONS, ...SERIES_2_COLLECTIONS].map((c) => [c.id, c.name])
);

export const BATCH_SIZES = [100, 1000, 10000] as const;

/** True while at least one series is not released yet, so the "include unreleased" switch means something. */
export const HAS_UNRELEASED_SERIES = SERIES.some((s) => !s.released);

/** The cards a roll draws from: released series only, or every series. */
export function poolCards(includeUnreleased: boolean): readonly CardDef[] {
  return SERIES.filter((s) => includeUnreleased || s.released).flatMap((s) => s.cards);
}

export const catalogFor = (includeUnreleased: boolean): Catalog => makeCatalog(poolCards(includeUnreleased));

export const cardOf = (id: string): CardDef | undefined => ALL_CARD_BY_ID.get(id);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const rarityLabel = (rarity: Rarity) => cap(rarity);
export const finishLabel = (finish: Finish) => cap(finish);

export type Odds = { rarity: Record<Rarity, number>; finish: Record<Finish, number> };

const zeroRarity = (): Record<Rarity, number> =>
  Object.fromEntries(RARITIES.map((r) => [r, 0])) as Record<Rarity, number>;
const zeroFinish = (): Record<Finish, number> =>
  Object.fromEntries(FINISHES.map((f) => [f, 0])) as Record<Finish, number>;

/** The odds a tier promises, as shares (0 to 1) of all cards: the slot mix (floor and guaranteed slots) averaged over the pack. */
export function expectedOdds(kind: PackKind): Odds {
  const spec = PACK_SPECS[kind];
  const rarity = zeroRarity();
  const finish = zeroFinish();
  const base = ratesFrom(spec.rates, spec.floor);
  for (let slot = 0; slot < spec.size; slot += 1) {
    const guaranteed = spec.guaranteed !== null && slot >= spec.size - spec.guaranteed.slots;
    const rates = guaranteed ? ratesFrom(spec.rates, spec.guaranteed!.rarity) : base;
    const total = RARITIES.reduce((sum, r) => sum + rates[r], 0);
    if (total <= 0) continue;
    for (const r of RARITIES) {
      const p = rates[r] / total / spec.size;
      rarity[r] += p;
      const fixed = FIXED_FINISH[r];
      if (fixed) {
        finish[fixed] += p;
        continue;
      }
      const { special, holo, foil } = spec.finish;
      finish.special += (p * special) / 100;
      finish.holo += (p * holo) / 100;
      finish.foil += (p * foil) / 100;
      finish.standard += (p * (100 - special - holo - foil)) / 100;
    }
  }
  return { rarity, finish };
}

export type Tally = {
  packs: number;
  cards: number;
  rarity: Record<Rarity, number>;
  finish: Record<Finish, number>;
  /** Packs holding at least one legendary card or better. */
  withLegendary: number;
  /** Packs holding at least one mythic card or better. */
  withMythic: number;
};

export const emptyTally = (): Tally => ({
  packs: 0,
  cards: 0,
  rarity: zeroRarity(),
  finish: zeroFinish(),
  withLegendary: 0,
  withMythic: 0,
});

/** Adds one opened pack to `tally` (in place). */
export function addPack(tally: Tally, pulls: readonly Pull[]): Tally {
  tally.packs += 1;
  tally.cards += pulls.length;
  let legendary = false;
  let mythic = false;
  for (const pull of pulls) {
    tally.rarity[pull.rarity] += 1;
    tally.finish[pull.finish] += 1;
    const rank = RARITIES.indexOf(pull.rarity);
    if (rank >= RARITIES.indexOf("mythic")) mythic = true;
    if (rank >= RARITIES.indexOf("legendary")) legendary = true;
  }
  if (legendary) tally.withLegendary += 1;
  if (mythic) tally.withMythic += 1;
  return tally;
}

/** Observed shares (0 to 1) of all cards seen. All zero for an empty tally. */
export function observedShares(tally: Tally): Odds {
  const share = <K extends string>(counts: Record<K, number>, keys: readonly K[]) =>
    Object.fromEntries(keys.map((k) => [k, tally.cards > 0 ? counts[k] / tally.cards : 0])) as Record<K, number>;
  return { rarity: share(tally.rarity, RARITIES), finish: share(tally.finish, FINISHES) };
}

export const percent = (share: number): string => {
  const p = share * 100;
  return `${p >= 10 || p === 0 ? p.toFixed(1) : p.toFixed(2)}%`;
};

export const packShare = (tally: Tally, count: number): number => (tally.packs > 0 ? count / tally.packs : 0);

/** One pretend pack: the real roll with the browser's `Math.random`. */
export const openOne = (
  kind: PackKind,
  catalog: Catalog,
  rng: Rng = Math.random,
  category: PackCategory = null
): Pull[] => rollPackOf(kind, rng, catalog, { category });

/**
 * Opens `total` packs in slices of `chunk`, awaiting `yieldToUi` between slices so the page stays
 * responsive. `onProgress` gets the running tally after each slice; stops early when `isCancelled`.
 */
export async function openMany(opts: {
  kind: PackKind;
  /** The collection to draw from; null or absent is Mixed. */
  category?: PackCategory;
  total: number;
  catalog: Catalog;
  rng?: Rng;
  chunk?: number;
  yieldToUi?: () => Promise<void>;
  onProgress?: (tally: Tally) => void;
  isCancelled?: () => boolean;
}): Promise<Tally> {
  const { kind, category = null, total, catalog, rng = Math.random, chunk = 250, onProgress, isCancelled } = opts;
  const yieldToUi = opts.yieldToUi ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const tally = emptyTally();
  while (tally.packs < total) {
    if (isCancelled?.()) break;
    const stop = Math.min(total, tally.packs + chunk);
    while (tally.packs < stop) addPack(tally, rollPackOf(kind, rng, catalog, { category }));
    onProgress?.(tally);
    // oxlint-disable-next-line no-await-in-loop -- the loop yields on purpose, so the UI stays alive
    if (tally.packs < total) await yieldToUi();
  }
  return tally;
}
