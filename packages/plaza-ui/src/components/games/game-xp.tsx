import {
  GAME_LOSS_XP,
  GAME_PAY_RULE,
  GAME_WIN_XP_MAX,
  GAME_WIN_XP_MIN,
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
    {GAME_PAY_RULE[game]} {GAME_LOSS_XP} XP for finishing without a win.
  </p>
);

/** How the daily games pay, above the game list. */
export function GameXpIntro() {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-layer-1 p-4 @xl/page:p-5" data-testid="game-xp-intro">
      <h2 className="text-14 font-semibold">Daily game XP</h2>
      <p className="text-13 text-secondary">
        The better you play, the more it pays: {GAME_WIN_XP_MIN} to {GAME_WIN_XP_MAX} XP for a win, {GAME_LOSS_XP} for
        finishing without one. Every daily game counts, every day. It adds to your level and your coins, and any
        finished game keeps your work-day streak going.
      </p>
    </div>
  );
}
