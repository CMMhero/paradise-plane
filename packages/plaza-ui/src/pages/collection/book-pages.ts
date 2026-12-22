import type { CollectionProgress } from "@plaza/contracts";

/** The book's side bookmarks, in order. The key is the `?tab=` value. */
export const BOOK_TABS = [
  { key: "cards", label: "Cards" },
  { key: "awards", label: "Awards" },
  { key: "profile", label: "Profile" },
  { key: "character", label: "Character" },
] as const;
export type BookTab = (typeof BOOK_TABS)[number]["key"];

/** Old `?tab=` values (2.40 and before) still land on the bookmark that holds that section now. */
const LEGACY_TABS: Record<string, BookTab> = {
  cosmetics: "character",
  borders: "profile",
  achievements: "awards",
  trophies: "awards",
  badges: "awards",
};

/** The bookmark a `?tab=` value opens; anything unknown opens Cards. */
export function tabFromParam(value: string | null): BookTab {
  if (!value) return "cards";
  return BOOK_TABS.find((tab) => tab.key === value)?.key ?? LEGACY_TABS[value] ?? "cards";
}

/** Which progress sections a bookmark's count adds up. Awards counts achievements (trophies and badges have no total). */
export const TAB_PROGRESS: Record<BookTab, readonly string[]> = {
  cards: ["cards"],
  awards: ["achievements"],
  profile: ["border", "name_style", "card_style", "background"],
  character: ["cosmetics"],
};

/** Owned and total over a bookmark's sections. */
export function tabProgress(
  progress: Record<string, CollectionProgress | undefined>,
  tab: BookTab,
): { owned: number; total: number } {
  let owned = 0;
  let total = 0;
  for (const key of TAB_PROGRESS[tab]) {
    owned += progress[key]?.owned ?? 0;
    total += progress[key]?.total ?? 0;
  }
  return { owned, total };
}

/** `owned/total` over a bookmark's sections. */
export function tabCount(progress: Record<string, CollectionProgress | undefined>, tab: BookTab): string {
  const { owned, total } = tabProgress(progress, tab);
  return `${owned}/${total}`;
}

/** An icon bookmark's accessible name: `Cards, 12 of 80`. */
export function tabName(progress: Record<string, CollectionProgress | undefined>, tab: BookTab): string {
  const { owned, total } = tabProgress(progress, tab);
  const label = BOOK_TABS.find((entry) => entry.key === tab)!.label;
  return `${label}, ${owned} of ${total}`;
}

/** How many tiles one page holds: `cols` across, `rows` down. */
export type PageLayout = { cols: number; rows: number };
/**
 * A page of an open spread on a wide screen: nine tiles, like the nine pockets of a card page. The page itself is a
 * fixed height (`--cb-page-h` in flip-book.css), so these rows must fit it; a short page leaves paper, never shrinks.
 */
export const SPREAD_LAYOUT: PageLayout = { cols: 3, rows: 3 };
/** The single page of a narrow hub (a phone, the lobby panel; `--cb-page-h` at or under 544px): four tiles. */
export const PHONE_LAYOUT: PageLayout = { cols: 2, rows: 2 };

export type PageSection<T> = {
  key: string;
  title: string;
  items: readonly T[];
  /** The header's count, like `3/12`. */
  count?: string;
  /** What an empty section says. A section without it is left out when empty. */
  empty?: string;
};

export type PageChunk<T> = {
  key: string;
  title: string;
  count?: string;
  /** True when the section started on an earlier page. */
  continued: boolean;
  items: T[];
  empty?: string;
};

/** Page height in lines: a row of tiles is four lines, a section heading one, an empty section's note two. */
const ROW_LINES = 4;
const HEAD_LINES = 1;
const EMPTY_LINES = 2;

/**
 * Lays sections of tiles out on book pages. A section starts under its heading and flows on to the next page when
 * it runs out of rows (the next page repeats the heading, marked continued). A heading is never left alone at the
 * foot of a page. Always at least one page, so an empty book still opens.
 */
