import { cardNo, editionOf } from "@plaza/contracts";
import {
  RARITY_INFO,
  RARITY_ORDER,
  FINISH_NAME,
  FINISH_ORDER,
  type CardDef,
  type Finish,
  type Rarity,
} from "../../components/cards/card-model";
import type { BookSlot } from "./book-slots";
import {
  asRecord,
  asString,
  asStringList,
  joinList,
  mergeParams,
  normalizeText,
  ownedFromParam,
  ownedToParam,
  parseList,
  type OwnedMode,
} from "./filter-state";

/** The card book's filters: the Cards tab toolbar. Pure; the UI lives in book-filters.tsx. */

export const CARD_SORTS = ["number", "name", "rarity", "recent", "rarity-number"] as const;
export type CardSort = (typeof CARD_SORTS)[number];
export const CARD_SORT_LABEL: Record<CardSort, string> = {
  number: "Number",
  name: "Name A to Z",
  rarity: "Rarity, rarest first",
  recent: "Recently found",
  "rarity-number": "Rarity, then number",
};

/** Edition kinds to narrow to, plus `numbered`: a copy with a run number. */
export const EDITION_FILTERS = ["first", "event", "season", "numbered"] as const;
export type EditionFilter = (typeof EDITION_FILTERS)[number];

export type CardFilter = {
  q: string;
  owned: OwnedMode;
  rarity: Rarity[];
  finish: Finish[];
  edition: EditionFilter[];
  /** Collection ids (`valves`, `deskgear`). */
  collection: string[];
  /** Hold two or more of this card (in this finish). */
  duplicates: boolean;
  /** First found in the last `NEW_DAYS` days. There is no stored "seen" flag, so "new" is by date. */
  fresh: boolean;
  sort: CardSort;
};

export const NEW_DAYS = 7;
export const DEFAULT_CARD_FILTER: CardFilter = {
  q: "",
  owned: "all",
  rarity: [],
  finish: [],
  edition: [],
  collection: [],
  duplicates: false,
  fresh: false,
  sort: "number",
};

export type FilterContext = {
  now: number;
  collections: readonly { id: string; name: string }[];
};

/** How many filters are on. A sort other than the default counts as one, so the reset button shows it. */
export function activeFilterCount(filter: CardFilter): number {
  return (
    (filter.q.trim() ? 1 : 0) +
    (filter.owned !== "all" ? 1 : 0) +
    (filter.rarity.length ? 1 : 0) +
    (filter.finish.length ? 1 : 0) +
    (filter.edition.length ? 1 : 0) +
    (filter.collection.length ? 1 : 0) +
    (filter.duplicates ? 1 : 0) +
    (filter.fresh ? 1 : 0) +
    (filter.sort !== "number" ? 1 : 0)
  );
}

/** Spreads cannot show a sorted or narrowed list, so any active filter switches the book to the filtered grid. */
export const isFiltering = (filter: CardFilter): boolean => activeFilterCount(filter) > 0;

const haystacks = new WeakMap<CardDef, string>();
function haystackOf(card: CardDef, collectionName: string): string {
  let hit = haystacks.get(card);
  if (hit === undefined) {
    hit = normalizeText(
      [
        card.name,
        card.typeLine,
        card.collection,
        collectionName,
        card.material,
        card.stat.label,
        String(card.stat.value),
        card.moves.map((m) => m.name).join(" "),
        RARITY_INFO[card.rarity].label,
      ].join(" | "),
    );
    haystacks.set(card, hit);
  }
  return hit;
}

const finishRank = (finish: Finish) => FINISH_ORDER.indexOf(finish);
const rarityRank = (rarity: Rarity) => RARITY_ORDER.indexOf(rarity);
const byNumber = (a: BookSlot, b: BookSlot) =>
  cardNo(a.card.id) - cardNo(b.card.id) || finishRank(a.finish) - finishRank(b.finish);
const byRarityDesc = (a: BookSlot, b: BookSlot) => rarityRank(b.card.rarity) - rarityRank(a.card.rarity);

const SORTERS: Record<CardSort, (a: BookSlot, b: BookSlot) => number> = {
  number: byNumber,
  name: (a, b) => a.card.name.localeCompare(b.card.name, "en", { sensitivity: "base" }) || byNumber(a, b),
  rarity: (a, b) =>
    byRarityDesc(a, b) || a.card.name.localeCompare(b.card.name, "en", { sensitivity: "base" }) || byNumber(a, b),
  "rarity-number": (a, b) => byRarityDesc(a, b) || byNumber(a, b),
  recent: (a, b) => {
    const ta = a.owned ? Date.parse(a.owned.first_at) || 0 : -1;
    const tb = b.owned ? Date.parse(b.owned.first_at) || 0 : -1;
    return tb - ta || byNumber(a, b);
  },
};

