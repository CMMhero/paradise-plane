import type { CardDef, Finish } from "../../components/cards/card-model";
import { FINISH_ORDER } from "../../components/cards/card-model";
import type { OwnedCard } from "../../lib/cards-api";

export type BookSlot = {
  key: string;
  card: CardDef;
  finish: Finish;
  /** The card as the person owns it; null for an empty pocket. */
  owned: OwnedCard | null;
};

/** The finishes a card can come in. A mythic is always rainbow; everything else rolls the other four. */
export const finishesOf = (card: Pick<CardDef, "rarity">): readonly Finish[] =>
  card.rarity === "mythic" ? ["rainbow"] : FINISH_ORDER.filter((finish) => finish !== "rainbow");

const slotKey = (cardId: string, finish: Finish) => `${cardId}:${finish}`;

/**
 * The pockets of a book, in card order. Each finish of a card is its own pocket: every finish the
 * person owns, plus an empty pocket for the card's base finish (standard, or rainbow for a mythic)
 * while it is missing, so a card never vanishes from the page. `allFinishes` adds an empty pocket
 * for every finish still missing.
 */
export function bookSlots(
  cards: readonly CardDef[],
  owned: readonly OwnedCard[],
  { allFinishes = false }: { allFinishes?: boolean } = {},
): BookSlot[] {
  const byKey = new Map(owned.map((row) => [slotKey(row.card_id, row.finish), row]));
  const slots: BookSlot[] = [];
  for (const card of cards) {
    const finishes = finishesOf(card);
    const base = finishes[0]!;
    for (const finish of FINISH_ORDER) {
      const row = byKey.get(slotKey(card.id, finish)) ?? null;
      const applicable = finishes.includes(finish);
      // A finish the person owns always shows, even when the catalog would not roll it.
      if (row || (applicable && (allFinishes || finish === base))) {
        slots.push({ key: slotKey(card.id, finish), card, finish, owned: row });
      }
    }
  }
  return slots;
}

/** Splits slots into pages of `size` pockets (3 × 3 by default). */
export function paginate<T>(items: readonly T[], size = 9): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages.length ? pages : [[]];
}
