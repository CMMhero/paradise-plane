import { forwardRef, useRef, type CSSProperties, type KeyboardEventHandler, type MouseEventHandler } from "react";
import { cn } from "../../lib/utils";
import { cardArtUrl } from "./card-art";
import {
  cardNumber,
  COLLECTION_ICON,
  finishLabel,
  RARITY_INFO,
  type CardDef,
  type Finish,
  type Rarity,
} from "./card-model";
import { ParadiseMark } from "./paradise-mark";
import { useTilt } from "./use-tilt";
import "./tcg-card.css";

/**
 * Name size in `cqw`: the design's 7.6 for short names, smaller when the name and the stat badge
 * would not share one header line (a 28-letter name still fits instead of ending in an ellipsis).
 */
export function nameSize(name: string, statLabel: string, statValue: string | number): number {
  const statWidth = 5.1 * String(statValue).length + 4 * statLabel.length + 10;
  return Math.max(2.8, Math.min(7.6, ((100 - statWidth) / (0.46 * name.length)) * 0.96));
}

export type TcgCardProps = {
  card: CardDef;
  /** The rarity as pulled. Defaults to the card's own. */
  rarity?: Rarity;
  finish?: Finish;
  /** Serial of a Special Edition: `SE 07/50`. */
  serial?: number | null;
  /** Shows the back (the Paradise Perkasa mark). */
  down?: boolean;
  /** Card count of the series, printed as `014/412`. */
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
    down = false,
    total,
    tilt = 1,
    interactive = true,
    className,
    style,
    onClick,
    onKeyDown,
    focusable,
  },
  forwardedRef,
) {
  const inner = useRef<HTMLDivElement | null>(null);
  useTilt(inner, tilt, interactive);
  const info = RARITY_INFO[rarity];
  const label = finishLabel(finish, serial);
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
      aria-label={`${card.name}, ${info.label}${label ? `, ${label}` : ""}${down ? ", face down" : ""}`}
      style={style}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <div className="tcg-tilt">
        <div className={cn("tcg-flip", down && "tcg-down")}>
          <div className="tcg-face tcg-front">
            <div className="tcg-frame">
              <div className="tcg-shine" />
              <header className="tcg-c-head">
                <span
                  className="tcg-c-name"
                  style={{ fontSize: `${nameSize(card.name, card.stat.label, card.stat.value).toFixed(2)}cqw` }}
                >
                  {card.name}
                </span>
                <span className="tcg-c-stat">
                  <small>{card.stat.label}</small>
                  {card.stat.value}
                </span>
              </header>
              <div className="tcg-art">
                <img src={cardArtUrl(card.art)} alt="" draggable={false} loading="lazy" decoding="async" />
                <div className="tcg-art-holo" />
                {card.firstEdition && <span className="tcg-c-first">1st</span>}
                <span className="tcg-c-mat">{card.material}</span>
              </div>
              <div className="tcg-c-type">{card.typeLine}</div>
              <div className="tcg-c-moves">
                {card.moves.map((move) => (
                  <div className="tcg-mv" key={move.name}>
                    <span className="tcg-mv-ico">{move.icon}</span>
                    <span className="tcg-mv-t">
                      <b>{move.name}</b>
                      <i>{move.text}</i>
                    </span>
                    <span className="tcg-mv-v">{move.value}</span>
                  </div>
                ))}
              </div>
              <p className="tcg-c-flavor">{card.flavor}</p>
              <footer className="tcg-c-foot">
                <span className="tcg-c-set">
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden
                    dangerouslySetInnerHTML={{ __html: COLLECTION_ICON[card.collection] }}
                  />
                  {cardNumber(card.no)}
                  {total ? `/${total}` : ""}
                </span>
                <span className="tcg-c-ed">{label}</span>
                <span className="tcg-c-rar">{info.glyph}</span>
              </footer>
            </div>
            <div className="tcg-holo-all" />
            <div className="tcg-glare" />
          </div>
          <div className="tcg-face tcg-back">
            <div className="tcg-back-emb">
              <ParadiseMark />
            </div>
            <div className="tcg-back-word">
              PARADISE PERKASA<small>STOCKYARD · SERIES 1</small>
            </div>
            <div className="tcg-glare" />
          </div>
        </div>
      </div>
    </div>
  );
});
