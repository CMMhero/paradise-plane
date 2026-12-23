import { STREAK_COIN_EVERY, STREAK_COINS, type StreakDay, type StreakMe } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { Check, Flame, Snowflake, X } from "lucide-react";
import { Link } from "react-router";
import { cn } from "../../lib/utils";
import { fetchStreak, STREAK_KEY } from "../../lib/streaks-api";
import { usePlazaLocation } from "../../plaza-context";
import { Skeleton } from "../ui/skeleton";
import { Hint } from "../ui/tooltip";

const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

function describeDay(day: StreakDay): string {
  const date = DATE_FORMAT.format(new Date(`${day.date}T00:00:00Z`));
  const what = {
    counted: "counted",
    frozen: "missed, covered by a freeze",
    missed: "missed",
    pending: "today, nothing counted yet",
    future: "still to come",
    rest: day.label ?? (day.kind === "leave" ? "on leave" : day.kind === "holiday" ? "holiday" : "weekend"),
  }[day.status];
  return `${date}: ${what}${day.status === "rest" && day.active ? ", bonus work" : ""}`;
}

function DayDot({ day, weekday }: { day: StreakDay; weekday: string }) {
  return (
    <Hint label={describeDay(day)}>
      <li className="flex flex-col items-center gap-1.5">
        <span className="text-12 text-secondary">{weekday}</span>
        <span
          aria-label={describeDay(day)}
          className={cn(
            "grid size-8 place-items-center rounded-full text-12",
            day.status === "counted" && "bg-accent-primary text-on-color",
            day.status === "frozen" && "bg-accent-subtle text-accent-primary",
            day.status === "missed" && "bg-danger-subtle text-danger-primary",
            day.status === "pending" && "border border-dashed border-accent-strong text-accent-primary",
            day.status === "future" && "border border-dashed",
            day.status === "rest" && "bg-layer-transparent-active text-secondary",
          )}
        >
          {day.status === "counted" && <Check className="size-4" aria-hidden />}
          {day.status === "frozen" && <Snowflake className="size-4" aria-hidden />}
          {day.status === "missed" && <X className="size-4" aria-hidden />}
          {day.status === "rest" && day.active && (
            <span className="size-2 rounded-full bg-accent-primary/60" aria-hidden />
          )}
        </span>
      </li>
    </Hint>
  );
}

export function StreakSummary({ streak }: { streak: StreakMe }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "grid size-12 place-items-center rounded-xl",
              streak.current > 0 ? "bg-accent-primary/10 text-accent-primary" : "bg-layer-2 text-secondary",
            )}
          >
            <Flame className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-[1.875rem] font-semibold tracking-tight tabular-nums">
              {streak.current} <span className="text-16 font-medium text-secondary">work-day streak</span>
            </p>
            <p className="text-14 text-secondary">
              Best {streak.best} {streak.best === 1 ? "day" : "days"}
            </p>
          </div>
        </div>
        <p
          className="flex items-center gap-1.5 text-14 text-secondary"
          aria-label={`${streak.freezes} of 2 freezes held`}
        >
          {[0, 1].map((slot) => (
            <Snowflake
              key={slot}
              className={cn("size-4", slot < streak.freezes ? "text-accent-primary" : "text-secondary/40")}
              aria-hidden
            />
          ))}
          {streak.freezes} {streak.freezes === 1 ? "freeze" : "freezes"}
        </p>
      </div>
      <ol className="grid grid-cols-7 gap-1" aria-label="This week">
        {streak.week.map((day, index) => (
          <DayDot key={day.date} day={day} weekday={WEEKDAY[index]!} />
        ))}
      </ol>
      <p className="text-12 text-secondary">
        A work day counts when you create, edit, move, finish or comment on a work item, approve one, have yours
        approved, or finish a daily game. Weekends, holidays and approved leave never break it. A full week earns a
        freeze (hold two) that covers a missed day, and every {STREAK_COIN_EVERY} days in a row pay {STREAK_COINS}{" "}
        coins.
      </p>
    </div>
  );
}

/** Home widget: today's streak and this week, linking to the profile page. */
export function StreakWidget() {
  const { href } = usePlazaLocation();
  const streak = useQuery({ queryKey: STREAK_KEY, queryFn: fetchStreak, refetchInterval: 5 * 60_000 });
  return (
    <section className="rounded-xl bg-layer-1 p-5" aria-labelledby="streak-heading">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="streak-heading" className="text-14 font-semibold">
          Streak
        </h2>
        <Link to={href("/profile")} className="text-14 font-medium text-accent-primary hover:underline">
          Achievements and heatmap
        </Link>
      </div>
      {streak.isPending && <Skeleton className="h-32 rounded-lg" aria-label="Loading" />}
      {streak.isError && <p className="text-14 text-danger-primary">Could not load your streak.</p>}
      {streak.data && <StreakSummary streak={streak.data} />}
    </section>
  );
}
