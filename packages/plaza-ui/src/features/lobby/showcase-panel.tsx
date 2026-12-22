import { FINISHES, SHOWCASE_MAX, type ShowcaseItem, type ShowcaseKind, type ShowcaseRef } from "@plaza/contracts";
import { ArrowLeft, ArrowRight, Search, Sparkles, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";
import { CardThumb } from "../../components/cards/card-thumb";
import { showcaseCard } from "../../components/cards/card-ref";
import { ShowcaseChip } from "../../pages/collection/showcase-strip";
import { PanelHeader } from "./panel-header";
import { useShowcase, useShowcaseCandidates } from "./showcase-api";
import { refKey, useShowcaseEditor, type SaveState, type ShowcaseEditor } from "./use-showcase-editor";

/**
 * The Showcase menu in the lobby: what is pinned beside the figure (up to `SHOWCASE_MAX`, in order),
 * and everything the person owns to pin from, with search and a chip per kind (cards also by finish).
 * Every change shows at once and saves itself (`useShowcaseEditor`). The Collection's "Show off" button
 * is a shortcut to the same pins; this is the place to browse and arrange them.
 */

export const KIND_TITLES: { kind: ShowcaseKind; title: string }[] = [
  { kind: "card", title: "Cards" },
  { kind: "trophy", title: "Trophies" },
  { kind: "achievement", title: "Achievements" },
  { kind: "look", title: "Looks" },
  { kind: "border", title: "Borders" },
  { kind: "name_style", title: "Name styles" },
  { kind: "card_style", title: "Card styles" },
  { kind: "background", title: "Backgrounds" },
  { kind: "cover", title: "Covers" },
  { kind: "item", title: "Items" },
];
const KIND_TITLE = new Map(KIND_TITLES.map((entry) => [entry.kind, entry.title]));

/**
 * The chip a kind sits under. Event badges and crowns (`badge`) are achievements to the person, so they share the
 * Achievements chip; the server still stores and resolves both kinds as they are.
 */
export const kindGroup = (kind: ShowcaseKind): ShowcaseKind => (kind === "badge" ? "achievement" : kind);

export type CandidateFilter = { q: string; kind: ShowcaseKind | "all"; finish: string };
export const NO_FILTER: CandidateFilter = { q: "", kind: "all", finish: "all" };

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The candidates that match the search words, the kind chip and (for cards) the finish chip. */
export function filterCandidates(list: readonly ShowcaseItem[], filter: CandidateFilter): ShowcaseItem[] {
  const words = fold(filter.q).split(/\s+/).filter(Boolean);
  return list.filter((item) => {
    if (filter.kind !== "all" && kindGroup(item.kind) !== filter.kind) return false;
    if (filter.kind === "card" && filter.finish !== "all" && (item.finish ?? "standard") !== filter.finish)
      return false;
    if (words.length === 0) return true;
    const text = fold(
      `${item.label} ${item.detail} ${KIND_TITLE.get(kindGroup(item.kind)) ?? ""} ${item.finish ?? ""} ${item.tone}`,
    );
    return words.every((word) => text.includes(word));
  });
}

/** How many candidates each kind has; kinds with none are left out. */
export function kindCounts(list: readonly ShowcaseItem[]) {
  const counts = new Map<ShowcaseKind, number>();
  for (const item of list) counts.set(kindGroup(item.kind), (counts.get(kindGroup(item.kind)) ?? 0) + 1);
  return KIND_TITLES.filter((entry) => counts.has(entry.kind)).map((entry) => ({
    ...entry,
    count: counts.get(entry.kind)!,
  }));
}

/** The card finishes among the candidates, in the series' own order. */
export function finishesOf(list: readonly ShowcaseItem[]): string[] {
  const held = new Set(list.filter((item) => item.kind === "card").map((item) => item.finish ?? "standard"));
  return FINISHES.filter((finish) => held.has(finish));
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function FilterChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "shrink-0 gap-1.5 rounded-full px-3 text-13 pointer-coarse:h-11",
        pressed ? "bg-accent-subtle font-medium text-primary" : "text-secondary",
      )}
    >
      {children}
    </Button>
  );
}

