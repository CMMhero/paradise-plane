import {
  GAME_LOSS_XP,
  GAME_PAY_RULE,
  GAME_WIN_XP_MAX,
  GAME_WIN_XP_MIN,
  WORK_XP_PER_COIN,
  type CoinView,
  type GameCard,
  type GameId,
} from "@plaza/contracts";
import { Badge } from "../ui/badge";

/** What a game card says about XP: paid, worth and why. */
export type GameXpFacts = Pick<GameCard, "xp" | "pay">;

/** "Solved in 3: 5 XP". A play the old limits had cut says so. Null until the game is finished. */
export function gamePayText({ xp, pay }: GameXpFacts): string | null {
  if (xp === null || xp === undefined) return null;
  const why = pay?.why ?? "Finished";
  if (pay && xp < pay.worth) return `${why}: worth ${pay.worth} XP, paid ${xp} under the old limit`;
  return `${why}: ${xp} XP`;
}

/** The XP line of a finished game: the amount and why. Nothing before the end. */
export function GameXpNote(facts: GameXpFacts) {
  const text = gamePayText(facts);
  if (text === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="game-xp-note">
      {!!facts.xp && (
        <Badge className="tabular-nums" aria-label={`Plus ${facts.xp} level XP`}>
          +{facts.xp} level XP
        </Badge>
      )}
      <span className="text-13 font-medium">{text}</span>
    </div>
  );
}

/** How a game pays, for the result dialog's small print. */
export const GamePayRule = ({ game }: { game: GameId }) => (
  <p className="text-12 text-secondary">
    {GAME_PAY_RULE[game]}
    {/* A round of Spec Match cannot be lost. */}
    {game !== "spec-match" && ` ${GAME_LOSS_XP} XP for finishing without a win.`}
  </p>
);

/** How game XP counts toward the level and coins, by the rates the server uses. */
export const gameCountsText = (rates: CoinView["rates"]): string =>
  rates && rates.games !== rates.work
    ? `Half of your game XP counts toward your level, and ${rates.games} game XP make 1 coin.`
    : `Game XP counts toward your level, and ${rates?.games ?? WORK_XP_PER_COIN} game XP make 1 coin.`;

/** How the daily games pay, above the game list. */
export function GameXpIntro({ rates }: { rates?: CoinView["rates"] }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-layer-1 p-4 @xl/page:p-5" data-testid="game-xp-intro">
      <h2 className="text-14 font-semibold">Daily game XP</h2>
      <p className="text-13 text-secondary">
        The better you play, the more it pays: {GAME_WIN_XP_MIN} to {GAME_WIN_XP_MAX} XP for a win, {GAME_LOSS_XP} for
        finishing without one. There is no daily limit, and any finished game keeps your work-day streak going.
      </p>
      <p className="text-13 text-secondary" data-testid="game-xp-counts">
        {gameCountsText(rates)}
      </p>
    </div>
  );
}