export type FilterResult = {
  slots: BookSlot[];
  /** Pockets in the universe before filtering. */
  total: number;
  shown: number;
  /** Pockets the person has filled, in the whole universe. */
  owned: number;
};

/** Filters and sorts book slots. Does not mutate `slots`. */
export function filterSlots(slots: readonly BookSlot[], filter: CardFilter, ctx: FilterContext): FilterResult {
  const names = new Map(ctx.collections.map((c) => [c.id, c.name]));
  const tokens = normalizeText(filter.q).split(" ").filter(Boolean);
  const rarity = new Set(filter.rarity);
  const finish = new Set(filter.finish);
  const collection = new Set(filter.collection);
  const since = ctx.now - NEW_DAYS * 86_400_000;
  const out = slots.filter((slot) => {
    const { card, owned } = slot;
    if (filter.owned === "owned" && !owned) return false;
    if (filter.owned === "missing" && owned) return false;
    if (rarity.size && !rarity.has(card.rarity)) return false;
    if (finish.size && !finish.has(slot.finish)) return false;
    // Any of the picked editions, on a copy the person holds.
    if (
      filter.edition.length &&
      !filter.edition.some((want) =>
        want === "numbered" ? owned?.serials.length : owned?.editions.some((id) => editionOf(id)?.kind === want),
      )
    )
      return false;
    if (collection.size && !collection.has(card.collection)) return false;
    if (filter.duplicates && !(owned && owned.count >= 2)) return false;
    if (filter.fresh && !(owned && Date.parse(owned.first_at) >= since)) return false;
    if (tokens.length) {
      const text = `${haystackOf(card, names.get(card.collection) ?? "")} ${normalizeText(FINISH_NAME[slot.finish])}`;
      for (const token of tokens) if (!text.includes(token)) return false;
    }
    return true;
  });
  out.sort(SORTERS[filter.sort]);
  return {
    slots: out,
    total: slots.length,
    shown: out.length,
    owned: slots.reduce((n, s) => n + (s.owned ? 1 : 0), 0),
  };
}

/** The line under the toolbar: `Showing 42 of 412, 120 owned`. */
export const countLine = (r: Pick<FilterResult, "shown" | "total" | "owned">): string =>
  `Showing ${r.shown} of ${r.total}, ${r.owned} owned`;

// URL and storage

/** `series` is no longer a filter: the key stays so an old shared link is read as "no filter" and tidied away. */
export const CARD_PARAM_KEYS = ["q", "owned", "rarity", "finish", "ed", "col", "series", "dup", "new", "sort"] as const;

export function cardFilterToParams(filter: CardFilter): Record<string, string | undefined> {
  return {
    q: filter.q.trim() || undefined,
    owned: ownedToParam(filter.owned),
    rarity: joinList(filter.rarity),
    finish: joinList(filter.finish),
    ed: joinList(filter.edition),
    col: joinList(filter.collection),
    dup: filter.duplicates ? "1" : undefined,
    new: filter.fresh ? "1" : undefined,
    sort: filter.sort === "number" ? undefined : filter.sort,
  };
}

export const cardFilterToSearch = (filter: CardFilter, current = new URLSearchParams()): URLSearchParams =>
  mergeParams(current, CARD_PARAM_KEYS, cardFilterToParams(filter));

export function cardFilterFromParams(params: URLSearchParams): CardFilter {
  const sort = params.get("sort") as CardSort | null;
  return {
    q: params.get("q")?.slice(0, 80) ?? "",
    owned: ownedFromParam(params.get("owned")),
    rarity: parseList(params.get("rarity"), RARITY_ORDER),
    finish: parseList(params.get("finish"), FINISH_ORDER),
    edition: parseList(params.get("ed"), EDITION_FILTERS),
    collection: parseList(params.get("col")),
    duplicates: params.get("dup") === "1",
    fresh: params.get("new") === "1",
    sort: sort && CARD_SORTS.includes(sort) ? sort : "number",
  };
}

/** What localStorage keeps: the same shape as the filter, read back defensively. */
export function cardFilterFromStored(value: unknown): CardFilter {
  const raw = asRecord(value);
  const sort = asString(raw.sort) as CardSort;
  const owned = asString(raw.owned);
  return {
    q: asString(raw.q).slice(0, 80),
    owned: owned === "owned" || owned === "missing" ? owned : "all",
    rarity: asStringList(raw.rarity, RARITY_ORDER),
    finish: asStringList(raw.finish, FINISH_ORDER),
    edition: asStringList(raw.edition, EDITION_FILTERS),
    collection: asStringList(raw.collection),
    duplicates: raw.duplicates === true,
    fresh: raw.fresh === true,
    sort: CARD_SORTS.includes(sort) ? sort : "number",
  };
}
