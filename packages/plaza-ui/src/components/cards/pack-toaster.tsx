import type { ItemPackView } from "@plaza/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { StackToast, ToastStackViewport } from "../ui/toast-stack";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { rulesJustChanged } from "../../lib/rules-changed";
import { FRESH_MS, useCardsMe, type CardsMe } from "../../lib/cards-api";
import { fetchItemPacks, ITEM_PACKS_KEY } from "../../lib/packs-api";
import { ItemPackMini, PackMini } from "../../pages/collection/pack-face";
import { usePlazaLocation } from "../../plaza-context";
import { Button } from "../ui/button";

type Pack = CardsMe["packs"][number];

const STORED = "plaza.cards-pack-ids-seen";
/** Item packs have a mark of their own, so the first look after they joined the toast announces none of the old ones. */
const STORED_ITEMS = "plaza.item-pack-ids-seen";

const read = (key = STORED): string[] | null => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(value) ? value.map(String) : null;
  } catch {
    return null;
  }
};
const write = (ids: readonly string[], key = STORED) => {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* private mode: the toast still shows once per page load */
  }
};

/** A pack the app has just shown the person some other way (the daily pack's dialog): no toast says it again. */
export const markPackShown = (id: string) => write([...(read() ?? []), id]);

/** The packs that arrived since the last look. The first look (`seen === null`) only sets the mark. */
export const newPacks = <P extends Pick<Pack, "id">>(seen: readonly string[] | null, packs: readonly P[]): P[] =>
  seen === null ? [] : packs.filter((pack) => !seen.includes(pack.id));

type CardGain = Pick<Pack, "source" | "level">;
type ItemGain = Pick<ItemPackView, "source" | "note">;

const counted = (n: number, what: string) => (n === 0 ? null : `${n} ${what} ${n === 1 ? "pack" : "packs"}`);

/** What brought the packs, in a word or two; a level wins over the rest, since it is the news. */
function reasonOf(cards: readonly CardGain[], items: readonly ItemGain[]): string {
  // An older server sends no source: a level-up pack.
  const sources = new Set<string>([
    ...cards.map(({ source }) => (source === null || source === "premium_level" ? "level" : source)),
    ...items.map(({ source }) => source),
  ]);
  if (sources.has("level")) {
    const levels = [
      ...cards.map(({ level }) => level),
      ...items.map(({ note }) => Number(/^Level (\d+)$/.exec(note ?? "")?.[1] ?? 0)),
    ];
    const top = Math.max(...levels);
    return top > 0 ? `Level ${top}` : "Level up";
  }
  if (sources.size > 1) return "You got packs";
  if (sources.has("daily")) return cards.length > 0 ? "Daily pack claimed" : "Daily pack streak";
  if (sources.has("season")) return "Season reward";
  if (sources.has("achievement")) return "Achievement";
  if (sources.has("admin") || sources.has("gift")) return "A gift";
  return "You got packs";
}

/** The one toast for everything that arrived together: "Level 10", "1 card pack, 3 item packs". */
export const packToastText = (cards: readonly CardGain[], items: readonly ItemGain[]) => ({
  title: reasonOf(cards, items),
  text: [counted(cards.length, "card"), counted(items.length, "item")].filter(Boolean).join(", "),
});

/** Item packs that come as rewards; one bought in the shop is news to nobody. */
const rewarded = (pack: Pick<ItemPackView, "source">) => pack.source !== "shop";

/** How long a gain waits for the rest of it: card and item packs come from two requests. */
const GATHER_MS = 700;
/** After the rules changed, packs that turn up within this time came from the recount of old work. */
const RECOUNT_QUIET_MS = 15_000;
/** Asking also pays the item packs that are owed, so it need not be often. */
const ITEMS_EVERY_MS = 5 * 60_000;
/** The first look at the item packs waits for the page to stand: a toast is never what somebody came for. */
const ITEMS_AFTER_MS = 4_000;

/**
 * Says so when the viewer has been given packs they have not seen, card packs and item packs in one toast. It shares
 * the `["cards","me"]` query (polled every minute and on focus) and the item packs' one. Packs are told apart by id, so
 * opening some never hides or repeats a gain. Mount once at the root of Plaza.
 */
