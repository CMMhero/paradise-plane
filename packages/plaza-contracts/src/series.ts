import { COLLECTIONS, SERIES_1, ART_SPECS, type CardDef, type CollectionId } from "./cards.ts";
import { ART_SPECS_3, SERIES_3 } from "./cards-series3.ts";
import { ART_SPECS_2, SERIES_2, SERIES_2_COLLECTIONS } from "./cards-series2.ts";

/*
 * The series registry. Series 1 is frozen; a new series is a new `cards-seriesN.ts` plus one entry here.
 *
 * - `released` is the switch. Packs only draw from, and the book only shows, released series. Flip
 *   `SERIES_2_RELEASED` at release time (one constant, one commit). Cards of an unreleased series stay
 *   resolvable (`ALL_CARD_BY_ID`) so nobody's stored data is ever orphaned.
 * - Packs draw from every released series at once, with equal per-card weight inside a rarity (the rarity
 *   and finish rates do not change), so a new series dilutes older cards a little instead of adding packs.
 */

/** Switch Series 2 "Desk & Office" on at release time. */
export const SERIES_2_RELEASED = true;

export type SeriesDef = {
  id: string;
  /** Card id prefix: `S1-`, `S2-`. */
  prefix: string;
  name: string;
  released: boolean;
  collections: readonly { id: CollectionId; name: string }[];
  cards: readonly CardDef[];
  artSpecs: Readonly<Record<string, { model: string; mat: string }>>;
};

export const SERIES: readonly SeriesDef[] = [
  {
    id: "s1",
    prefix: "S1-",
    name: "Series 1",
    released: true,
    collections: COLLECTIONS,
    cards: SERIES_1,
    artSpecs: ART_SPECS,
  },
  {
    id: "s2",
    prefix: "S2-",
    name: "Series 2: Desk & Office",
    released: SERIES_2_RELEASED,
    collections: SERIES_2_COLLECTIONS,
    cards: SERIES_2,
    artSpecs: ART_SPECS_2,
  },
  {
    id: "s3",
    prefix: "S3-",
    name: "Series 3: Exotic Service",
    released: true,
    // Files under the Series 1 collections.
    collections: [],
    cards: SERIES_3,
    artSpecs: ART_SPECS_3,
  },
];

export const RELEASED_SERIES: readonly SeriesDef[] = SERIES.filter((s) => s.released);
/** The cards packs draw from and the book lists, in series then card order. */
export const ACTIVE_CARDS: readonly CardDef[] = RELEASED_SERIES.flatMap((s) => s.cards);
/** The collections the book shows, in series order. */
export const ACTIVE_COLLECTIONS: readonly { id: CollectionId; name: string }[] = RELEASED_SERIES.flatMap(
  (s) => s.collections,
);
/** Every card of every series, released or not: for looking a stored card id up. */
export const ALL_CARD_BY_ID: ReadonlyMap<string, CardDef> = new Map(
  SERIES.flatMap((s) => s.cards).map((c) => [c.id, c]),
);
/** Art files of every series: what the build-time render script draws. */
export const ALL_ART_SPECS: Readonly<Record<string, { model: string; mat: string }>> = Object.assign(
  {},
  ...SERIES.map((s) => s.artSpecs),
);
