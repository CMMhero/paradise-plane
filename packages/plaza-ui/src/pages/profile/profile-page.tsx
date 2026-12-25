import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ScrollText } from "lucide-react";
import { Link } from "react-router";
import { Heatmap } from "../../components/streak/heatmap";
import { StreakSummary } from "../../components/streak/streak-widget";
import { Button } from "../../components/ui/button";
import { CustomisableProfile } from "../../features/profiles/customise/customise-page";
import { PublicBadge } from "../../features/profiles/profile-card";
import { fetchOwnProfile, fetchProfile, OWN_PROFILE_KEY, profileKey } from "../../features/profiles/profiles-api";
import { useMe } from "../../hooks/use-me";
import { fetchStreak, STREAK_KEY } from "../../lib/streaks-api";
import { usePlazaLocation } from "../../plaza-context";
import { ProfileShowcase } from "../collection/showcase-strip";
import { WrappedEntryCard } from "../wrapped/wrapped-entry-card";
import { Skeleton } from "../../components/ui/skeleton";

/** The page before it is here: header, four figures and two blocks at their usual height, and room below for the rest. */
function ProfileShape() {
  return (
    <div role="status" className="flex min-h-dvh flex-col gap-3">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-64 rounded-xl bg-layer-1 @max-xl/page:h-80" />
      <div className="grid grid-cols-4 gap-3 @max-xl/page:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl bg-layer-1" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 @max-xl/page:grid-cols-1">
        <Skeleton className="h-40 rounded-xl bg-layer-1" />
        <Skeleton className="h-40 rounded-xl bg-layer-1" />
      </div>
    </div>
  );
}

/** Your own profile: your page as colleagues see it (header and every block), your showcase, and your streak in full. */
export function ProfilePage() {
  const { href } = usePlazaLocation();
  const me = useMe();
  const own = useQuery({ queryKey: OWN_PROFILE_KEY, queryFn: fetchOwnProfile });
  const sub = own.data?.sub;
  const view = useQuery({
    queryKey: profileKey(sub ?? ""),
    queryFn: () => fetchProfile(sub!),
    enabled: sub !== undefined,
  });
  const streak = useQuery({ queryKey: STREAK_KEY, queryFn: fetchStreak });
  const isAdmin = me.data?.role === "admin";
  // What stands below waits for what stands above, or it would be pushed down in front of the reader.
  if (own.isPending || (sub !== undefined && view.isPending)) return <ProfileShape />;
  return (
    <section className="flex flex-col gap-6">
      {own.isError && <p className="text-14 text-danger-primary">Could not load your profile.</p>}
      {own.data && view.data && (
        <CustomisableProfile
          sub={own.data.sub}
          view={view.data}
          status={<PublicBadge isPublic={own.data.is_public} />}
          actions={
            <>
              <Button asChild variant="outline">
                <Link to={href("/profile/edit")}>Edit page</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={href(`/profile/${encodeURIComponent(own.data.slug ?? own.data.sub)}`)}>
                  As colleagues see it
                </Link>
              </Button>
            </>
          }
          after={sub && <ProfileShowcase sub={sub} name={view.data.name} own />}
        />
      )}
      <WrappedEntryCard />
      {isAdmin && (
        <nav className="flex flex-wrap gap-4" aria-label="Admin">
          <Link
            to={href("/office-calendar")}
            className="inline-flex min-h-10 items-center gap-1.5 text-14 font-medium text-accent-primary hover:underline sm:min-h-0"
          >
            <CalendarDays className="size-4" aria-hidden /> Holidays and leave
          </Link>
          <Link
            to={href("/profile/audit")}
            className="inline-flex min-h-10 items-center gap-1.5 text-14 font-medium text-accent-primary hover:underline sm:min-h-0"
          >
            <ScrollText className="size-4" aria-hidden /> Profile audit log
          </Link>
        </nav>
      )}
      <section className="rounded-xl bg-layer-1 p-5" aria-label="Streak">
        {streak.isPending && <Skeleton className="h-32 rounded-lg" aria-label="Loading" />}
        {streak.isError && <p className="text-14 text-danger-primary">Could not load your streak.</p>}
        {streak.data && <StreakSummary streak={streak.data} />}
      </section>
      <Heatmap />
    </section>
  );
}
