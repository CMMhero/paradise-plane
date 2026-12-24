import type { PackBonus } from "@plaza/contracts";
import { useEffect, useRef, type CSSProperties } from "react";
import { CoinArt } from "../../components/coins/coin";
import { chime } from "../../components/cards/card-sounds";
import "./pack-bonus.css";

/** Whether a pack held anything besides its cards or items. */
export const hasBonus = (bonus: PackBonus | undefined): bonus is PackBonus =>
  bonus !== undefined && (bonus.xp > 0 || bonus.coins > 0);

type Token = { id: "xp" | "coins"; amount: number; unit: string; hint: string };

/** What to show, XP first. */
export const bonusTokens = ({ xp, coins }: PackBonus): Token[] => [
  ...(xp > 0 ? [{ id: "xp" as const, amount: xp, unit: "XP", hint: "for your level" }] : []),
  ...(coins > 0
    ? [{ id: "coins" as const, amount: coins, unit: coins === 1 ? "coin" : "coins", hint: "for the shop" }]
    : []),
];

/** When each medal lands, in ms: the CSS arc takes `LAND_MS`, the second one starts `STAGGER_MS` later. */
export const LAND_MS = 720;
export const STAGGER_MS = 320;

/**
 * The bonus has its own beat between the last card and the summary: medals jump out of where the pack was, spin and
 * land with their amount. Any tap or key goes on. Not shown under reduced motion: the summary strip says it all.
 */
export function PackBonusMoment({
  bonus,
  onLand,
  onDone,
}: {
  bonus: PackBonus;
  /** A medal landed: the stage bursts in its colours, out of it. */
  onLand: (colours: readonly string[], medal: Element | null) => void;
  onDone: () => void;
}) {
  const tokens = bonusTokens(bonus);
  const row = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const timers = bonusTokens(bonus).map((token, i) =>
      setTimeout(
        () => {
          chime(i + 1);
          onLand(
            token.id === "xp" ? ["#7c5cff", "#c9bcff", "#ffffff"] : ["#f5b92e", "#ffe08a", "#ffffff"],
            row.current?.children[i]?.querySelector(".pkb-jump") ?? null,
          );
        },
        LAND_MS * 0.8 + i * STAGGER_MS,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [bonus, onLand]);
  return (
    // oxlint-disable-next-line react/forbid-elements -- the whole stage is the button, drawn by the stage's own CSS
    <button
      type="button"
      className="pkb-moment"
      data-testid="pack-bonus-moment"
      ref={(element) => element?.focus({ preventScroll: true })}
      onClick={(event) => {
        event.stopPropagation();
        onDone();
      }}
    >
      <span className="pkb-title">There is more in this pack</span>
      <span ref={row} className="pkb-tokens">
        {tokens.map((token, i) => (
          <span key={token.id} className="pkb-token" data-token={token.id} style={{ "--i": i } as CSSProperties}>
            <span className="pkb-jump">
              <span className="pkb-spin">
                <CoinArt id={token.id} className="pkb-medal" />
              </span>
            </span>
            <span className="pkb-amount">
              +{token.amount} {token.unit}
            </span>
            <span className="pkb-hint">{token.hint}</span>
          </span>
        ))}
      </span>
      <span className="pkb-go">Tap to continue</span>
    </button>
  );
}

/** The same amounts on the summary, small. */
export function PackBonusStrip({ bonus }: { bonus: PackBonus }) {
  return (
    <p className="pkb-strip" data-testid="pack-bonus">
      <span className="pkb-strip-label">Also in this pack</span>
      {bonusTokens(bonus).map((token) => (
        <span key={token.id} className="pkb-chip" data-token={token.id}>
          <CoinArt id={token.id} className="pkb-medal" />+{token.amount} {token.unit}
        </span>
      ))}
    </p>
  );
}