export function PackToaster() {
  const { href } = usePlazaLocation();
  const queries = useQueryClient();
  const me = useCardsMe();
  const cards = me.data?.packs;
  const since = me.data?.rules_since;
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setAsking(true), ITEMS_AFTER_MS);
    return () => clearTimeout(id);
  }, []);
  const itemQuery = useQuery({
    queryKey: ITEM_PACKS_KEY,
    queryFn: fetchItemPacks,
    enabled: asking,
    refetchInterval: ITEMS_EVERY_MS,
    staleTime: FRESH_MS,
  });
  const items = itemQuery.data?.packs;
  const seenCards = useRef<string[] | null>(read());
  const seenItems = useRef<string[] | null>(read(STORED_ITEMS));
  const quietUntil = useRef(0);
  // What has arrived and is not announced yet.
  const [gained, setGained] = useState<{ cards: Pack[]; items: ItemPackView[] }>({ cards: [], items: [] });
  const [shown, setShown] = useState<(typeof gained & { id: number }) | null>(null);

  useEffect(() => {
    if (!cards) return;
    const fresh = newPacks(seenCards.current && [...seenCards.current, ...(read() ?? [])], cards);
    seenCards.current = cards.map((pack) => pack.id);
    write(seenCards.current);
    // The recount of old work brings many at once and says so in one message (the bell).
    if (rulesJustChanged(since, "plaza.packs-rules")) quietUntil.current = Date.now() + RECOUNT_QUIET_MS;
    const quiet = Date.now() < quietUntil.current;
    if (!quiet && fresh.length === 0) return;
    if (!quiet) setGained((now) => ({ ...now, cards: [...now.cards, ...fresh] }));
    setAsking(true);
    // What paid a card pack often paid item packs too: look now, not in five minutes.
    void queries.invalidateQueries({ queryKey: ITEM_PACKS_KEY });
  }, [cards, since, queries]);
  useEffect(() => {
    if (!items) return;
    const fresh = newPacks(seenItems.current, items).filter(rewarded);
    seenItems.current = items.map((pack) => pack.id);
    write(seenItems.current, STORED_ITEMS);
    if (fresh.length > 0 && Date.now() >= quietUntil.current)
      setGained((now) => ({ ...now, items: [...now.items, ...fresh] }));
  }, [items]);
  const { isFetching } = itemQuery;
  useEffect(() => {
    if (isFetching || gained.cards.length + gained.items.length === 0) return;
    const id = setTimeout(() => {
      setShown((now) => ({ ...gained, id: (now?.id ?? 0) + 1 }));
      setGained({ cards: [], items: [] });
    }, GATHER_MS);
    return () => clearTimeout(id);
  }, [gained, isFetching]);

  const words = shown && packToastText(shown.cards, shown.items);
  const card = shown?.cards[0];
  const item = shown?.items[0];
  const both = card !== undefined && item !== undefined;
  return (
    <Toast.Provider swipeDirection="right" duration={10_000}>
      {shown && (
        <StackToast
          key={shown.id}
          onGone={() => setShown((now) => (now?.id === shown.id ? null : now))}
          data-testid="pack-toast"
        >
          <span className="flex shrink-0 gap-1" aria-hidden>
            {card && <PackMini kind={card.kind} category={card.category} className="w-8!" />}
            {item && <ItemPackMini kind={item.kind} className="w-8!" />}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Toast.Title className="text-14 font-semibold text-accent-primary">{words?.title}</Toast.Title>
            <Toast.Description className="text-14 text-secondary">{words?.text}</Toast.Description>
          </div>
          <Toast.Action altText="Open your packs" asChild>
            <Button asChild size="sm">
              <Link to={href(both ? "/collection" : card ? "/collection/open" : "/collection/shop?tab=packs")}>
                {both ? "See them" : "Open"}
              </Link>
            </Button>
          </Toast.Action>
        </StackToast>
      )}
      <ToastStackViewport order={1} />
    </Toast.Provider>
  );
}
