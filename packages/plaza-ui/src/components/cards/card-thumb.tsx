import { useState, type CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { CardInspector } from "./card-inspector";
import { RARITY_INFO, type CardDef, type Finish } from "./card-model";
import { TcgCard } from "./tcg-card";

/**
 * The real card face at thumbnail size: rarity border and finish as printed, a soft glow in the
 * rarity's colour. Static: no tilt, no pointer handlers, nothing animates, so a row of them costs
 * a few DOM nodes each. Width comes from `className` (`w-12`); the height follows the card's ratio.
 */
export function CardThumb({
  card,
  finish = "standard",
  className,
}: {
  card: CardDef;
  finish?: Finish;
  className?: string;
}) {
  return (
    <span
      className={cn("tcg-root tcg-nosel tcg-thumb", className)}
      data-card-thumb={card.id}
      data-rarity={card.rarity}
      data-finish={finish}
      style={{ "--tcg-rc": RARITY_INFO[card.rarity].color } as CSSProperties}
    >
      <TcgCard card={card} finish={finish} interactive={false} tilt={0} artWidth={120} />
    </span>
  );
}

/** A card thumbnail you can tap to see the card up close in the inspector. */
export function InspectableCardThumb({
  card,
  finish = "standard",
  className,
}: {
  card: CardDef;
  finish?: Finish;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* oxlint-disable-next-line react/forbid-elements -- the card face is the tap target; Button's chrome does not fit */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Inspect ${card.name}, ${RARITY_INFO[card.rarity].label}${finish === "standard" ? "" : `, ${finish}`}`}
        className="tcg-thumb-button block w-full cursor-zoom-in rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
        data-inspect-card={card.id}
      >
        <CardThumb card={card} finish={finish} className={cn("w-full", className)} />
      </button>
      <CardInspector inspected={open ? { card, finish } : null} onClose={() => setOpen(false)} />
    </>
  );
}