const SAVE_WORDS: Record<SaveState, string> = {
  idle: "Saved",
  waiting: "Saving soon…",
  saving: "Saving…",
  error: "Not saved",
};

/** The pinned slots, in order. Tap one to move it or take it off. */
function PinnedSlots({
  editor,
  items,
  name,
}: {
  editor: ShowcaseEditor;
  items: Map<string, ShowcaseItem>;
  name: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const index = selected === null ? -1 : editor.pins.findIndex((pin) => refKey(pin) === selected);
  const current = index >= 0 ? editor.pins[index]! : null;
  const currentItem = current ? items.get(refKey(current)) : undefined;
  const label = currentItem?.label ?? current?.ref ?? "";
  return (
    <section aria-labelledby="showcase-pinned" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="showcase-pinned" className="text-14 font-semibold">
          Pinned
        </h3>
        <span className="text-12 text-secondary tabular-nums" data-testid="showcase-count">
          {editor.pins.length} of {SHOWCASE_MAX}
          <span aria-live="polite" className="ml-2" data-testid="showcase-save-state">
            {editor.pins.length > 0 || editor.state !== "idle" ? SAVE_WORDS[editor.state] : ""}
          </span>
        </span>
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {Array.from({ length: SHOWCASE_MAX }, (_, slot) => {
          const pin = editor.pins[slot];
          if (!pin)
            return (
              <li
                key={`empty-${slot}`}
                data-testid="showcase-empty"
                className="flex min-h-24 items-center justify-center rounded-lg bg-layer-transparent-hover p-2 text-center text-12 text-secondary"
              >
                Empty
              </li>
            );
          const key = refKey(pin);
          const item = items.get(key);
          const on = selected === key;
          return (
            <li key={key} data-testid="showcase-pin" data-kind={pin.kind}>
              {/* oxlint-disable-next-line react/forbid-elements -- a tile with art, not a plain Button */}
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${slot + 1}. ${item?.label ?? pin.ref}. Tap to move or remove`}
                onClick={() => setSelected(on ? null : key)}
                className={cn(
                  "relative flex min-h-24 w-full flex-col items-center gap-1 rounded-lg bg-layer-1 p-1.5 text-center outline-none focus-visible:ring-2 focus-visible:ring-accent-strong",
                  on && "ring-2 ring-accent-primary",
                )}
              >
                <span
                  aria-hidden
                  className="absolute top-1 left-1 grid size-5 place-items-center rounded-full bg-accent-primary text-11 font-semibold text-on-color"
                >
                  {slot + 1}
                </span>
                {item ? <ShowcaseChip item={item} name={name} /> : <span className="size-16" />}
                <span className="line-clamp-2 w-full text-12 leading-tight break-words">{item?.label ?? "…"}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {current && (
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-layer-1 p-1" data-testid="showcase-pin-actions">
          <Button
            variant="ghost"
            className="min-h-11"
            aria-label={`Move ${label} earlier`}
            disabled={index === 0}
            onClick={() => editor.move(index, -1)}
          >
            <ArrowLeft aria-hidden />
            Earlier
          </Button>
          <Button
            variant="ghost"
            className="min-h-11"
            aria-label={`Move ${label} later`}
            disabled={index === editor.pins.length - 1}
            onClick={() => editor.move(index, 1)}
          >
            <ArrowRight aria-hidden />
            Later
          </Button>
          <Button
            variant="ghost"
            className="ml-auto min-h-11"
            aria-label={`Remove ${label} from showcase`}
            onClick={() => {
              editor.remove(current);
              setSelected(null);
            }}
          >
            <X aria-hidden />
            Remove
          </Button>
        </div>
      )}
      {editor.error && (
        <p role="alert" className="text-12 text-danger-primary">
          {editor.error}
        </p>
      )}
    </section>
  );
}

/** How many tiles show before "Show more": the list can hold hundreds of cards. */
export const PAGE = 90;

function Browse({ editor, list, name }: { editor: ShowcaseEditor; list: readonly ShowcaseItem[]; name: string }) {
  const [filter, setFilter] = useState<CandidateFilter>(NO_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const kinds = useMemo(() => kindCounts(list), [list]);
  const finishes = useMemo(() => finishesOf(list), [list]);
  const shown = useMemo(() => filterCandidates(list, filter), [list, filter]);
  const set = (next: Partial<CandidateFilter>) => {
    setFilter((now) => ({ ...now, ...next }));
    setLimit(PAGE);
  };
  return (
    <section aria-labelledby="showcase-browse" className="flex flex-col gap-2">
      <h3 id="showcase-browse" className="text-14 font-semibold">
        Everything you own
      </h3>
      <div className="relative">
        <Label htmlFor="showcase-search" className="sr-only">
          Search what you own
        </Label>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tertiary"
        />
        <Input
          id="showcase-search"
          type="search"
          value={filter.q}
          maxLength={80}
          placeholder="Search cards, trophies, styles…"
          className="pl-9 pointer-coarse:h-11"
          onChange={(event) => set({ q: event.target.value })}
        />
      </div>
      <div
        role="group"
        aria-label="Kind"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]"
        data-testid="showcase-kinds"
      >
        <FilterChip pressed={filter.kind === "all"} onClick={() => set({ kind: "all", finish: "all" })}>
          All <span className="tabular-nums">{list.length}</span>
        </FilterChip>
        {kinds.map((entry) => (
          <FilterChip
            key={entry.kind}
            pressed={filter.kind === entry.kind}
            onClick={() => set({ kind: entry.kind, finish: "all" })}
          >
            {entry.title} <span className="tabular-nums">{entry.count}</span>
          </FilterChip>
        ))}
      </div>
      {filter.kind === "card" && finishes.length > 1 && (
        <div role="group" aria-label="Finish" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <FilterChip pressed={filter.finish === "all"} onClick={() => set({ finish: "all" })}>
            Any finish
          </FilterChip>
          {finishes.map((finish) => (
            <FilterChip key={finish} pressed={filter.finish === finish} onClick={() => set({ finish })}>
              {capital(finish)}
            </FilterChip>
          ))}
        </div>
      )}
      {editor.full && (
        <p className="text-12 text-secondary" data-testid="showcase-full">
          Your showcase is full. Tap a pinned item above and remove it to add another.
        </p>
      )}
      {shown.length === 0 ? (
        <p className="py-6 text-center text-13 text-secondary">
          {list.length === 0
            ? "Nothing to show yet. Open card packs, earn achievements and win season trophies, and they show up here."
            : "Nothing matches. Try another word or kind."}
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2" data-testid="showcase-candidates">
          {shown.slice(0, limit).map((item) => {
            const ref: ShowcaseRef = { kind: item.kind, ref: item.ref };
            const on = editor.has(ref);
            const at = on ? editor.pins.findIndex((pin) => refKey(pin) === refKey(ref)) : -1;
            return (
              <li key={refKey(item)} data-candidate={refKey(item)}>
                {/* oxlint-disable-next-line react/forbid-elements -- a tile with art, not a plain Button */}
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!on && editor.full}
                  onClick={() => editor.toggle(ref)}
                  className={cn(
                    "relative flex h-full min-h-32 w-full flex-col items-center gap-1 rounded-lg bg-layer-1 p-1.5 text-center outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-45",
                    on && "ring-2 ring-accent-primary",
                  )}
                >
                  {on && (
                    <span
                      aria-label={`Pinned ${at + 1} of ${SHOWCASE_MAX}`}
                      className="absolute top-1 right-1 z-10 grid size-6 place-items-center rounded-full bg-accent-primary text-12 font-semibold text-on-color"
                    >
                      {at + 1}
                    </span>
                  )}
                  <ShowcaseChip item={item} name={name} />
                  <span className="line-clamp-2 w-full text-12 leading-tight font-medium break-words">
                    {item.label}
                  </span>
                  <span className="line-clamp-1 w-full text-11 text-secondary">{item.detail}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > limit && (
        <Button variant="outline" className="min-h-11" onClick={() => setLimit((n) => n + PAGE)}>
          Show more ({shown.length - limit} left)
        </Button>
      )}
    </section>
  );
}

/** The lobby side panel (sheet on a phone). */
export function ShowcasePanel({
  name,
  onClose,
  closeTitle,
  compact,
}: {
  name: string;
  onClose: () => void;
  closeTitle: string;
  compact: boolean;
}) {
  const editor = useShowcaseEditor();
  const candidates = useShowcaseCandidates(true);
  const list = useMemo(() => candidates.data?.candidates ?? [], [candidates.data]);
  const items = useMemo(() => {
    const map = new Map<string, ShowcaseItem>();
    for (const item of editor.savedItems) map.set(refKey(item), item);
    for (const item of list) map.set(refKey(item), item);
    return map;
  }, [editor.savedItems, list]);
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="showcase-panel">
      <PanelHeader
        heading={
          <>
            <Sparkles className="size-4 shrink-0" aria-hidden />
            Showcase
          </>
        }
        onClose={onClose}
        closeTitle={closeTitle}
        compact={compact}
      />
      <div className={cn("flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto", compact ? "p-2" : "p-4")}>
        <p className="text-13 text-secondary">
          Up to {SHOWCASE_MAX} things you own float beside your figure here and show on your profile. Tap to pin or
          unpin; it saves by itself.
        </p>
        {editor.loadError ? (
          <p role="alert" className="text-13 text-danger-primary">
            Could not load your showcase. Close this and try again.
          </p>
        ) : (
          <PinnedSlots editor={editor} items={items} name={name} />
        )}
        {candidates.isPending ? (
          <p role="status" className="py-6 text-center text-13 text-secondary">
            Loading what you own…
          </p>
        ) : candidates.isError ? (
          <p role="alert" className="py-6 text-center text-13 text-secondary">
            Could not load your collection. Close this and try again.
          </p>
        ) : (
          <Browse editor={editor} list={list} name={name} />
        )}
      </div>
    </div>
  );
}

/**
 * The Look panel's showcase line: what is pinned now, small, and a button into the Showcase menu.
 */
export function ShowcaseSection({ onOpen }: { onOpen: () => void }) {
  const mine = useShowcase();
  const items = mine.data?.items ?? [];
  return (
    <section aria-labelledby="showcase-heading" className="flex flex-col gap-2 rounded-lg bg-layer-1 p-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <h3 id="showcase-heading" className="text-14 font-medium">
            Showcase
          </h3>
          <span className="text-12 text-secondary">
            Up to {SHOWCASE_MAX} things you own that float beside your figure.
          </span>
        </span>
        <Button variant="outline" size="sm" className="shrink-0 pointer-coarse:h-11" onClick={onOpen}>
          Edit
        </Button>
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Pinned now">
        {Array.from({ length: SHOWCASE_MAX }, (_, i) => {
          const item = items[i];
          return (
            <li
              key={i}
              data-slot-filled={item ? "true" : "false"}
              className={cn(
                "grid size-10 place-items-center rounded-full text-16",
                item ? "bg-surface-1" : "bg-layer-transparent-hover",
              )}
            >
              {item ? <PinnedDot item={item} /> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One filled slot in the summary row: a tiny card face for a card, the item's emoji for the rest. */
function PinnedDot({ item }: { item: ShowcaseItem }) {
  const found = showcaseCard(item);
  return found ? (
    <span role="img" aria-label={item.label}>
      <CardThumb card={found.card} finish={found.finish} className="w-5" />
    </span>
  ) : (
    <span aria-label={item.label}>{item.emoji || "★"}</span>
  );
}
