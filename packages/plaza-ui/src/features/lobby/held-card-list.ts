import { ALL_CARD_BY_ID, FINISHES, RARITIES, type CardDef, type Finish } from "@plaza/contracts";

/**
 * The Cards section of the Inventory (panel-cards.tsx): every print in the book as a row, searched
 * and sorted here so the panel only draws a page of them. Pure, so it is cheap to test and to run
 * over hundreds of cards.
 */

export type CardRow = {
  key: string;
  card: CardDef;
  finish: Finish;
  /** Copies held. */
  count: number;
  /** First got, ms (for "Newest"). */
  at: number;
};

export type CardSort = "rarity" | "name" | "newest";
export const CARD_SORTS: readonly { id: CardSort; label: string }[] = [
  { id: "rarity", label: "Rarity" },
  { id: "name", label: "Name" },
  { id: "newest", label: "Newest" },
];

/** Tiles drawn at a time; the rest come as the list is scrolled. */
export const CARD_PAGE = 24;

type Owned = { card_id: string; finish: string; count: number; first_at: string };

/** The book's rows for cards the catalog knows (a retired id or a finish from the future is left out). */
export function cardRows(owned: readonly Owned[]): CardRow[] {
  const rows: CardRow[] = [];
  for (const row of owned) {
    const card = ALL_CARD_BY_ID.get(row.card_id);
    const finish = FINISHES.find((f) => f === row.finish);
    if (!card || !finish) continue;
    rows.push({
      key: `${row.card_id}:${finish}`,
      card,
      finish,
      count: row.count,
      at: Date.parse(row.first_at) || 0,
    });
  }
  return rows;
}

const RARITY_RANK = new Map<string, number>(RARITIES.map((r, i) => [r, i]));
const FINISH_RANK = new Map<string, number>(FINISHES.map((f, i) => [f, i]));

/** Name, rarity and finish words in one lowercase string, so a search can match any of them. */
const haystack = (row: CardRow): string =>
  `${row.card.name} ${row.card.rarity} ${row.finish} ${row.card.collection}`.toLowerCase();

/** Rows whose name, rarity, finish or collection contains every word of `query`. */
export function searchRows(rows: readonly CardRow[], query: string): CardRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const text = haystack(row);
    return words.every((word) => text.includes(word));
  });
}

/** A new list in `sort` order: rarest first, A to Z, or newest first. Ties fall to name then finish, so the order is stable. */
export function sortRows(rows: readonly CardRow[], sort: CardSort): CardRow[] {
  const byName = (a: CardRow, b: CardRow) =>
    a.card.name.localeCompare(b.card.name) || (FINISH_RANK.get(b.finish) ?? 0) - (FINISH_RANK.get(a.finish) ?? 0);
  const rank = (row: CardRow) => RARITY_RANK.get(row.card.rarity) ?? 0;
  return [...rows].sort((a, b) =>
    sort === "name"
      ? byName(a, b)
      : sort === "newest"
        ? b.at - a.at || byName(a, b)
        : rank(b) - rank(a) || (FINISH_RANK.get(b.finish) ?? 0) - (FINISH_RANK.get(a.finish) ?? 0) || byName(a, b),
  );
}
