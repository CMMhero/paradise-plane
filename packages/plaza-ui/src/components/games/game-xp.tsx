import {
  GAME_LOSS_XP,
  GAME_PAY_RULE,
  GAME_WIN_XP_MAX,
  GAME_WIN_XP_MIN,
  GAME_XP_DAILY_CAP,
  GAME_XP_WEEKLY_CAP,
  type GameCard,
  type GameId,
} from "@plaza/contracts";
import { Badge } from "../ui/badge";

/** What a game card says about XP: paid, worth and why, and what is left to earn. */
export type GameXpFacts = Pick<GameCard, "xp" | "pay" | "xp_left">;

/** "Solved in 3: 5 XP", or what it was worth when a limit cut it. Null until the game is finished. */
export function gamePayText({ xp, pay, xp_left }: GameXpFacts): string | null {
  if (xp === null || xp === undefined) return null;
  const why = pay?.why ?? "Finished";
  if (pay && xp < pay.worth && xp_left?.today === 0) {
    const limit = xp_left.week === 0 ? "this week's" : "today's";
    return `${why}: worth ${pay.worth} XP, paid ${xp}, ${limit} limit is reached`;
  }
  return `${why}: ${xp} XP`;
}

/** "4 XP left today, 20 this week." */
export const xpLeftText = (left: NonNullable<GameCard["xp_left"]>): string =>
  left.week === 0
    ? "No game XP left this week. It starts again on Monday."
    : left.today === 0
      ? `No game XP left today, ${left.week} this week.`
      : `${left.today} XP left today, ${left.week} this week.`;

/** The XP line of a finished game: the amount, why, and what is left. Nothing before the end. */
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
      {facts.xp_left && <span className="w-full text-12 text-secondary">{xpLeftText(facts.xp_left)}</span>}
    </div>
  );
}

/** How a game pays, for the result dialog's small print. */
export const GamePayRule = ({ game }: { game: GameId }) => (
  <p className="text-12 text-secondary">
    {GAME_PAY_RULE[game]} {GAME_LOSS_XP} XP for finishing without a win.
  </p>
);

/** Today's and this week's game XP over all games, above the game list. */
export function GameXpBudget({ left }: { left: NonNullable<GameCard["xp_left"]> }) {
  const used = GAME_XP_DAILY_CAP - Math.min(left.today, GAME_XP_DAILY_CAP);
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-layer-1 p-4 @xl/page:p-5" data-testid="game-xp-budget">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-14 font-semibold">Daily game XP</h2>
        <p className="text-13 tabular-nums">{xpLeftText(left)}</p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-layer-3"
        role="img"
        aria-label={`${left.today} of ${GAME_XP_DAILY_CAP} XP left today`}
      >
        <div
          className="h-full rounded-full bg-accent-primary motion-safe:transition-[width]"
          style={{ width: `${(used / GAME_XP_DAILY_CAP) * 100}%` }}
        />
      </div>
      <p className="text-12 text-secondary">
        The better you play, the more it pays: {GAME_WIN_XP_MIN} to {GAME_WIN_XP_MAX} XP for a win, {GAME_LOSS_XP} for
        finishing without one. Up to {GAME_XP_DAILY_CAP} a day and {GAME_XP_WEEKLY_CAP} a week, Monday to Sunday; XP
        found in packs comes off the same week. It counts toward your level and your coins, and any finished game keeps
        your work-day streak going.
      </p>
    </div>
  );
}
