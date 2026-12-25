import { COLLECTIONS, SERIES_1, ART_SPECS, type CardDef, type CollectionId } from "./cards.ts";
import { ART_SPECS_4, SERIES_4, SERIES_4_COLLECTIONS } from "./cards-series4.ts";
import { ART_SPECS_3, SERIES_3 } from "./cards-series3.ts";
import { ART_SPECS_5, SERIES_5, SERIES_5_COLLECTIONS } from "./cards-series5.ts";
import { ART_SPECS_6, SERIES_6, SERIES_6_COLLECTIONS } from "./cards-series6.ts";
import { ART_SPECS_7, SERIES_7, SERIES_7_COLLECTIONS } from "./cards-series7.ts";
import { ART_SPECS_8, SERIES_8 } from "./cards-series8.ts";
import { ART_SPECS_2, SERIES_2, SERIES_2_COLLECTIONS } from "./cards-series2.ts";

/*
 * The card registry. To people Paradise TCG is one set (2.47): one running number (`cardNo`), grouped by theme
 * (`COLLECTION_GROUPS`). The files behind it stay split into series, and only code sees those: a new series is a
 * new `cards-seriesN.ts` plus one entry at the END of `SERIES`.
 *
 * - `released` is the switch. Packs only draw from, and the book only shows, released series. Flip
 *   `SERIES_2_RELEASED` at release time (one constant, one commit). Cards of an unreleased series stay
 *   resolvable (`ALL_CARD_BY_ID`) so nobody's stored data is ever orphaned.
 * - Packs draw from every released series at once, with equal per-card weight inside a rarity (the rarity
 *   and finish rates do not change), so a new series dilutes older cards a little instead of adding packs.
 */

/** Switch Series 2 "Desk & Office" on at release time. */
export const SERIES_2_RELEASED = true;

/** Switch Series 4 "Gadgets, Tools & Wheels" on. */
export const SERIES_4_RELEASED = true;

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
  {
    id: "s4",
    prefix: "S4-",
    name: "Series 4: Gadgets, Tools & Wheels",
    released: SERIES_4_RELEASED,
    collections: SERIES_4_COLLECTIONS,
    cards: SERIES_4,
    artSpecs: ART_SPECS_4,
  },
  {
    id: "s5",
    prefix: "S5-",
    name: "Stock & Paperwork",
    released: true,
    // Two collections of its own; the rest files under the older ones.
    collections: SERIES_5_COLLECTIONS,
    cards: SERIES_5,
    artSpecs: ART_SPECS_5,
  },
  {
    id: "s6",
    prefix: "S6-",
    name: "Everyday & Raw Steel",
    released: true,
    collections: SERIES_6_COLLECTIONS,
    cards: SERIES_6,
    artSpecs: ART_SPECS_6,
  },
  {
    id: "s7",
    prefix: "S7-",
    name: "Shop & Spares",
    released: true,
    // One collection of its own; the fittings, covers, fasteners and sections file under the older ones.
    collections: SERIES_7_COLLECTIONS,
    cards: SERIES_7,
    artSpecs: ART_SPECS_7,
  },
  {
    id: "s8",
    prefix: "S8-",
    name: "Known by Shape",
    released: true,
    // Phones, foldables and mice file under Gadgets & Power and Desk Gear.
    collections: [],
    cards: SERIES_8,
    artSpecs: ART_SPECS_8,
  },
];

export const RELEASED_SERIES: readonly SeriesDef[] = SERIES.filter((s) => s.released);
/** The cards packs draw from and the book lists, in number order. */
export const ACTIVE_CARDS: readonly CardDef[] = RELEASED_SERIES.flatMap((s) => s.cards);

/** The headings the collections sit under, in book order. */
export const COLLECTION_GROUPS = [
  { id: "steel", name: "Steel" },
  { id: "yard", name: "Yard & Vehicles" },
  { id: "tools", name: "Tools & Gadgets" },
  { id: "office", name: "Office & Everyday" },
  { id: "papers", name: "Papers & Labels" },
] as const;
export type CollectionGroupId = (typeof COLLECTION_GROUPS)[number]["id"];
/** Which heading each collection sits under. The order here is the order of the book, the filter and the pack list. */
export const GROUP_OF_COLLECTION: Record<CollectionId, CollectionGroupId> = {
  fittings: "steel",
  flanges: "steel",
  valves: "steel",
  sealing: "steel",
  pipe: "steel",
  plate: "steel",
  rawstock: "steel",
  yard: "yard",
  vehicles: "yard",
  facility: "yard",
  tools: "tools",
  handtools: "tools",
  gadgets: "tools",
  spares: "tools",
  office: "office",
  safety: "office",
  deskgear: "office",
  everyday: "office",
  breakroom: "office",
  deskfun: "office",
  certs: "papers",
  labels: "papers",
  paperwork: "papers",
  stationery: "papers",
};
const bookPlace = Object.keys(GROUP_OF_COLLECTION);
/** The collections of the released cards, in book order: by heading, then as listed above. */
export const ACTIVE_COLLECTIONS: readonly { id: CollectionId; name: string }[] = RELEASED_SERIES.flatMap(
  (s) => s.collections,
).sort((a, b) => bookPlace.indexOf(a.id) - bookPlace.indexOf(b.id));
/** `ACTIVE_COLLECTIONS` under their headings; a heading with nothing released is left out. */
export const COLLECTIONS_BY_GROUP: readonly {
  id: CollectionGroupId;
  name: string;
  collections: readonly { id: CollectionId; name: string }[];
}[] = COLLECTION_GROUPS.map((group) => ({
  ...group,
  collections: ACTIVE_COLLECTIONS.filter((c) => GROUP_OF_COLLECTION[c.id] === group.id),
})).filter((group) => group.collections.length > 0);

const ALL_CARDS: readonly CardDef[] = SERIES.flatMap((s) => s.cards);
/** Every card of every series, released or not: for looking a stored card id up. */
export const ALL_CARD_BY_ID: ReadonlyMap<string, CardDef> = new Map(ALL_CARDS.map((c) => [c.id, c]));
const NUMBER_OF: ReadonlyMap<string, number> = new Map(ALL_CARDS.map((c, i) => [c.id, i + 1]));
/**
 * The number printed on a card: its place in the whole set, counted through the registry. Not `CardDef.no`, which
 * restarts in every file. Once 2.47.0 has shipped a number never moves, so new cards only go at the very end: a new
 * file, last in `SERIES`. 0 for an id nobody knows.
 */
export const cardNo = (cardId: string): number => NUMBER_OF.get(cardId) ?? 0;
/** Art files of every series: what the build-time render script draws. */
export const ALL_ART_SPECS: Readonly<Record<string, { model: string; mat: string }>> = Object.assign(
  {},
  ...SERIES.map((s) => s.artSpecs),
);
