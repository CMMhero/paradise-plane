import {
  PACK_RARITIES,
  SHOP_SHELVES,
  shopItem,
  type CollectionMe,
  type InventoryItemId,
  type PutEquip,
} from "@plaza/contracts";
import { focusDialog } from "./collectible-detail";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { CoinArt } from "../../components/coins/coin";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { withPart } from "../../features/lobby/avatar-parts";
import { INVENTORY_KEY, putCarry } from "../../features/lobby/inventory-api";
import { fetchLobbyMe, saveAvatar } from "../../features/lobby/lobby-api";
import { LOBBY_ME_KEY } from "../../features/lobby/use-lobby";
import { shopBought } from "../../lib/shop-events";
import { COLLECTION_ME_KEY, putEquip } from "../../lib/collection-api";
import { buyShopItem, ITEM_PACKS_KEY, PacksApiError } from "../../lib/packs-api";
import { cn } from "../../lib/utils";
import { rarityColor, rarityLabel } from "./collection-model";
import { Chip, SortSelect } from "./filter-toolbar";
import { PACK_RARITY_COLOUR, PackItemArt } from "./pack-item-art";
import { WearingMark } from "./collection-items";
import { TileHint } from "./tile-hint";
import { filterShop, NO_SHOP_FILTER, shopEntries, type ShopEntry, type ShopFilter, type ShopSort } from "./shop-filter";

const PAGE = 24;
const SORTS = [
  { value: "price", label: "Cheapest" },
  { value: "price-desc", label: "Dearest" },
  { value: "name", label: "Name" },
] as const satisfies readonly { value: ShopSort; label: string }[];

/** A price: the coin and the number. */
export function Price({ coins, className }: { coins: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", className)}>
      <CoinArt className="size-3.5" />
      {coins}
      <span className="sr-only"> coins</span>
    </span>
  );
}

function ShopTile({
  entry,
  name,
  short,
  onOpen,
}: {
  entry: ShopEntry;
  name: string;
  short: boolean;
  onOpen: () => void;
}) {
  return (
    <li className="min-w-0 [contain-intrinsic-size:auto_170px] [content-visibility:auto]">
      <TileHint tip={{ name: entry.name, rarity: rarityLabel(entry.rarity), how: entry.how }}>
        {/* oxlint-disable-next-line react/forbid-elements -- a whole tile is the tap target; Button's chrome does not fit */}
        <button
          type="button"
          onClick={onOpen}
          data-testid="shop-item"
          data-item={entry.key}
          data-owned={entry.owned || undefined}
          aria-label={`${entry.name}, ${rarityLabel(entry.rarity)}, ${entry.owned ? "owned" : `${entry.price} coins`}. Open details`}
          data-worn={(entry.owned && entry.worn) || undefined}
          className="ct flex h-full w-full min-w-0 flex-col gap-2 rounded-xl bg-layer-transparent-hover p-2 text-left outline-none transition-colors hover:bg-layer-transparent-active"
        >
          <span className="ct-pic">
            <PackItemArt itemKey={entry.key} name={name} size="tile" />
            {entry.owned && entry.worn && <WearingMark />}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5 px-0.5">
            <span className="truncate text-14 font-medium">{entry.name}</span>
            <span className="flex min-w-0 items-center justify-between gap-1.5 text-12">
              <span className="truncate font-medium" style={{ color: rarityColor(entry.rarity) }}>
                {rarityLabel(entry.rarity)}
              </span>
              {entry.owned ? (
                <span className="flex items-center gap-1 text-secondary">
                  <Check className="size-3.5" aria-hidden /> {entry.worn ? "Worn" : "Owned"}
                </span>
              ) : (
                <Price coins={entry.price} className={cn("text-13", short && "opacity-55")} />
              )}
            </span>
          </span>
        </button>
      </TileHint>
    </li>
  );
}

