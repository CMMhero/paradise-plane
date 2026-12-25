import { z } from "zod";
import { ART_SPECS, SERIES_1 } from "./cards-series1.ts";
import { PackBonus } from "./coin-income.ts";
import { SERIES_2_COLLECTIONS } from "./cards-series2.ts";
import { SERIES_4_COLLECTIONS } from "./cards-series4.ts";
import { SERIES_5_COLLECTIONS } from "./cards-series5.ts";
import { SERIES_6_COLLECTIONS } from "./cards-series6.ts";
import { SERIES_7_COLLECTIONS } from "./cards-series7.ts";

export { ART_SPECS, SERIES_1 };

/*
 * Paradise TCG. The catalog half (everything above the `// API` marker): rarities, finishes,
 * collections, the odds, and the Series 1 card list (generated in ./cards-series1.ts, ids and
 * numbers never change once shipped). The API schemas live below the marker.
 */

export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary", "mythic", "exotic", "class2500"] as const;
export type Rarity = (typeof RARITIES)[number];
export const FINISHES = ["standard", "foil", "holo", "special", "rainbow", "heat", "xray"] as const;
export type Finish = (typeof FINISHES)[number];
export const COLLECTIONS = [
  { id: "fittings", name: "Fittings" },
  { id: "flanges", name: "Flanges" },
  { id: "valves", name: "Valves" },
  { id: "sealing", name: "Sealing & Bolting" },
  { id: "pipe", name: "Pipe & OCTG" },
  { id: "plate", name: "Plate & Bar" },
  { id: "yard", name: "Yard & Logistics" },
  { id: "office", name: "Office & Safety" },
] as const;
/** Every collection id across all series (see ./series.ts for which are released). */
export type CollectionId =
  | (typeof COLLECTIONS)[number]["id"]
  | (typeof SERIES_2_COLLECTIONS)[number]["id"]
  | (typeof SERIES_4_COLLECTIONS)[number]["id"]
  | (typeof SERIES_5_COLLECTIONS)[number]["id"]
  | (typeof SERIES_6_COLLECTIONS)[number]["id"]
  | (typeof SERIES_7_COLLECTIONS)[number]["id"];
export type CardMove = { icon: string; name: string; text: string; value: number };
export type CardDef = {
  id: string;
  /** The row number inside its own file (`S1-012` is 12). Never shown: the printed number is `cardNo` in series.ts. */
  no: number;
  collection: CollectionId;
  name: string;
  rarity: Rarity;
  material: string;
  stat: { label: string; value: string };
  typeLine: string;
  moves: readonly [CardMove, CardMove];
  flavor: string;
  art: string;
  firstEdition?: boolean;
};
export const RARITY_RATES: Record<Rarity, number> = {
  common: 54.94,
  uncommon: 28,
  rare: 11,
  epic: 4.5,
  legendary: 1.2,
  mythic: 0.3,
  exotic: 0.05,
  class2500: 0.01,
};
/**
 * The top three rarities come in one finish only (rainbow, heat tint, radiograph), and no other
 * rarity ever rolls it. Every other rarity rolls standard, foil, holo or special.
 */
export const FIXED_FINISH: Partial<Record<Rarity, Finish>> = { mythic: "rainbow", exotic: "heat", class2500: "xray" };
const EXCLUSIVE: readonly Finish[] = Object.values(FIXED_FINISH);
/** The finishes a card of this rarity can come in, in book order. These are the book's slots. */
export function finishesOf(rarity: Rarity): readonly Finish[] {
  const fixed = FIXED_FINISH[rarity];
  return fixed ? [fixed] : FINISHES.filter((finish) => !EXCLUSIVE.includes(finish));
}
export const FINISH_RATES = { special: 0.8, holo: 8, foil: 12 };
export const SPECIAL_EDITION_SIZE = 50;
/**
 * Numbered runs, per card: the finishes whose copies carry a serial (`12/50`). A card only ever has
 * one numbered finish (special, heat or xray), so `card_serial` counts per card id.
 */
export const SERIAL_RUN: Partial<Record<Finish, number>> = { special: SPECIAL_EDITION_SIZE, heat: 50, xray: 10 };
export const CARD_BY_ID: ReadonlyMap<string, CardDef> = new Map(SERIES_1.map((card) => [card.id, card]));

// API

const RarityEnum = z.enum(RARITIES);
const FinishEnum = z.enum(FINISHES);
export const CollectionEnum = z.enum(
  [
    ...COLLECTIONS,
    ...SERIES_2_COLLECTIONS,
    ...SERIES_4_COLLECTIONS,
    ...SERIES_5_COLLECTIONS,
    ...SERIES_6_COLLECTIONS,
    ...SERIES_7_COLLECTIONS,
  ].map((c) => c.id) as [CollectionId, ...CollectionId[]],
);

