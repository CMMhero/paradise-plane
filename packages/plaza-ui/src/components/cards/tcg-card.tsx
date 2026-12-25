import { cardNo, editionOf } from "@plaza/contracts";
import { forwardRef, useRef, type CSSProperties, type KeyboardEventHandler, type MouseEventHandler } from "react";
import { cn } from "../../lib/utils";
import { cardArtSources } from "./card-art";
import { CardBack } from "./card-back";
import {
  cardNumber,
  COLLECTION_ICON,
  finishLabel,
  RARITY_INFO,
  type CardDef,
  type Finish,
  type Rarity,
} from "./card-model";
import { fitCard, fitStyle, layoutOf } from "./card-fit";
import { useTilt } from "./use-tilt";
import "./tcg-card.css";

export { nameSize } from "./card-fit";

export type TcgCardProps = {
  card: CardDef;
  /** The rarity as pulled. Defaults to the card's own. */
  rarity?: Rarity;
  finish?: Finish;
  /** Number in a numbered run: `SE 07/50`. */
  serial?: number | null;
  /** Edition ids of this print, best first: the first one is stamped on the art. */
  editions?: readonly string[];
  /** Shows the back (the Paradise Perkasa mark). */
  down?: boolean;
  /** Card count of the whole set, printed as `014/722`. */
  total?: number;
  /** Tilt strength: 1 on a page, lower in a crowded binder page. */
  tilt?: number;
  /** Pointer tilt and glare. Off for cards that are only decoration. */
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
  onClick?: MouseEventHandler<HTMLDivElement>;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  /** Make the card a tab stop. Default: when it has a click handler. */
  focusable?: boolean;
  /** About how wide the picture shows, in CSS pixels, for browsers without `sizes="auto"`. */
  artWidth?: number;
};

/**
 * One Paradise TCG card, ported from the approved preview: rarity border, finish (foil, holo,
 * full-art special edition, rainbow), pointer tilt with glare, and a back face. The art is a
 * pre-rendered image; nothing here runs three.js.
 */
export const TcgCard = forwardRef<HTMLDivElement, TcgCardProps>(function TcgCard(
  {
    card,
    rarity = card.rarity,
    finish = "standard",
    serial = null,
    editions,
    down = false,
    total,
    tilt = 1,
    interactive = true,
    className,
    style,
    onClick,
    onKeyDown,
    focusable,
    artWidth = 280,
  },
  forwardedRef,
) {
  const inner = useRef<HTMLDivElement | null>(null);
  useTilt(inner, tilt, interactive);
  const info = RARITY_INFO[rarity];
  const fit = fitCard(card, layoutOf(finish));
  const label = finishLabel(finish, serial);
  const edition = editions?.[0] ? editionOf(editions[0]) : undefined;
  const tabbable = focusable ?? Boolean(onClick);
  const setRef = (node: HTMLDivElement | null) => {
    inner.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };
  return (
    <div
      ref={setRef}
      className={cn(
        "tcg-card tcg-nosel",
        `tcg-r-${rarity}`,
        `tcg-ed-${finish}`,
        `tcg-col-${card.collection}`,
        onClick && "cursor-pointer",
        className,
      )}
      data-card-id={card.id}
      data-rarity={rarity}
      data-finish={finish}
      role={onClick ? "button" : "img"}
      tabIndex={tabbable ? 0 : undefined}
      // Face down it does not say what it is: a pack reads its cards out only as they turn over.
      aria-label={
        down
          ? "Card, face down"
          : `${card.name}, ${info.label}${label ? `, ${label}` : ""}${edition ? `, ${edition.name}` : ""}`
      }
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <div className="tcg-tilt">
        <div className={cn("tcg-flip", down && "tcg-down")}>
          <div className="tcg-face tcg-front">
            <div
              className="tcg-frame"
              style={fitStyle(fit)}
              data-fit-tier={fit.tier}
              data-clamped={fit.clamped ? "" : undefined}
            >
              <div className="tcg-shine" />
              <header className="tcg-c-head">
                <span
                  className="tcg-c-name"
                  // oxlint-disable-next-line react/forbid-dom-props -- last-resort full text of a cut name; a Hint would need a portal per card
                  title={fit.name.clamped ? card.name : undefined}
                >
                  {card.name}
                </span>
                <span className="tcg-c-stat">
                  <small>{card.stat.label}</small>
                  {card.stat.value}
                </span>
              </header>
              <div className="tcg-art">
                {/* `auto`: the browser reads the laid out size, so a pocket or a thumbnail loads the small picture. */}
                <img
                  {...cardArtSources(card.art)}
                  sizes={`auto, ${artWidth}px`}
                  alt=""
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
                <div className="tcg-art-holo" />
                {edition && (
                  <span className="tcg-c-first" data-edition={edition.kind}>
                    {edition.short}
                  </span>
                )}
                <span className="tcg-c-mat">{card.material}</span>
              </div>
              <div className="tcg-c-body">
                <div
                  className="tcg-c-type"
                  // oxlint-disable-next-line react/forbid-dom-props -- last-resort full text of a cut line
                  title={fit.type.clamped ? card.typeLine : undefined}
                >
                  {card.typeLine}
                </div>
                <div className="tcg-c-moves">
                  {card.moves.map((move, i) => (
                    <div className="tcg-mv" key={move.name}>
                      <span className="tcg-mv-ico">{move.icon}</span>
                      <span className="tcg-mv-t">
                        <b>{move.name}</b>
                        <i
                          // oxlint-disable-next-line react/forbid-dom-props -- last-resort full text of a cut line
                          title={fit.moves[i]?.clamped ? move.text : undefined}
                        >
                          {move.text}
                        </i>
                      </span>
                      <span className="tcg-mv-v">{move.value}</span>
                    </div>
                  ))}
                </div>
                <p
                  className="tcg-c-flavor"
                  // oxlint-disable-next-line react/forbid-dom-props -- last-resort full text of a cut line
                  title={fit.flavor.clamped ? card.flavor : undefined}
                >
                  {card.flavor}
                </p>
                <footer className="tcg-c-foot">
                  <span className="tcg-c-set">
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden
                      dangerouslySetInnerHTML={{ __html: COLLECTION_ICON[card.collection] }}
                    />
                    {cardNumber(cardNo(card.id))}
                    {total ? `/${total}` : ""}
                  </span>
                  <span className="tcg-c-ed">{label}</span>
                  <span className="tcg-c-rar">{info.glyph}</span>
                </footer>
              </div>
            </div>
            <div className="tcg-holo-all" />
            <div className="tcg-glare" />
          </div>
          <div className="tcg-face tcg-back">
            <CardBack />
          </div>
        </div>
      </div>
    </div>
  );
});
