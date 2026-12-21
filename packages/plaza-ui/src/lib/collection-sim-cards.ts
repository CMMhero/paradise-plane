import type { SeasonTrophy } from "@plaza/contracts";
import { COLLECTIONS, ACTIVE_CARDS } from "../components/cards/catalog";
import { finishesOf } from "../pages/collection/book-slots";
import type { CardsMe } from "./cards-api";

/*
 * The Cards half of the God-mode simulation ("Unlock everything"): every card of the released
 * series in every finish, every cover open, and one trophy of each kind on the shelf. Pure data, no
 * network: the hub swaps it in for the real book while the simulation is on. The unreleased series
 * (Series 2 until `SERIES_2_RELEASED` flips) is shown by `SimSeriesPreview`.
 */

/** The person's cards book as if every pocket of the released series were full and every cover open. */
export function simulateCardsMe(me: CardsMe): CardsMe {
  const owned = ACTIVE_CARDS.flatMap((card) =>
    finishesOf(card).map((finish) => ({
      card_id: card.id,
      finish,
      count: 1,
      first_at: new Date(0).toISOString(),
      serials: finish === "special" ? [1] : [],
    })),
  );
  const byCollection: CardsMe["totals"]["by_collection"] = {};
  for (const collection of COLLECTIONS) {
    const cards = ACTIVE_CARDS.filter((card) => card.collection === collection.id);
    const slots = cards.reduce((sum, card) => sum + finishesOf(card).length, 0);
    byCollection[collection.id] = { owned: slots, total: slots };
  }
  return {
    ...me,
    owned,
    totals: {
      unique: ACTIVE_CARDS.length,
      slots: owned.length,
      total_cards: owned.length,
      by_collection: byCollection,
    },
    covers: me.covers.map((cover) => ({ ...cover, unlocked: true })),
  };
}

/** A gold, silver and bronze season cup and the division cup, for the shelf. */
export const SIM_TROPHIES: readonly SeasonTrophy[] = [
  { season: "2026-Q1", kind: "person", place: 3, score: 480, division: null, awarded_at: "2026-04-02T00:00:00+07:00" },
  { season: "2026-Q2", kind: "person", place: 2, score: 720, division: null, awarded_at: "2026-07-02T00:00:00+07:00" },
  { season: "2026-Q3", kind: "person", place: 1, score: 910, division: null, awarded_at: "2026-10-02T00:00:00+07:00" },
  {
    season: "2026-Q3",
    kind: "division",
    place: 1,
    score: 310,
    division: null,
    awarded_at: "2026-10-02T00:00:00+07:00",
  },
];
