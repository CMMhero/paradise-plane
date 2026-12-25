import {
  ITEM_PACK_BONUS,
  ITEM_PACK_KINDS,
  ITEM_PACK_SPECS,
  LOGIN_CARD_DAYS,
  packBonusText,
  presenceRules,
  packOdds,
  packPool,
  PITY_PACKS,
  STARTING_COINS_CAP,
  STREAK_COIN_EVERY,
  STREAK_COINS,
  WORK_XP_PER_COIN,
  type ItemPackKind,
  type ItemPacksMe,
  type ItemPackView,
  type VisitState,
} from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { CoinArt } from "../../components/coins/coin";
import { nextVisitText, VisitDots } from "../../components/coins/visit-dots";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Progress } from "../../components/ui/progress";
import { Skeleton } from "../../components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useMe } from "../../hooks/use-me";
import { shopBought } from "../../lib/shop-events";
import { useCollectionMe } from "../../lib/collection-api";
import { buyItemPack, ITEM_PACKS_KEY, PacksApiError, useItemPacks } from "../../lib/packs-api";
import { usePlazaLocation } from "../../plaza-context";
import { ItemPackStage } from "./item-pack-stage";
import { ItemPackMini } from "./pack-face";
import { PACK_RARITY_COLOUR, PackItemArt } from "./pack-item-art";
import { ShopItems } from "./shop-items";
import "./item-packs.css";

const pct = (n: number) => (n >= 1 ? `${n.toFixed(n % 1 === 0 ? 0 : 1)}%` : `${n.toFixed(2)}%`);

