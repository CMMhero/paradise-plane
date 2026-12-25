import type { PackBonus, PackCategory, PackKind } from "@plaza/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { PageHeader } from "../../components/ui/page-header";
import { Skeleton } from "../../components/ui/skeleton";
import { CardInspector, type Inspected } from "../../components/cards/card-inspector";
import { CARD_TOTAL } from "../../components/cards/catalog";
import { TcgCard } from "../../components/cards/tcg-card";
import { CARDS_ME_KEY, openPack, useCardsMe } from "../../lib/cards-api";
import { ITEM_PACKS_KEY } from "../../lib/packs-api";
import { usePlazaLocation } from "../../plaza-context";
import { dealtCards, PackStage } from "./pack-opening";
import { bonusTokens, hasBonus } from "./pack-bonus";
import type { Pull } from "./pack-flow";
import "./pack-stage.css";

type Pinned = { id: string; kind: PackKind; category: PackCategory; note: string | null };
const pin = ({ id, kind, category, note }: Pinned): Pinned => ({ id, kind, category, note });

/**
 * Opens packs one at a time, oldest first. The pack on the stage is pinned by id: opening it makes
 * the server drop it from `packs`, and the stage must stay on its summary until the person asks
 * for the next one (the stage's "Open another pack" button, or a tap on its empty space).
 */
export function OpenPacksPage() {
  const { href } = usePlazaLocation();
  const me = useCardsMe({ poll: false });
  // The pack on the stage, pinned with its kind and note: opening it drops it from `packs`.
  const [current, setCurrent] = useState<Pinned | null>(null);
  const packs = useMemo(() => me.data?.packs ?? [], [me.data]);

  // Pin the first pack as soon as it is known (set during render, guarded, so there is no frame without it).
  if (current === null && packs[0]) setCurrent(pin(packs[0]));

  const queries = useQueryClient();
  // "Open all": every waiting pack, one after the other, no show; the pulls land in one summary.
  const [batch, setBatch] = useState<{
    state: "running" | "done" | "error";
    opened: number;
    pulls: Pull[];
    /** Coins and XP of all the packs together. */
    bonus: PackBonus;
  } | null>(null);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const openAll = async () => {
    const ids = packs.map((pack) => pack.id);
    const pulls: Pull[] = [];
    const bonus: PackBonus = { xp: 0, coins: 0 };
    setBatch({ state: "running", opened: 0, pulls, bonus });
    try {
      for (const [done, id] of ids.entries()) {
        const result = await openPack(id);
        pulls.push(...[...result.cards].sort((a, b) => a.slot - b.slot));
        bonus.xp += result.bonus.xp;
        bonus.coins += result.bonus.coins;
        setBatch({ state: "running", opened: done + 1, pulls: [...pulls], bonus: { ...bonus } });
      }
      setBatch({ state: "done", opened: ids.length, pulls, bonus });
    } catch {
      setBatch((now) => ({ state: "error", opened: now?.opened ?? 0, pulls: now?.pulls ?? pulls, bonus }));
    } finally {
      void queries.invalidateQueries({ queryKey: CARDS_ME_KEY });
      if (hasBonus(bonus)) {
        void queries.invalidateQueries({ queryKey: ["xp", "me"] });
        void queries.invalidateQueries({ queryKey: ITEM_PACKS_KEY });
      }
    }
  };
  const nextPack = packs.find((pack) => pack.id !== current?.id);
  const left = packs.filter((pack) => pack.id !== current?.id).length;
  const openNext = useCallback(() => {
    if (nextPack) setCurrent(pin(nextPack));
  }, [nextPack]);

  return (
    <div className="tcg-root flex flex-col gap-3">
      <PageHeader title="Open a pack" back={{ to: href("/collection"), label: "Collection" }} />
      {me.isPending && <Skeleton className="h-[620px] rounded-xl bg-layer-1" aria-label="Loading" />}
      {me.isError && (
        <Card>
          <p className="text-13 text-danger-primary">Could not load your packs.</p>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => void me.refetch()}>
            Try again
          </Button>
        </Card>
      )}
      {me.data && current === null && (
        <Card className="flex flex-col items-start gap-3">
          <p className="text-14">No packs waiting. Every level-up brings one.</p>
          <Button asChild variant="outline">
            <Link to={href("/collection")}>Back to the collection</Link>
          </Button>
        </Card>
      )}
      {me.data && packs.length > 1 && !batch && (
        <div className="flex justify-end">
          <Button variant="outline" data-testid="pack-open-all" onClick={() => void openAll()}>
            Open all {packs.length} packs, no animation
          </Button>
        </div>
      )}
      {batch && (
        <div className="flex flex-col gap-3" data-testid="pack-batch">
          <p role="status" className="text-14">
            {batch.state === "running" && `Opening packs… ${batch.opened} of ${packs.length + batch.opened}`}
            {batch.state === "done" &&
              `Opened ${batch.opened} packs: ${batch.pulls.length} cards, ${batch.pulls.filter((p) => p.is_new).length} new.`}
            {batch.state === "error" &&
              `Stopped after ${batch.opened} packs. The rest are still waiting; the cards below are in your book.`}
            {batch.state !== "running" && hasBonus(batch.bonus) && (
              <b data-testid="pack-batch-bonus">
                {" "}
                Also in them:{" "}
                {bonusTokens(batch.bonus)
                  .map((token) => `+${token.amount} ${token.unit}`)
                  .join(" and ")}
                .
              </b>
            )}
          </p>
          <div className="tcg-summary" data-testid="pack-batch-summary">
            {dealtCards(batch.pulls).map((item, i) => (
              <div className="tcg-summary-item" key={`${item.pull.slot}-${i}`}>
                <TcgCard
                  card={item.card}
                  rarity={item.pull.rarity}
                  finish={item.pull.finish}
                  serial={item.pull.serial}
                  total={CARD_TOTAL}
                  tilt={0.7}
                  onClick={() =>
                    setInspected({
                      card: item.card,
                      rarity: item.pull.rarity,
                      finish: item.pull.finish,
                      serial: item.pull.serial,
                      total: CARD_TOTAL,
                    })
                  }
                />
                {item.pull.is_new && <span className="tcg-summary-new">NEW</span>}
              </div>
            ))}
          </div>
          {batch.state !== "running" && (
            <Button asChild variant="outline" className="self-center">
              <Link to={href("/collection")}>See the collection</Link>
            </Button>
          )}
          <CardInspector inspected={inspected} onClose={() => setInspected(null)} />
        </div>
      )}
      {current && !batch && (
        <PackStage
          packId={current.id}
          kind={current.kind}
          category={current.category}
          note={current.note}
          nextPack={nextPack ? { left, open: openNext } : null}
          collectionHref={href("/collection")}
        />
      )}
    </div>
  );
}
