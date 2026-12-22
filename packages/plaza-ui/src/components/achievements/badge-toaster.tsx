import type { EarnedBadge } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { TOAST_ROOT_CLASS, ToastStackViewport } from "../ui/toast-stack";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ACHIEVEMENTS_KEY, fetchAchievements, postSeen, TIER_LABEL } from "../../lib/streaks-api";
import { AWARDS_HREF } from "../../pages/areas/arena-tabs";
import { usePlazaLocation } from "../../plaza-context";
import { Button } from "../ui/button";

const key = (badge: EarnedBadge) => `${badge.code}:${badge.tier}`;

/**
 * Shows a toast for each badge earned since the last one shown, then tells the server they were
 * seen. Mount once at the root of Plaza. It shares the achievements query, so opening the
 * profile page or the minute poll both surface new badges. "See it" opens the Collection's Awards.
 */
export function BadgeToaster() {
  const { href } = usePlazaLocation();
  const query = useQuery({ queryKey: ACHIEVEMENTS_KEY, queryFn: fetchAchievements, refetchInterval: 60_000 });
  const [queue, setQueue] = useState<EarnedBadge[]>([]);
  const shown = useRef(new Set<string>());

  useEffect(() => {
    const fresh = (query.data?.unseen ?? []).filter((badge) => !shown.current.has(key(badge)));
    if (fresh.length === 0) return;
    for (const badge of fresh) shown.current.add(key(badge));
    setQueue((current) => [...current, ...fresh]);
    void postSeen(fresh.map(({ code, tier }) => ({ code, tier }))).catch(() => {
      for (const badge of fresh) shown.current.delete(key(badge));
    });
  }, [query.data]);

  return (
    <Toast.Provider swipeDirection="right" duration={8000}>
      {queue.map((badge) => (
        <Toast.Root
          key={key(badge)}
          onOpenChange={(open) => {
            if (!open) setQueue((current) => current.filter((item) => key(item) !== key(badge)));
          }}
          className={TOAST_ROOT_CLASS}
        >
          <span
            className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-primary/10 text-24"
            aria-hidden
          >
            {badge.emoji}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Toast.Title className="text-14 font-semibold">Achievement earned</Toast.Title>
            <Toast.Description className="text-14 text-secondary">
              {badge.name} · {TIER_LABEL(badge.tier)}
            </Toast.Description>
          </div>
          <Toast.Action altText="See it in your Collection's Awards" asChild>
            <Button asChild size="sm" variant="outline">
              <Link
                to={href(AWARDS_HREF)}
                onClick={() => setQueue((current) => current.filter((item) => key(item) !== key(badge)))}
              >
                See it
              </Link>
            </Button>
          </Toast.Action>
        </Toast.Root>
      ))}
      <ToastStackViewport order={3} />
    </Toast.Provider>
  );
}