/** One pack kind in the shop: the pouch, the price, the pity count, the odds and the set. */
function PackOffer({
  kind,
  coins,
  dry,
  owned,
  name,
  onBought,
}: {
  kind: ItemPackKind;
  coins: number;
  dry: number;
  owned: ReadonlySet<string>;
  name: string;
  onBought: (pack: ItemPackView) => void;
}) {
  const spec = ITEM_PACK_SPECS[kind];
  const pool = packPool(kind);
  const queries = useQueryClient();
  const [showSet, setShowSet] = useState(false);
  const buy = useMutation({
    // A fresh id per click: a retry of the same click (the network) buys once on the server.
    mutationFn: () => buyItemPack(kind, crypto.randomUUID()),
    onSuccess: (bought) => {
      void queries.invalidateQueries({ queryKey: ITEM_PACKS_KEY });
      shopBought();
      onBought(bought.pack);
    },
  });
  const have = pool.filter((item) => owned.has(item.key)).length;
  const left = Math.max(1, PITY_PACKS - dry);
  const short = coins < spec.price;
  return (
    <Card className="flex flex-col gap-3" data-testid="pack-offer" data-kind={kind}>
      <div className="flex items-center gap-3">
        <ItemPackMini kind={kind} />
        <div className="min-w-0 flex-1">
          <h2 className="text-16 font-semibold">{spec.name}</h2>
          <p className="text-13 text-secondary">{spec.blurb}</p>
          <p className="text-12 text-secondary">
            {spec.size} items · {have}/{pool.length} collected
          </p>
        </div>
      </div>
      <table className="w-full text-12" data-testid="pack-odds">
        <thead>
          <tr className="text-secondary">
            <th className="text-left font-medium">Rarity</th>
            <th className="text-right font-medium">Per item slot</th>
            <th className="text-right font-medium">Each item</th>
          </tr>
        </thead>
        <tbody>
          {packOdds(kind).map((odds) => (
            <tr key={odds.rarity}>
              <td>
                <span
                  className="mr-1.5 inline-block size-2 rounded-full"
                  style={{ background: PACK_RARITY_COLOUR[odds.rarity] }}
                />
                {odds.rarity} ({odds.items})
              </td>
              <td className="text-right">{pct(odds.slot_pct)}</td>
              <td className="text-right">{odds.items === 0 ? "-" : pct(odds.item_pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-12 text-secondary" data-testid="pack-pity">
        Rare or better guaranteed within {left} {left === 1 ? "pack" : "packs"}. Bonus: {packBonusText(ITEM_PACK_BONUS)}
        .
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={short || buy.isPending} onClick={() => buy.mutate()} data-testid="pack-buy">
          <CoinArt /> Buy for {spec.price}
        </Button>
        <Button variant="outline" onClick={() => setShowSet((v) => !v)}>
          {showSet ? "Hide the set" : "See the set"}
        </Button>
      </div>
      {short && <p className="text-12 text-secondary">You need {spec.price - coins} more coins.</p>}
      {buy.isError && (
        <p className="text-12 text-danger-primary" role="alert">
          {buy.error instanceof PacksApiError && buy.error.code === "coins"
            ? "Not enough coins."
            : "That did not go through. Try again."}
        </p>
      )}
      {showSet && (
        <div className="grid grid-cols-3 gap-2 @xl/page:grid-cols-4" data-testid="pack-set">
          {pool.map((item) => (
            <div key={item.key} className="flex flex-col gap-1 text-center">
              <PackItemArt itemKey={item.key} name={name} size="tile" locked={!owned.has(item.key)} />
              <span className="truncate text-12 font-medium">{item.name}</span>
              <span className="text-11 leading-4 text-secondary">
                <span style={{ color: PACK_RARITY_COLOUR[item.rarity] }}>{item.rarity}</span> ·{" "}
                {owned.has(item.key) ? "Owned" : "Locked"}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** The visit card and today's lobby time: the small coins that come from being here. */
export function DailyCoins({ visit }: { visit: VisitState }) {
  const { lobbyMinutes, lobbyDaily } = visit.rules ?? presenceRules(false);
  const left = lobbyMinutes - (visit.lobby_minutes % lobbyMinutes);
  const full = visit.lobby_coins >= lobbyDaily;
  return (
    <div className="grid gap-2 @xl/page:grid-cols-2" data-testid="daily-coins">
      <section className="flex flex-col gap-2 rounded-lg bg-layer-2/50 px-3 py-2.5" aria-label="Daily visit">
        <h3 className="flex flex-wrap items-baseline justify-between gap-x-2 text-13 font-medium">
          Daily visit
          <span className="text-12 text-secondary">
            Day {visit.stamp} of {LOGIN_CARD_DAYS}
          </span>
        </h3>
        <VisitDots visit={visit} />
        <p className="text-12 text-secondary">{nextVisitText(visit)}. Weekends and days off do not reset it.</p>
      </section>
      <section className="flex flex-col gap-2 rounded-lg bg-layer-2/50 px-3 py-2.5" aria-label="Time in the lobby">
        <h3 className="flex flex-wrap items-baseline justify-between gap-x-2 text-13 font-medium">
          Lobby today
          <span className="text-12 text-secondary">
            {visit.lobby_coins} of {lobbyDaily} {lobbyDaily === 1 ? "coin" : "coins"}
          </span>
        </h3>
        <div className="flex h-6 items-center">
          <Progress
            className="h-2"
            aria-label="Active minutes toward today's lobby coins"
            value={Math.min(visit.lobby_minutes, lobbyMinutes * lobbyDaily)}
            max={lobbyMinutes * lobbyDaily}
          />
        </div>
        <p className="text-12 text-secondary">
          {full
            ? "Done for today. It starts again tomorrow."
            : `${left} more active ${left === 1 ? "minute" : "minutes"} for the next coin. Standing idle does not count.`}
        </p>
      </section>
    </div>
  );
}

/** Coins in hand and where they came from. */
export function CoinCard({ coins, visit }: { coins: ItemPacksMe["coins"]; visit?: VisitState }) {
  const rates = coins.rates ?? { work: WORK_XP_PER_COIN, games: WORK_XP_PER_COIN };
  const balanced = rates.games !== rates.work;
  const { card, lobbyMinutes, lobbyDaily } = visit?.rules ?? presenceRules(balanced);
  const perCard = card.reduce((sum, n) => sum + n, 0);
  const sources = [
    { label: "Work", value: coins.sources.work, how: `1 coin per ${rates.work} XP` },
    { label: "Daily games", value: coins.sources.games, how: `1 coin per ${rates.games} XP` },
    ...(coins.sources.effort
      ? [
          {
            label: "Work rewards",
            value: coins.sources.effort,
            how: "first item of the week, weeks in a row, monthly goal, high levels",
          },
        ]
      : []),
    // The 2.48 rules pay none for it: weeks in a row are in the work rewards. What it paid stays listed.
    ...(balanced && coins.sources.streak === 0
      ? []
      : [
          {
            label: "Work-day streak",
            value: coins.sources.streak,
            how: balanced
              ? "from before the new rules"
              : `${STREAK_COINS} coins every ${STREAK_COIN_EVERY} days in a row`,
          },
        ]),
    {
      label: "Daily visits",
      value: coins.sources.login ?? 0,
      how: `${perCard} ${perCard === 1 ? "coin" : "coins"} per ${LOGIN_CARD_DAYS} visit days`,
    },
    {
      label: "Lobby time",
      value: coins.sources.lobby ?? 0,
      how: `1 coin per ${lobbyMinutes} active minutes, ${lobbyDaily} a day`,
    },
    { label: "Found in packs", value: coins.sources.packs ?? 0, how: "a chance in every pack" },
    { label: "Starting coins", value: coins.starting, how: `from earlier work this year, up to ${STARTING_COINS_CAP}` },
  ];
  return (
    <Card className="flex flex-col gap-3" data-testid="coin-balance">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2">
          <CoinArt className="size-7" />
          <span className="text-24 font-semibold tabular-nums">{coins.balance}</span>
          <span className="text-13 text-secondary">coins</span>
        </span>
        <span className="text-12 text-secondary">{coins.spent} spent. Spending never lowers your XP or level.</span>
      </div>
      <dl className="grid grid-cols-2 gap-2 @xl/page:grid-cols-4" aria-label="Where your coins came from">
        {sources.map((source) => (
          <div
            key={source.label}
            className="flex flex-col rounded-lg bg-layer-2/50 px-3 py-2 @max-xl/page:last:col-span-2"
          >
            <dt className="text-12 text-secondary">{source.label}</dt>
            <dd className="text-14 font-semibold tabular-nums">{source.value}</dd>
            <dd className="text-12 text-secondary">{source.how}</dd>
          </div>
        ))}
      </dl>
      {visit && <DailyCoins visit={visit} />}
    </Card>
  );
}

/**
 * `/collection/shop`: coins and where they come from, the packs waiting, then two shelves: single items
 * (`shop-items.tsx`) and the three packs with their odds and pity count. Opening a pack takes the stage on top.
 */
export function ItemShopPage() {
  const { href } = usePlazaLocation();
  const me = useMe();
  const name = me.data?.display_name || me.data?.name || "You";
  const packs = useItemPacks();
  const collection = useCollectionMe();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "packs" ? "packs" : "items";
  const [current, setCurrent] = useState<ItemPackView | null>(null);
  const owned = useMemo(() => new Set((packs.data?.owned ?? []).map((o) => o.key)), [packs.data]);
  const waiting = useMemo(() => (packs.data?.packs ?? []).filter((p) => p.id !== current?.id), [packs.data, current]);
  const openNext = useCallback(() => setCurrent(waiting[0] ?? null), [waiting]);

  return (
    <div className="tcg-root flex flex-col gap-3">
      <PageHeader title="Shop" back={{ to: href("/collection"), label: "Collection" }} />
      {packs.isPending && <Skeleton className="h-96 rounded-xl bg-layer-1" aria-label="Loading" />}
      {packs.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load the shop.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void packs.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {current && (
        <ItemPackStage
          key={current.id}
          packId={current.id}
          kind={current.kind}
          note={current.note}
          name={name}
          nextPack={waiting.length > 0 ? { left: waiting.length, open: openNext } : null}
          onDone={() => setCurrent(null)}
        />
      )}
      {packs.data && (
        <>
          <CoinCard coins={packs.data.coins} visit={packs.data.visit} />
          {waiting.length > 0 && (
            <Card className="flex flex-wrap items-center gap-3" data-testid="item-packs-waiting">
              <div className="flex gap-1">
                {waiting.slice(0, 4).map((pack) => (
                  <ItemPackMini key={pack.id} kind={pack.kind} className="ipk-strip-mini" />
                ))}
              </div>
              <p className="min-w-40 flex-1 text-14 font-semibold">
                {waiting.length} item {waiting.length === 1 ? "pack" : "packs"} waiting
              </p>
              <Button onClick={() => setCurrent(waiting[0]!)} data-testid="item-pack-open">
                Open
              </Button>
            </Card>
          )}
          <Tabs
            value={tab}
            onValueChange={(next) => setParams(next === "packs" ? { tab: "packs" } : {}, { replace: true })}
          >
            <TabsList aria-label="Shop">
              <TabsTrigger value="items">Items</TabsTrigger>
              <TabsTrigger value="packs">Packs</TabsTrigger>
            </TabsList>
            <TabsContent value="items">
              {collection.data ? (
                <ShopItems data={collection.data} name={name} coins={packs.data.coins.balance} />
              ) : collection.isError ? (
                <Card>
                  <p className="text-13 text-danger-primary">Could not load the items.</p>
                  <Button className="mt-3" variant="outline" size="sm" onClick={() => void collection.refetch()}>
                    Try again
                  </Button>
                </Card>
              ) : (
                <Skeleton className="h-96 rounded-xl bg-layer-1" aria-label="Loading" />
              )}
            </TabsContent>
            <TabsContent value="packs">
              <p className="text-13 text-secondary">
                A pack is cheaper than an item, but you do not choose what is in it. Duplicates can drop and pay nothing
                back. A few also come free, for every 5th and 10th level, the achievements that take weeks, long daily
                pack streaks and the best places of a season.
              </p>
              <div className="grid gap-3 @4xl/page:grid-cols-3">
                {ITEM_PACK_KINDS.map((kind) => (
                  <PackOffer
                    key={kind}
                    kind={kind}
                    coins={packs.data.coins.balance}
                    dry={packs.data.dry[kind] ?? 0}
                    owned={owned}
                    name={name}
                    onBought={(pack) => setCurrent(pack)}
                  />
                ))}
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
