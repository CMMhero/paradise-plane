import { jakartaDay } from "./card-packs.ts";

/*
 * Edition stamps on a print. An edition is decided by the day (Asia/Jakarta) the pack was opened,
 * which `card_pack.opened_at` already stores, so nothing new is written: cards owned before this
 * file existed get their stamps too. Add an event before its window starts; editing a past window
 * restamps the prints inside it, so never narrow one that has begun.
 */

export type EditionKind = "event" | "first" | "season";
export type Edition = {
  id: string;
  kind: EditionKind;
  name: string;
  /** What the round stamp on the card says (4 characters at most). */
  short: string;
};
type Window = Edition & { from: string; to: string };

/** The first print run: everything opened up to and including this day. */
export const FIRST_EDITION_UNTIL = "2027-01-31";
const FIRST: Edition = { id: "first", kind: "first", name: "First Edition", short: "1st" };

/** Event editions (anniversaries too), inclusive Jakarta days. */
export const EVENT_EDITIONS: readonly Window[] = [
  { id: "new-year-2027", kind: "event", name: "New Year 2027", short: "NY27", from: "2026-12-31", to: "2027-01-03" },
  { id: "k3-2027", kind: "event", name: "K3 Safety Month 2027", short: "K3", from: "2027-01-12", to: "2027-02-12" },
  { id: "hut-ri-2027", kind: "event", name: "17 Agustus 2027", short: "RI82", from: "2027-08-16", to: "2027-08-18" },
];

/** A season edition per calendar quarter: `season-2027-q1`, stamped `Q1`. */
function seasonEdition(year: string, quarter: string): Edition {
  return { id: `season-${year}-q${quarter}`, kind: "season", name: `Season ${year} Q${quarter}`, short: `Q${quarter}` };
}

/** The editions of a print opened at `at`, the one the card face stamps first: event, first, season. */
export function editionsAt(at: Date): string[] {
  const day = jakartaDay(at);
  const events = EVENT_EDITIONS.filter((e) => day >= e.from && day <= e.to).map((e) => e.id);
  const quarter = Math.ceil(Number(day.slice(5, 7)) / 3);
  return [...events, ...(day <= FIRST_EDITION_UNTIL ? [FIRST.id] : []), `season-${day.slice(0, 4)}-q${quarter}`];
}

/** The edition behind a stored id; undefined for one this build does not know. */
export function editionOf(id: string): Edition | undefined {
  if (id === FIRST.id) return FIRST;
  const season = /^season-(\d{4})-q([1-4])$/.exec(id);
  if (season) return seasonEdition(season[1]!, season[2]!);
  return EVENT_EDITIONS.find((e) => e.id === id);
}

const KIND_ORDER: readonly EditionKind[] = ["event", "first", "season"];
/** Ids without repeats, events first, then first edition, then seasons. */
export function sortEditions(ids: Iterable<string>): string[] {
  const rank = (id: string) => KIND_ORDER.indexOf(editionOf(id)?.kind ?? "season");
  return [...new Set(ids)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