export function layoutPages<T>(sections: readonly PageSection<T>[], layout: PageLayout): PageChunk<T>[][] {
  const cols = Math.max(1, layout.cols);
  // Room for the rows plus one heading, so a page that starts with a heading still holds every row.
  const capacity = Math.max(1, layout.rows) * ROW_LINES + HEAD_LINES;
  const pages: PageChunk<T>[][] = [];
  let page: PageChunk<T>[] = [];
  let used = 0;
  const turn = () => {
    if (page.length) pages.push(page);
    page = [];
    used = 0;
  };
  for (const section of sections) {
    const base = { key: section.key, title: section.title, count: section.count };
    if (section.items.length === 0) {
      if (section.empty === undefined) continue;
      if (used + HEAD_LINES + EMPTY_LINES > capacity) turn();
      page.push({ ...base, continued: false, items: [], empty: section.empty });
      used += HEAD_LINES + EMPTY_LINES;
      continue;
    }
    let index = 0;
    while (index < section.items.length) {
      let rows = Math.floor((capacity - used - HEAD_LINES) / ROW_LINES);
      if (rows < 1) {
        turn();
        rows = Math.floor((capacity - HEAD_LINES) / ROW_LINES);
      }
      const take = Math.min(section.items.length - index, Math.max(1, rows) * cols);
      page.push({ ...base, continued: index > 0, items: section.items.slice(index, index + take) });
      used += HEAD_LINES + Math.ceil(take / cols) * ROW_LINES;
      index += take;
    }
  }
  turn();
  return pages.length ? pages : [[]];
}

/** A shortcut in the book's strip: the page where a section starts. */
export type SectionStart = { key: string; title: string; page: number };

/** The first page of each section laid out by `layoutPages`, in order (a section with no chunk is left out). */
export function sectionStarts(pages: readonly (readonly PageChunk<unknown>[])[]): SectionStart[] {
  const starts: SectionStart[] = [];
  const seen = new Set<string>();
  pages.forEach((chunks, page) => {
    for (const chunk of chunks) {
      if (seen.has(chunk.key)) continue;
      seen.add(chunk.key);
      starts.push({ key: chunk.key, title: chunk.title, page });
    }
  });
  return starts;
}

/** The first page of the view that shows `page` (a spread starts on an even page). */
export const viewStart = (page: number, perView: 1 | 2) => Math.max(0, page - (page % perView));

/** The pager's words: `Pages 3–4 of 9` on a spread, `Page 3 of 9` on a phone. */
export function pagerLabel(start: number, perView: 1 | 2, count: number): string {
  if (perView === 1) return `Page ${start + 1} of ${count}`;
  const last = Math.min(start + 2, count);
  return last > start + 1 ? `Pages ${start + 1}–${last} of ${count}` : `Page ${start + 1} of ${count}`;
}

/** Whether a turn in `dir` has somewhere to go. */
export const canTurn = (start: number, perView: 1 | 2, count: number, dir: 1 | -1) =>
  dir === 1 ? start + perView < count : start > 0;

/**
 * Which pages are drawn while a leaf turns. On a spread the leaf is one sheet: its front is the page being lifted,
 * its back the page it brings, while the pages beneath stay still. On a phone the one page lifts away to the left
 * (forward) or the previous page swings back in over the current one. `null` is a blank sheet of paper.
 */
export type FlipFaces = {
  /** Still pages under the leaf: [left, right] on a spread, [page] on a phone. */
  under: (number | null)[];
  front: number | null;
  back: number | null;
  /** Where the leaf sits: over the right page, over the left page, or over the single page. */
  side: "right" | "left" | "single";
  /** Phone back-turn: the leaf starts turned away and swings in, so its angle runs backwards. */
  incoming: boolean;
};

export function flipFaces(start: number, perView: 1 | 2, count: number, dir: 1 | -1): FlipFaces {
  const page = (index: number) => (index >= 0 && index < count ? index : null);
  if (perView === 1) {
    return dir === 1
      ? { under: [page(start + 1)], front: page(start), back: null, side: "single", incoming: false }
      : { under: [page(start)], front: page(start - 1), back: null, side: "single", incoming: true };
  }
  return dir === 1
    ? {
        under: [page(start), page(start + 3)],
        front: page(start + 1),
        back: page(start + 2),
        side: "right",
        incoming: false,
      }
    : {
        under: [page(start - 2), page(start + 1)],
        front: page(start),
        back: page(start - 1),
        side: "left",
        incoming: false,
      };
}

/**
 * How far a drag has turned the leaf: the distance moved in the turn's direction over the width a full turn
 * covers (the whole spread, or the phone's one page), clamped to 0..1.
 */
export function dragTurn(startX: number, x: number, dir: 1 | -1, span: number): number {
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (dir * (startX - x)) / span));
}

/** Where a released drag settles: over when past half way, or when flicked on toward the end. */
export function settleTurn(t: number, velocity: number): 0 | 1 {
  if (velocity > 0.0015 && t > 0.08) return 1;
  if (velocity < -0.0015) return 0;
  return t >= 0.5 ? 1 : 0;
}
