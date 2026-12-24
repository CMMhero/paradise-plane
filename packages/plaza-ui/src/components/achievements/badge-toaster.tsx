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
import { Medal } from "./medal";

const key = (badge: EarnedBadge) => `${badge.code}:${badge.tier}`;

/** One toast: a badge, or several that came at once. */
type Shown = { id: string; badges: EarnedBadge[] };

/** More than this at once share one toast instead of a pile. */
const PILE = 2;
const NAMED = 2;

const wordsFor = ([first, ...rest]: EarnedBadge[]): { title: string; text: string } => {
  if (!first) return { title: "", text: "" };
  if (rest.length === 0) return { title: "Achievement earned", text: `${first.name} · ${TIER_LABEL(first.tier)}` };
  const names = [first, ...rest].slice(0, NAMED).map((badge) => badge.name);
  const more = 1 + rest.length - names.length;
  return {
    title: `${1 + rest.length} achievements earned`,
    text: more > 0 ? `${names.join(", ")} and ${more} more` : names.join(", "),
  };
};

/**
 * Shows a toast for each badge earned since the last one shown (one for all of them when more than two
 * come at once), then tells the server they were seen. Mount once at the root of Plaza. It shares the achievements query, so opening the
 * profile page or the minute poll both surface new badges. "See it" opens the Collection's Awards.
 */
export function BadgeToaster() {
  const { href } = usePlazaLocation();
  const query = useQuery({ queryKey: ACHIEVEMENTS_KEY, queryFn: fetchAchievements, refetchInterval: 60_000 });
  const [queue, setQueue] = useState<Shown[]>([]);
  const shown = useRef(new Set<string>());

  useEffect(() => {
    const fresh = (query.data?.unseen ?? []).filter((badge) => !shown.current.has(key(badge)));
    if (fresh.length === 0) return;
    for (const badge of fresh) shown.current.add(key(badge));
    setQueue((current) => [
      ...current,
      ...(fresh.length > PILE
        ? [{ id: fresh.map(key).join(), badges: fresh }]
        : fresh.map((badge) => ({ id: key(badge), badges: [badge] }))),
    ]);
    void postSeen(fresh.map(({ code, tier }) => ({ code, tier }))).catch(() => {
      for (const badge of fresh) shown.current.delete(key(badge));
    });
  }, [query.data]);

  return (
    <Toast.Provider swipeDirection="right" duration={8000}>
      {queue.map(({ id, badges }) => {
        const { title, text } = wordsFor(badges);
        const drop = () => setQueue((current) => current.filter((item) => item.id !== id));
        return (
          <Toast.Root key={id} onOpenChange={(open) => !open && drop()} className={TOAST_ROOT_CLASS}>
            <span className="flex shrink-0 items-center -space-x-4" aria-hidden>
              {badges.slice(0, NAMED).map((badge) => (
                <Medal
                  key={key(badge)}
                  code={badge.code}
                  tier={badge.tier}
                  shine
                  className="size-11 pointer-coarse:size-9"
                />
              ))}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Toast.Title className="text-14 font-semibold">{title}</Toast.Title>
              <Toast.Description className="text-14 text-secondary pointer-coarse:line-clamp-1 pointer-coarse:text-13">
                {text}
              </Toast.Description>
            </div>
            <Toast.Action altText="See it in your Collection's Awards" asChild>
              <Button asChild size="sm" variant="outline">
                <Link to={href(AWARDS_HREF)} onClick={drop}>
                  See {badges.length > 1 ? "them" : "it"}
                </Link>
              </Button>
            </Toast.Action>
          </Toast.Root>
        );
      })}
      <ToastStackViewport order={3} />
    </Toast.Provider>
  );
}
