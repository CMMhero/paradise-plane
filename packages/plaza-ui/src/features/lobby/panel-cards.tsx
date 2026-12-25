import type { Finish, LobbyHeldCard } from "@plaza/contracts";
import { heldCardOf } from "@plaza/contracts";
import { Hand, Search, Undo2 } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CardThumb } from "../../components/cards/card-thumb";
import { RARITY_INFO } from "../../components/cards/card-model";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { useCardsMe } from "../../lib/cards-api";
import { cn } from "../../lib/utils";
import { cardFacts } from "./item-facts";
import { TipArea, tipKey } from "./item-tip";
import { CARD_PAGE, CARD_SORTS, cardRows, searchRows, sortRows, type CardSort } from "./held-card-list";

/**
 * The Cards part of the Inventory (Apps > You > Inventory): pick one card from your book to hold in
 * the lobby. Everyone in the room sees it in your hand, with its art and finish, and can look at it
 * large from your person card. A search box, a rarity / name / newest sort, the real small card face
 * on each tile with its finish named, and a page of tiles at a time (more as you scroll, so a book of
 * hundreds stays quick). Every tile is at least 44px of touch target.
 */

const FINISH_WORD: Record<Finish, string> = {
  standard: "Standard",
  foil: "Foil",
  holo: "Holo",
  special: "Special",
  rainbow: "Rainbow",
  heat: "Heat tint",
  xray: "Radiograph",
};
export const finishWord = (finish: Finish): string => FINISH_WORD[finish];

/** What is in the hand, in the "In your hand" box: the small face, the name, Show card and Put away. */
export function HeldCardSummary({
  held,
  onShow,
  onPutAway,
  busy,
}: {
  held: LobbyHeldCard | undefined;
  onShow: () => void;
  onPutAway: () => void;
  busy: boolean;
}) {
  const print = heldCardOf(held);
  if (!print) return null;
  const { card, finish } = print;
  return (
    <div className="flex flex-col gap-3" data-testid="inventory-held-card">
      <div className="flex items-center gap-3">
        <CardThumb card={card} finish={finish} className="w-14 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-medium">{card.name}</p>
          <p className="text-12 text-secondary">
            {RARITY_INFO[card.rarity].label} · {FINISH_WORD[finish]}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" onClick={onShow} aria-keyshortcuts="E">
          <Hand aria-hidden />
          Show card
        </Button>
        <Button variant="ghost" className="min-h-11" disabled={busy} onClick={onPutAway}>
          <Undo2 aria-hidden />
          Put away
        </Button>
      </div>
    </div>
  );
}

/** The picker: search, sort, and a page of tiles that grows as the end of the list comes into view. */
export function CardsSection({
  held,
  onHold,
  busy,
}: {
  held: LobbyHeldCard | undefined;
  onHold: (card: { id: string; finish: Finish } | null) => void;
  busy: boolean;
}) {
  const me = useCardsMe({ poll: false });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CardSort>("rarity");
  const [shown, setShown] = useState(CARD_PAGE);
  const deferred = useDeferredValue(query);
  const rows = useMemo(() => cardRows(me.data?.owned ?? []), [me.data]);
  const list = useMemo(() => sortRows(searchRows(rows, deferred), sort), [rows, deferred, sort]);
  const holding = held ? `${held.id}:${held.finish}` : null;

  // A new search or sort starts at the top page again.
  useEffect(() => setShown(CARD_PAGE), [deferred, sort]);

  const end = useRef<HTMLLIElement>(null);
  const more = shown < list.length;
  useEffect(() => {
    const node = end.current;
    if (!node || !more || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver(
      (hits) => {
        if (hits.some((hit) => hit.isIntersecting)) setShown((n) => n + CARD_PAGE);
      },
      { rootMargin: "240px" },
    );
    watch.observe(node);
    return () => watch.disconnect();
  }, [more, shown]);

  return (
    <section aria-labelledby="inventory-cards" data-testid="inventory-cards">
      <h3 id="inventory-cards" className="mb-2 text-13 font-semibold">
        Cards {rows.length > 0 && <span className="font-regular text-secondary">({rows.length})</span>}
      </h3>
      {me.isPending ? (
        <p className="text-13 text-secondary">Opening your book…</p>
      ) : me.isError ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-13 text-secondary">Your cards did not load.</p>
          <Button variant="outline" className="min-h-11" onClick={() => void me.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-13 text-secondary">No cards yet. Open a pack in the Collection and pick one to hold here.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-40 flex-1">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-tertiary"
              />
              <Input
                type="search"
                inputMode="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, rarity, finish"
                aria-label="Search your cards"
                className="pl-8"
              />
            </div>
            <div role="group" aria-label="Sort cards" className="flex gap-1">
              {CARD_SORTS.map((option) => (
                <Button
                  key={option.id}
                  variant={sort === option.id ? "secondary" : "ghost"}
                  className="min-h-11"
                  aria-pressed={sort === option.id}
                  onClick={() => setSort(option.id)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          </div>
          {list.length === 0 ? (
            <p className="text-13 text-secondary">No card matches “{deferred.trim()}”.</p>
          ) : (
            <TipArea
              factsOf={(key) => {
                const row = rows.find((one) => one.key === key);
                return row ? cardFacts(row.card, FINISH_WORD[row.finish], new Date(row.at).toISOString()) : null;
              }}
            >
              <ul
                className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2"
                data-testid="inventory-card-list"
              >
                {list.slice(0, shown).map((row) => {
                  const on = holding === row.key;
                  return (
                    <li
                      key={row.key}
                      data-card-tile={row.key}
                      {...tipKey(row.key)}
                      className="[content-visibility:auto] [contain-intrinsic-size:auto_9.5rem]"
                    >
                      <Button
                        variant="ghost"
                        className={cn(
                          "h-auto w-full flex-col items-stretch gap-1 rounded-lg p-1.5 text-left whitespace-normal",
                          on && "bg-accent-subtle ring-2 ring-accent-strong",
                        )}
                        aria-pressed={on}
                        aria-label={`${on ? "Put away" : "Hold"} ${row.card.name}, ${RARITY_INFO[row.card.rarity].label}, ${FINISH_WORD[row.finish]}`}
                        disabled={busy}
                        onClick={() => onHold(on ? null : { id: row.card.id, finish: row.finish })}
                      >
                        <CardThumb card={row.card} finish={row.finish} className="w-full" />
                        <span className="truncate text-12 font-medium text-primary">{row.card.name}</span>
                        <span className="flex items-center gap-1 text-11 text-secondary">
                          <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: RARITY_INFO[row.card.rarity].color }}
                          />
                          <span className="truncate">{FINISH_WORD[row.finish]}</span>
                          {row.count > 1 && <span className="ml-auto shrink-0">×{row.count}</span>}
                        </span>
                      </Button>
                    </li>
                  );
                })}
                {more && <li ref={end} aria-hidden className="col-span-full h-1" />}
              </ul>
            </TipArea>
          )}
        </div>
      )}
    </section>
  );
}
