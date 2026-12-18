import {
  MAX_PINNED,
  type Achievement,
  type AchievementsMe,
  type EarnedBadge,
  type PinnedBadge,
} from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pin, PinOff } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";
import { ACHIEVEMENTS_KEY, fetchAchievements, putPinned, TIER_LABEL } from "../../lib/streaks-api";
import { earnedOn, groupAchievements, togglePin } from "./badge-groups";

const percent = (share: number) => (share < 0.01 && share > 0 ? "<1%" : `${Math.round(share * 100)}%`);

export function BadgeChip({ badge }: { badge: PinnedBadge }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-surface-1 px-2.5 py-1 text-14 font-medium">
      <span aria-hidden>{badge.emoji}</span>
      {badge.name}
      <span className="text-12 text-secondary">{TIER_LABEL(badge.tier)}</span>
    </span>
  );
}

function AchievementCard({
  achievement,
  pinned,
  canPin,
  onTogglePin,
  saving,
}: {
  achievement: Achievement;
  pinned: boolean;
  canPin: boolean;
  onTogglePin: () => void;
  saving: boolean;
}) {
  const held = achievement.tiers.filter((tier) => tier.awarded_at !== null);
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  const locked = held.length === 0;
  const progress = next ? Math.min(1, achievement.value / next.threshold) : 1;
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-4">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl text-24",
            locked ? "bg-layer-2 grayscale" : "bg-accent-primary/10",
          )}
          aria-hidden
        >
          {achievement.emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="flex items-center gap-1.5 font-semibold">
            {achievement.name}
            {locked && <Lock className="size-3.5 text-secondary" aria-label="Locked" />}
          </h3>
          <p className="text-14 text-secondary">{achievement.description}</p>
        </div>
        {!locked && (
          <Button
            variant="ghost"
            size="icon"
            disabled={saving || (!pinned && !canPin)}
            onClick={onTogglePin}
            aria-pressed={pinned}
            aria-label={pinned ? `Unpin ${achievement.name}` : `Pin ${achievement.name}`}
            title={!pinned && !canPin ? `You can pin ${MAX_PINNED}` : undefined}
          >
            {pinned ? <PinOff /> : <Pin />}
          </Button>
        )}
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {achievement.tiers.map((tier) => (
          <li
            key={tier.tier}
            className={cn(
              "flex flex-col items-center rounded-lg border px-2 py-2 text-center",
              tier.awarded_at ? "border-accent-strong/40 bg-accent-primary/5" : "bg-surface-1 text-secondary",
            )}
          >
            <span className={cn("text-12 font-semibold", tier.awarded_at && "text-accent-primary")}>
              {TIER_LABEL(tier.tier)}
            </span>
            <span className="text-12 tabular-nums">
              {tier.threshold} {achievement.unit}
            </span>
            <span className="text-[10px] text-secondary">{percent(tier.held_by)} have it</span>
          </li>
        ))}
      </ol>
      <div>
        <div
          className="h-2 overflow-hidden rounded-full bg-layer-2"
          role="progressbar"
          aria-label={`${achievement.name} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div className="h-full rounded-full bg-accent-primary" style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="mt-1.5 text-12 text-secondary tabular-nums">
          {next
            ? `${achievement.value} of ${next.threshold} ${achievement.unit} for ${TIER_LABEL(next.tier)}`
            : `All tiers earned · ${achievement.value} ${achievement.unit}`}
        </p>
      </div>
    </li>
  );
}

function Pinned({ data }: { data: AchievementsMe }) {
  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="pinned-heading">
      <h2 id="pinned-heading" className="text-14 font-semibold">
        In your Space profile popup
      </h2>
      <p className="mt-1 text-14 text-secondary">
        {data.pinned_is_default
          ? "Your three rarest badges, until you pin your own."
          : `Your pins, up to ${MAX_PINNED}. Each shows the highest tier you hold.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {data.pinned.length === 0 ? (
          <p className="text-14 text-secondary">No badges yet.</p>
        ) : (
          data.pinned.map((badge) => <BadgeChip key={badge.code} badge={badge} />)
        )}
      </div>
    </section>
  );
}

