import { useQuery } from "@tanstack/react-query";
import { CalendarDays, UserRound } from "lucide-react";
import { Link } from "react-router";
import { AchievementList } from "../../components/achievements/achievement-list";
import { Heatmap } from "../../components/streak/heatmap";
import { StreakSummary } from "../../components/streak/streak-widget";
import { useMe } from "../../hooks/use-me";
import { fetchStreak, STREAK_KEY } from "../../lib/streaks-api";
import { usePlazaLocation } from "../../plaza-context";

export function ProfilePage() {
  const { href } = usePlazaLocation();
  const me = useMe();
  const streak = useQuery({ queryKey: STREAK_KEY, queryFn: fetchStreak });
  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
            <UserRound className="size-5" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="text-24 font-semibold tracking-tight">Profile</h1>
            <p className="text-secondary">Your streak, finished work and badges.</p>
          </div>
        </div>
        {me.data?.role === "admin" && (
          <Link
            to={href("/office-calendar")}
            className="inline-flex items-center gap-1.5 text-14 font-medium text-accent-primary hover:underline"
          >
            <CalendarDays className="size-4" aria-hidden /> Holidays and leave
          </Link>
        )}
      </header>
      <section className="rounded-xl border bg-layer-1 p-5" aria-label="Streak">
        {streak.isPending && <div className="h-32 animate-pulse rounded-lg bg-layer-2" aria-label="Loading" />}
        {streak.isError && <p className="text-14 text-danger-primary">Could not load your streak.</p>}
        {streak.data && <StreakSummary streak={streak.data} />}
      </section>
      <Heatmap />
      <AchievementList />
    </section>
  );
}
