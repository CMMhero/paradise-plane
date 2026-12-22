import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ScrollText } from "lucide-react";
import { Link } from "react-router";
import { Heatmap } from "../../components/streak/heatmap";
import { StreakSummary } from "../../components/streak/streak-widget";
import { Button } from "../../components/ui/button";
import { ProfileFrame, useOwnStyles } from "../../components/cosmetics";
import { modelOf, ProfileHeader, PublicBadge } from "../../features/profiles/profile-card";
import { fetchOwnProfile, fetchProfile, OWN_PROFILE_KEY, profileKey } from "../../features/profiles/profiles-api";
import { useMe } from "../../hooks/use-me";
import { fetchStreak, STREAK_KEY } from "../../lib/streaks-api";
import { usePlazaLocation } from "../../plaza-context";
import { ProfileShowcase } from "../collection/showcase-strip";
import { Skeleton } from "../../components/ui/skeleton";

/** Your own profile: how your page looks, your streak in full, the heatmap and pinned badges. */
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
  const styles = useOwnStyles(sub);
  const streak = useQuery({ queryKey: STREAK_KEY, queryFn: fetchStreak });
  const isAdmin = me.data?.role === "admin";
  return (
    <section className="flex flex-col gap-6">
      {own.isPending && <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />}
      {own.isError && <p className="text-14 text-danger-primary">Could not load your profile.</p>}
      {own.data && view.data && (
        <ProfileFrame cardStyle={styles.card_style} background={styles.background}>
          <ProfileHeader
            styles={styles}
            card={modelOf(view.data)}
            status={<PublicBadge isPublic={own.data.is_public} />}
            actions={
              <>
                <Button asChild>
                  <Link to={href("/profile/edit")}>Edit page</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to={href(`/profile/${encodeURIComponent(own.data.slug ?? own.data.sub)}`)}>
                    As colleagues see it
                  </Link>
                </Button>
              </>
            }
          />
        </ProfileFrame>
      )}
      {sub && <ProfileShowcase sub={sub} name={own.data?.name ?? me.data?.name ?? "You"} />}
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
