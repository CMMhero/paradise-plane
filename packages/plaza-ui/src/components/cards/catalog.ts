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
 * - `CARD_BY_ID` finds any card of any series (stored ids always resolve).
 * - `ACTIVE_CARDS` / `COLLECTIONS` are what the book shows: released series only, so Series 2 appears
 *   when `SERIES_2_RELEASED` flips in contracts `series.ts`.
 * - `SERIES_1` stays the frozen first series.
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
export const SERIES_TOTAL = ACTIVE_CARDS.length;