/** The book covers. `bara` is the default. */
export const COVER_IDS = ["bara", "senja", "sumi", "hutan", "leather", "gold"] as const;
export const CoverId = z.enum(COVER_IDS);
export type CoverId = z.infer<typeof CoverId>;

/** The covers and what unlocks them. `leather` needs a peak level of 10; `gold` waits for Wrapped. */
export const COVERS: readonly { id: CoverId; name: string; requirement: string }[] = [
  { id: "bara", name: "Bara", requirement: "Free" },
  { id: "senja", name: "Senja", requirement: "Free" },
  { id: "sumi", name: "Sumi", requirement: "Free" },
  { id: "hutan", name: "Hutan", requirement: "Free" },
  { id: "leather", name: "Leather", requirement: "Reach level 10" },
  { id: "gold", name: "Gold", requirement: "Coming with Wrapped" },
];

export const CardCover = z.object({
  id: CoverId,
  name: z.string(),
  unlocked: z.boolean(),
  requirement: z.string(),
  /** When a gated cover opened (ISO, from the level XP ledger); null for free covers, locked ones or no stored date. */
  unlocked_at: z.string().nullable().optional(),
});
export type CardCover = z.infer<typeof CardCover>;

/** `GET /api/cards/me`. Runs the viewer's pack sweep first. */
export const CardsMe = z.object({
  /** When the 2.48 rules were switched on: packs that came with it are told in one message, not in a toast. */
  rules_since: z.string().nullish(),
  /** Unopened packs, oldest first. */
  packs: z.array(
    z.object({
      id: z.string(),
      year: z.int(),
      level: z.int(),
      granted_at: z.string(),
      /** The tier and size, lowest first: `mini`, `standard`, `premium`, `deluxe`, `elite`, `god` (`PACK_KINDS` in card-packs.ts). */
      kind: z.enum(["mini", "standard", "premium", "deluxe", "elite", "god"]).default("standard"),
      /** The collection the pack draws from (a Flanges pack rolls flange cards only), null for a Mixed pack. */
      category: CollectionEnum.nullable().default(null),
      /** `level`, `premium_level`, `season`, `admin`, `daily`, `gift`. */
      source: z.string().default("level"),
      /** Why a reward pack was paid ("2026-Q4 #1"), else null. */
      note: z.string().nullable().default(null),
    }),
  ),
  owned: z.array(
    z.object({
      card_id: z.string(),
      finish: FinishEnum,
      count: z.int().positive(),
      first_at: z.string(),
      /** Numbered-run serials held (Special Edition, heat tint, radiograph), ascending. */
      serials: z.array(z.int()),
      /** Edition stamps across the held copies (`editions.ts`), best first. */
      editions: z.array(z.string()).default([]),
    }),
  ),
  totals: z.object({
    /** Different cards held, any finish. */
    unique: z.int().nonnegative(),
    /** Different (card, finish) pairs held: the book's filled pockets. */
    slots: z.int().nonnegative(),
    /** Copies held, duplicates included (the series size is `SERIES_1.length`). */
    total_cards: z.int().nonnegative(),
    /** Filled and possible pockets per collection. */
    by_collection: z.partialRecord(
      CollectionEnum,
      z.object({ owned: z.int().nonnegative(), total: z.int().nonnegative() }),
    ),
  }),
  cover: CoverId,
  covers: z.array(CardCover),
});
export type CardsMe = z.infer<typeof CardsMe>;

/** `POST /api/cards/packs/:id/open`. Slot order is the reveal order, common first. */
export const OpenedPack = z.object({
  pack_id: z.string(),
  cards: z.array(
    z.object({
      slot: z.int().nonnegative(),
      card_id: z.string(),
      rarity: RarityEnum,
      finish: FinishEnum,
      /** The number in its run (`SERIAL_RUN`), for numbered finishes; null otherwise or once the run is out. */
      serial: z.int().positive().nullable(),
      /** The edition stamps this print got (`editions.ts`), best first. */
      editions: z.array(z.string()).default([]),
      /** This card in this finish was not in the book before. */
      is_new: z.boolean(),
    }),
  ),
  /** Coins and XP the pack held besides its cards (2.47). */
  bonus: PackBonus.default({ xp: 0, coins: 0 }),
});
export type OpenedPack = z.infer<typeof OpenedPack>;

/** `PUT /api/cards/cover`. 204, or 403 when the cover is locked. */
export const PutCover = z.object({ cover: CoverId });
export type PutCover = z.infer<typeof PutCover>;
