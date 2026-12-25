import { ACTIVE_CARDS, ITEM_PACK_KINDS, ITEM_PACK_SPECS, type CollectionMe } from "@plaza/contracts";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { useCardsMe } from "../../lib/cards-api";
import { useItemPacks } from "../../lib/packs-api";
import { usePlazaLocation } from "../../plaza-context";
import { packCounts, packGroups } from "./collection-model";
import { DailyPackCard } from "./daily-pack";
import { ItemPackMini, packTitle, PackMini } from "./pack-face";
import "./daily-pack.css";

/**
 * The packs waiting to be opened, the other half of the packs row. Always drawn (with "No packs waiting" when there
 * are none), so the row keeps its shape whatever the count.
 */
export function PacksWaitingCard({ packsByKind }: { packsByKind?: CollectionMe["cards"]["packs_by_kind"] }) {
  const { href } = usePlazaLocation();
  const me = useCardsMe();
  // The person's own list knows each pack's category; the hub counts are the fallback while it loads.
  const groups = me.data ? packGroups(me.data.packs) : packCounts(packsByKind ?? {});
  const waiting = groups.reduce((sum, group) => sum + group.count, 0);
  const first = groups[0];
  return (
    <Card
      className="packs-waiting flex h-full min-h-28 flex-wrap items-center gap-x-4 gap-y-3"
      data-testid="packs-waiting"
      data-empty={waiting === 0 || undefined}
    >
      <PackMini kind={first?.kind ?? "standard"} category={first?.category ?? null} className="shrink-0" />
      <div className="flex min-w-40 flex-1 flex-col gap-0.5">
        <h2 className="truncate text-14 font-semibold">
          {waiting === 0 ? "No packs waiting" : `${waiting} ${waiting === 1 ? "pack" : "packs"} waiting`}
        </h2>
        {waiting > 0 ? (
          <p className="truncate text-13" data-testid="pack-kinds">
            {groups.map(({ kind, count, category = null }, index) => (
              <span
                key={`${category ?? "mixed"}:${kind}`}
                data-testid="pack-kind"
                data-kind={kind}
                data-category={category ?? "mixed"}
              >
                {index > 0 && " · "}
                {packTitle(kind, category)} x{count}
              </span>
            ))}
          </p>
        ) : (
          <p className="truncate text-13">Claim the daily pack or level up to get more.</p>
        )}
        <p className="truncate text-12 text-secondary">
          Paradise TCG, {ACTIVE_CARDS.length} cards. Every level-up brings packs, better ones at each 5th and 10th
          level.
        </p>
      </div>
      {waiting > 0 && (
        <Button asChild className="shrink-0 max-sm:h-11 @max-xl/page:w-full">
          <Link to={href("/collection/open")}>Open packs</Link>
        </Button>
      )}
    </Card>
  );
}

/** Item packs and the shop: coins, packs waiting, and the way in. Spans the row. */
export function ItemPacksCard() {
  const { href } = usePlazaLocation();
  const packs = useItemPacks();
  const waiting = packs.data?.packs.length ?? 0;
  const kinds = ITEM_PACK_KINDS.flatMap((kind) => {
    const count = packs.data?.packs.filter((pack) => pack.kind === kind).length ?? 0;
    return count > 0 ? [`${ITEM_PACK_SPECS[kind].name} x${count}`] : [];
  });
  return (
    <Card className="cb-item-packs flex flex-wrap items-center gap-x-4 gap-y-3" data-testid="item-packs-card">
      <div className="flex shrink-0 gap-1">
        <ItemPackMini kind="wardrobe" />
        <ItemPackMini kind="gadget" className="@max-xl/page:hidden" />
        <ItemPackMini kind="style" className="@max-xl/page:hidden" />
      </div>
      <div className="flex min-w-40 flex-1 flex-col gap-0.5">
        <h2 className="truncate text-14 font-semibold">Item packs{waiting > 0 ? `: ${waiting} waiting` : ""}</h2>
        <p className="truncate text-13" data-testid="item-pack-kinds">
          {kinds.length > 0
            ? kinds.join(" · ")
            : `${packs.data ? `${packs.data.coins.balance} coins` : "Coins from work and games"} · Wardrobe, Gadget and Style`}
        </p>
        <p className="truncate text-12 text-secondary">Open packs, or buy the look, gadget or style you want.</p>
      </div>
      <Button asChild className="shrink-0 max-sm:h-11 @max-xl/page:w-full">
        <Link to={href(waiting > 0 ? "/collection/shop?tab=packs" : "/collection/shop")}>
          {waiting > 0 ? "Open item packs" : "Item shop"}
        </Link>
      </Button>
    </Card>
  );
}

/** The hub's packs row, over every bookmark: the daily pack and the packs waiting, side by side (stacked on a phone). */
export function PacksRow({ packsByKind }: { packsByKind?: CollectionMe["cards"]["packs_by_kind"] }) {
  return (
    <section className="cb-packs tcg-nosel" aria-label="Packs" data-testid="packs-row">
      <DailyPackCard />
      <PacksWaitingCard packsByKind={packsByKind} />
      <ItemPacksCard />
    </section>
  );
}
