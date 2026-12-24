import {
  ACTIVE_CARDS,
  ACTIVE_COLLECTIONS,
  ALL_CARD_BY_ID,
  FINISH_RATES,
  RARITY_RATES,
  SERIES_1,
  SPECIAL_EDITION_SIZE,
} from "@plaza/contracts";

/**
 * The one place the UI reads the card catalog from `@plaza/contracts`.
 * - `CARD_BY_ID` finds any card (stored ids always resolve).
 * - `ACTIVE_CARDS` / `COLLECTIONS` are what the book shows: the released cards, one set, collections by heading.
 * - `SERIES_1` is the first file of cards: the pack wrapper takes its picture from there.
 */
export {
  ACTIVE_CARDS,
  ALL_CARD_BY_ID as CARD_BY_ID,
  ACTIVE_COLLECTIONS as COLLECTIONS,
  FINISH_RATES,
  RARITY_RATES,
  SERIES_1,
  SPECIAL_EDITION_SIZE,
};
export const CARD_TOTAL = ACTIVE_CARDS.length;
