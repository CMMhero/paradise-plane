import { cardNo } from "@plaza/contracts";
import { cardThumbUrl } from "../../components/cards/card-art";
import { cardNumber, FINISH_NAME } from "../../components/cards/card-model";
import type { Inspected } from "../../components/cards/card-inspector";
import { TcgCard } from "../../components/cards/tcg-card";
import type { BookSlot } from "./book-slots";
import { cardTip } from "./item-how";
import { TileHint } from "./tile-hint";

/** One pocket: the card as owned (any finish), or its silhouette and number while it is missing. */
export function Pocket({
  slot,
  total,
  onInspect,
}: {
  slot: BookSlot;
  total: number;
  onInspect: (inspected: Inspected) => void;
}) {
  const { card, finish, owned } = slot;
  const tip = cardTip(card, owned);
  if (!owned) {
    return (
      <TileHint tip={tip}>
        <div className="tcg-pocket tcg-miss" data-slot-state="missing" data-finish={finish}>
          <b>{finish === "standard" ? "" : FINISH_NAME[finish].split(" ")[0]!.toUpperCase()}</b>
          <img src={cardThumbUrl(card.art)} alt="" draggable={false} loading="lazy" decoding="async" />
          <span>
            {cardNumber(cardNo(card.id))}/{total}
          </span>
        </div>
      </TileHint>
    );
  }
  // A person holding two numbered copies of one card sees the lower serial.
  const serial = owned.serials.length ? Math.min(...owned.serials) : null;
  return (
    <TileHint tip={tip}>
      <div className="tcg-pocket" data-slot-state="owned" data-finish={finish}>
        <TcgCard
          card={card}
          finish={finish}
          serial={serial}
          editions={owned.editions}
          total={total}
          tilt={0.6}
          artWidth={140}
          onClick={() => onInspect({ card, finish, serial, total, editions: owned.editions, serials: owned.serials })}
        />
        {owned.count > 1 && <span className="tcg-count">×{owned.count}</span>}
      </div>
    </TileHint>
  );
}