function PinPicker({
  data,
  pinnedCodes,
  saving,
  onToggle,
}: {
  data: AchievementsMe;
  pinnedCodes: readonly string[];
  saving: boolean;
  onToggle: (code: string) => void;
}) {
  if (data.held.length === 0) return null;
  const full = pinnedCodes.length >= MAX_PINNED;
  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="picker-heading">
      <h2 id="picker-heading" className="text-14 font-semibold">
        Choose your pins
      </h2>
      <p className="mt-1 text-14 text-secondary">
        Pick up to {MAX_PINNED} from everything you hold: achievements, weekly crowns and event badges.{" "}
        {pinnedCodes.length} of {MAX_PINNED} pinned.
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {data.held.map((badge) => {
          const pinned = pinnedCodes.includes(badge.code);
          return (
            <li key={badge.code}>
              <button
                type="button"
                aria-pressed={pinned}
                disabled={saving || (!pinned && full)}
                onClick={() => onToggle(badge.code)}
                title={!pinned && full ? `You can pin ${MAX_PINNED}` : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-14 font-medium disabled:opacity-50",
                  pinned ? "border-accent-strong bg-accent-primary/10 text-accent-primary" : "bg-surface-1",
                )}
              >
                <span aria-hidden>{badge.emoji}</span>
                {badge.name}
                <span className="text-12 text-secondary">{TIER_LABEL(badge.tier)}</span>
                {pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EarnedList({ title, id, badges }: { title: string; id: string; badges: readonly EarnedBadge[] }) {
  if (badges.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-14 font-semibold">
        {title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {badges.map((badge) => (
          <li
            key={`${badge.code}:${badge.tier}:${badge.name}:${badge.awarded_at}`}
            className="flex items-center gap-3 rounded-xl border bg-layer-1 p-4"
          >
            <span
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-24"
              aria-hidden
            >
              {badge.emoji}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h3 className="font-semibold">{badge.name}</h3>
              <p className="text-14 text-secondary">
                <span className="font-medium text-accent-primary">{TIER_LABEL(badge.tier)}</span> · earned{" "}
                {earnedOn(badge)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AchievementList() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ACHIEVEMENTS_KEY, queryFn: fetchAchievements });
  const pin = useMutation({
    mutationFn: putPinned,
    onSettled: () => client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY }),
  });

  if (query.isPending) return <div className="h-48 animate-pulse rounded-xl border bg-layer-1" aria-label="Loading" />;
  if (query.isError)
    return (
      <div className="rounded-xl border bg-layer-1 p-5">
        <p className="text-14 text-danger-primary">Could not load your badges.</p>
      </div>
    );

  const data = query.data;
  const pinnedCodes = data.pinned.map((badge) => badge.code);
  const toggle = (code: string) => pin.mutate(togglePin(pinnedCodes, code, MAX_PINNED));

  return (
    <>
      <Pinned data={data} />
      <PinPicker data={data} pinnedCodes={pinnedCodes} saving={pin.isPending} onToggle={toggle} />
      {pin.isError && <p className="text-14 text-danger-primary">That pin did not save. Try again.</p>}
      {groupAchievements(data.achievements).map((section) => (
        <section key={section.group} aria-labelledby={`group-${section.group}`} className="flex flex-col gap-3">
          <h2 id={`group-${section.group}`} className="text-14 font-semibold">
            {section.title}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {section.achievements.map((achievement) => (
              <AchievementCard
                key={achievement.code}
                achievement={achievement}
                pinned={pinnedCodes.includes(achievement.code)}
                canPin={pinnedCodes.length < MAX_PINNED}
                saving={pin.isPending}
                onTogglePin={() => toggle(achievement.code)}
              />
            ))}
          </ul>
        </section>
      ))}
      <EarnedList title="Leaderboard crowns" id="group-crowns" badges={data.crowns} />
      <EarnedList title="Events" id="group-events" badges={data.registered} />
    </>
  );
}