/** Puts a bought item on: a look part on the figure, a style on the profile, a gadget in the hand. */
async function wear(key: string): Promise<void> {
  const item = shopItem(key);
  if (!item) return;
  if (item.kind === "item") await putCarry(item.value as InventoryItemId);
  else if (["border", "name_style", "card_style", "background", "title"].includes(item.kind))
    await putEquip({ [item.kind]: item.value } as PutEquip);
  else {
    // From the server, not the cache: the look may have changed in another tab a moment ago.
    const { avatar } = await fetchLobbyMe();
    await saveAvatar(withPart(avatar, item.kind, item.value));
  }
}

/** One item up close: the preview, what it costs next to what you have, a confirm, and "Wear now". */
function ShopDetail({ entry, name, coins }: { entry: ShopEntry; name: string; coins: number }) {
  const queries = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  // One id for this purchase, kept across retries, so a lost answer or a double click buys once.
  const [requestId] = useState(() => crypto.randomUUID());
  const refresh = () => {
    for (const queryKey of [ITEM_PACKS_KEY, COLLECTION_ME_KEY, LOBBY_ME_KEY, INVENTORY_KEY])
      void queries.invalidateQueries({ queryKey });
  };
  const buy = useMutation({
    mutationFn: () => buyShopItem(entry.key, requestId),
    onSuccess: () => {
      shopBought();
      refresh();
    },
    onError: (error) => {
      if (error instanceof PacksApiError) refresh();
    },
  });
  const put = useMutation({ mutationFn: () => wear(entry.key), onSuccess: refresh });

  const code = buy.error instanceof PacksApiError ? buy.error.code : null;
  const bought = buy.isSuccess;
  const owned = entry.owned || bought || code === "owned";
  const have = buy.data?.coins ?? coins;
  const missing = entry.price - have;
  const gadget = entry.kind === "item";
  const worn = put.isSuccess || (entry.worn && !gadget);
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-10">{entry.name}</DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold" style={{ color: rarityColor(entry.rarity) }}>
            {rarityLabel(entry.rarity)}
          </span>
          <Badge variant={owned ? "secondary" : "outline"}>{owned ? "Owned" : <Price coins={entry.price} />}</Badge>
        </DialogDescription>
      </DialogHeader>
      <PackItemArt itemKey={entry.key} name={name} size="large" detail />
      {!owned && (
        <div className="flex flex-col gap-1">
          <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">Ways to get it</h3>
          <p className="text-14" data-testid="shop-ways">
            {entry.requirement}
          </p>
        </div>
      )}
      <p className="text-13 text-secondary" data-testid="shop-balance" aria-live="polite">
        {bought
          ? `Bought for ${buy.data.price} coins. It is yours to keep. You have ${have} coins left.`
          : owned
            ? `You already have this one. You have ${have} coins.`
            : missing > 0
              ? `You have ${have} coins, ${missing} short.`
              : confirming
                ? `Spend ${entry.price} of your ${have} coins? You keep ${have - entry.price}.`
                : `You have ${have} coins.`}
      </p>
      <div className="flex flex-wrap gap-2 pb-1">
        {owned ? (
          <Button
            onClick={() => put.mutate()}
            disabled={put.isPending || worn}
            data-testid="shop-wear"
            className="max-sm:h-11 @max-xl/page:flex-1"
          >
            {worn ? (gadget ? "In your hand" : "Worn") : gadget ? "Carry it now" : "Wear now"}
          </Button>
        ) : confirming ? (
          <>
            <Button
              autoFocus
              onClick={() => buy.mutate()}
              disabled={buy.isPending || missing > 0}
              data-testid="shop-confirm"
              className="max-sm:h-11 @max-xl/page:flex-1"
            >
              {buy.isPending ? "Buying…" : `Yes, buy for ${entry.price}`}
            </Button>
            <Button
              variant="outline"
              disabled={buy.isPending}
              onClick={() => setConfirming(false)}
              className="max-sm:h-11 @max-xl/page:flex-1"
            >
              Not now
            </Button>
          </>
        ) : (
          <Button
            onClick={() => setConfirming(true)}
            disabled={missing > 0}
            data-testid="shop-buy"
            className="max-sm:h-11 @max-xl/page:flex-1"
          >
            <CoinArt /> Buy for {entry.price}
          </Button>
        )}
      </div>
      {((buy.isError && code !== "owned") || put.isError) && (
        <p role="alert" className="text-13 text-danger-primary">
          {put.isError
            ? "Could not put it on. Try again."
            : code === "coins"
              ? "Not enough coins."
              : "That did not go through. Try again: you will not pay twice."}
        </p>
      )}
    </>
  );
}

