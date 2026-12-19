import type { EarnedBadge } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { ACHIEVEMENTS_KEY, fetchAchievements, postSeen, TIER_LABEL } from "../../lib/streaks-api";

const key = (badge: EarnedBadge) => `${badge.code}:${badge.tier}`;

/**
 * Shows a toast for each badge earned since the last one shown, then tells the server they were
 * seen. Mount once at the root of Plaza. It shares the achievements query, so opening the
 * profile page or the minute poll both surface new badges.
 */
export function BadgeToaster() {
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
          className="flex items-center gap-3 rounded-xl border bg-surface-1 p-4 text-primary shadow-overlay-100"
        >
          <span
            className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-primary/10 text-24"
            aria-hidden
          >
            {badge.emoji}
          </span>
          <div className="flex flex-col gap-0.5">
            <Toast.Title className="text-14 font-semibold">Badge earned</Toast.Title>
            <Toast.Description className="text-14 text-secondary">
              {badge.name} · {TIER_LABEL(badge.tier)}
            </Toast.Description>
          </div>
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed right-0 bottom-0 z-50 flex w-full max-w-sm flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none" />
    </Toast.Provider>
  );
}
