import {
  LEVEL_COINS,
  MONTH_GOALS,
  monthSteps,
  nextWorkWeek,
  WEEK_FIRST_COINS,
  WEEK_ITEM_MIN_XP,
  WEEK_ITEM_XP,
  WORK_WEEK_MIN_XP,
  type EffortState,
} from "@plaza/contracts";
import { CoinArt } from "../components/coins/coin";
import { Card } from "../components/ui/card";
import { Progress } from "../components/ui/progress";
import { cn } from "../lib/utils";

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const levels = Object.entries(LEVEL_COINS);

function Coins({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <CoinArt />
      {n}
      <span className="sr-only"> coins</span>
    </span>
  );
}

const tile = "flex flex-col gap-2 rounded-lg bg-layer-2/50 px-3 py-2.5";

/** What finishing work week after week pays on top of the items: this week, the weeks in a row and the month's goal. */
export function EffortCard({ effort }: { effort: EffortState }) {
  const next = nextWorkWeek(effort.weeks);
  const done = monthSteps(effort.month_xp);
  const goal = MONTH_GOALS[done];
  return (
    <Card className="flex flex-col gap-3" aria-labelledby="effort-heading" data-testid="effort-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="effort-heading" className="text-14 font-semibold">
          Work rewards
        </h2>
        <p className="text-12 text-secondary">
          <Coins n={effort.coins} /> so far
        </p>
      </div>
      <div className="grid gap-2 @xl/page:grid-cols-3">
        <section className={tile} aria-label="First items of the week">
          <h3 className="text-13 font-medium">First items of the week</h3>
          <ol className="grid grid-cols-3 gap-1.5">
            {WEEK_ITEM_XP.map((xp, i) => {
              const reached = effort.week_items > i;
              return (
                <li
                  key={i}
                  data-reached={reached}
                  className={cn(
                    "rounded-md px-1 py-1 text-center text-12 font-semibold tabular-nums",
                    reached ? "bg-accent-primary/10 text-accent-primary" : "bg-layer-3 text-secondary",
                  )}
                >
                  +{xp} XP
                  <span className="sr-only">{reached ? ", done" : ", not yet"}</span>
                </li>
              );
            })}
          </ol>
          <p className="text-12 text-secondary">
            Level XP, and {WEEK_FIRST_COINS} coins for the first. An item counts from {WEEK_ITEM_MIN_XP} XP.
          </p>
        </section>
        <section className={tile} aria-label="Weeks in a row">
          <h3 className="flex flex-wrap items-baseline justify-between gap-x-2 text-13 font-medium">
            Weeks in a row <span className="text-14 font-semibold tabular-nums">{effort.weeks}</span>
          </h3>
          <p className="text-13">
            <Coins n={next.coins} /> in {next.weeks} more {next.weeks === 1 ? "week" : "weeks"}
          </p>
          <p className="text-12 text-secondary">
            {effort.week_counts ? "This week counts. " : ""}A week counts from {WORK_WEEK_MIN_XP} XP of your own items.
            Holidays and leave do not break it.
          </p>
        </section>
        <section className={tile} aria-label="Monthly goal">
          <h3 className="flex flex-wrap items-baseline justify-between gap-x-2 text-13 font-medium">
            {MONTH.format(new Date(`${effort.month}-01T00:00:00Z`))} goal
            <span className="text-12 text-secondary tabular-nums">
              {done} of {MONTH_GOALS.length}
            </span>
          </h3>
          {goal ? (
            <>
              <Progress
                className="h-2"
                aria-label="Progress to the next step of the month"
                value={effort.month_xp}
                max={goal.xp}
              />
              <p className="text-13 tabular-nums">
                {effort.month_xp} of {goal.xp} XP for <Coins n={goal.coins} />
              </p>
            </>
          ) : (
            <p className="text-13">All steps reached with {effort.month_xp.toLocaleString("en-US")} XP.</p>
          )}
          <p className="text-12 text-secondary">
            {MONTH_GOALS.map((step) => step.xp).join(", ")} XP from your own items pay{" "}
            {MONTH_GOALS.map((step) => step.coins).join(", ")} coins.
          </p>
        </section>
      </div>
      <p className="text-12 text-secondary">
        Levels {levels.map(([level]) => level).join(", ")} pay {levels.map(([, coins]) => coins).join(", ")} coins, once
        a year. Approvals, comments and games do not count for these.
      </p>
    </Card>
  );
}