/**
 * The shop's single items: every pack item and every item a level opens, for a price by rarity. `?item=<key>`
 * opens one, which is how the Collection's locked items link here.
 */
export function ShopItems({ data, name, coins }: { data: CollectionMe; name: string; coins: number }) {
  const [filter, setFilter] = useState<ShopFilter>(NO_SHOP_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const [params, setParams] = useSearchParams();
  const entries = useMemo(() => shopEntries(data), [data]);
  const query = useDeferredValue(filter.query);
  const shown = useMemo(() => filterShop(entries, { ...filter, query }, coins), [entries, filter, query, coins]);
  const change = (next: Partial<ShopFilter>) => {
    setFilter((now) => ({ ...now, ...next }));
    setLimit(PAGE);
  };
  const open = (key: string | null) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        if (key) next.set("item", key);
        else next.delete("item");
        return next;
      },
      { replace: true },
    );
  const picked = entries.find((entry) => entry.key === params.get("item")) ?? null;

  return (
    <div className="flex flex-col gap-3" data-testid="shop-items">
      <div className="flex gap-2">
        <Input
          type="search"
          value={filter.query}
          onChange={(event) => change({ query: event.target.value })}
          placeholder="Search the shop"
          aria-label="Search the shop"
          className="min-w-0 flex-1 max-sm:h-11"
        />
        <SortSelect value={filter.sort} onChange={(sort) => change({ sort })} options={SORTS} />
      </div>
      <div
        role="group"
        aria-label="Shelf"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] @xl/page:flex-wrap"
      >
        <Chip pressed={filter.shelf === "all"} onClick={() => change({ shelf: "all" })}>
          All
        </Chip>
        {SHOP_SHELVES.map((shelf) => (
          <Chip key={shelf.id} pressed={filter.shelf === shelf.id} onClick={() => change({ shelf: shelf.id })}>
            {shelf.name}
          </Chip>
        ))}
      </div>
      <div
        role="group"
        aria-label="Filters"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] @xl/page:flex-wrap"
      >
        <Chip pressed={filter.affordable} onClick={() => change({ affordable: !filter.affordable })}>
          Can afford
        </Chip>
        <Chip pressed={filter.showOwned} onClick={() => change({ showOwned: !filter.showOwned })}>
          Show owned
        </Chip>
        {PACK_RARITIES.map((rarity) => (
          <Chip
            key={rarity}
            color={PACK_RARITY_COLOUR[rarity]}
            pressed={filter.rarities.includes(rarity)}
            onClick={() =>
              change({
                rarities: filter.rarities.includes(rarity)
                  ? filter.rarities.filter((r) => r !== rarity)
                  : [...filter.rarities, rarity],
              })
            }
          >
            {rarityLabel(rarity)}
          </Chip>
        ))}
      </div>
      <p className="text-12 text-secondary" role="status">
        {shown.length} {shown.length === 1 ? "item" : "items"}
      </p>
      {shown.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-layer-1 p-5">
          <p className="text-13">Nothing matches.</p>
          <Button variant="outline" onClick={() => change(NO_SHOP_FILTER)}>
            Clear filters
          </Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-2 @xl/page:grid-cols-3 @2xl/page:grid-cols-4 @[60rem]/page:grid-cols-6">
          {shown.slice(0, limit).map((entry) => (
            <ShopTile
              key={entry.key}
              entry={entry}
              name={name}
              short={entry.price > coins}
              onOpen={() => open(entry.key)}
            />
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <Button variant="outline" className="self-center max-sm:h-11" onClick={() => setLimit((n) => n + PAGE)}>
          Show more
        </Button>
      )}
      <Dialog open={picked !== null} onOpenChange={(next) => !next && open(null)}>
        <DialogContent className="sm:max-w-md" data-testid="shop-detail" onOpenAutoFocus={focusDialog}>
          {picked && <ShopDetail key={picked.key} entry={picked} name={name} coins={coins} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
