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
import { Card, Section } from "../ui/card";
import { Progress } from "../ui/progress";
import { Hint } from "../ui/tooltip";
import { cn } from "../../lib/utils";
import { ACHIEVEMENTS_KEY, fetchAchievements, putPinned, TIER_LABEL } from "../../lib/streaks-api";
import { earnedOn, groupAchievements, isMaskedSecret, secretsProgress, tierColumns, togglePin } from "./badge-groups";
import { Skeleton } from "../ui/skeleton";

const percent = (share: number) => (share < 0.01 && share > 0 ? "<1%" : `${Math.round(share * 100)}%`);

export function BadgeChip({ badge }: { badge: PinnedBadge }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-layer-2 px-2.5 py-1 text-13 font-medium">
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
  const secret = isMaskedSecret(achievement);
  const progress = next ? Math.min(1, achievement.value / next.threshold) : 1;
  return (
    <li className="flex flex-col gap-3 rounded-lg bg-layer-2 p-3">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl text-20",
            locked ? "bg-layer-2 grayscale" : "bg-accent-primary/10",
          )}
          aria-hidden
        >
          {achievement.emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="flex items-center gap-1.5 text-14 font-semibold">
            {achievement.name}
            {locked && <Lock className="size-3.5 text-secondary" aria-label="Locked" />}
            {achievement.hidden && <span className="text-11 font-medium text-secondary">Secret</span>}
          </h3>
          <p className="text-13 text-secondary">{achievement.description}</p>
        </div>
        {!locked && (
          <Hint label={!pinned && !canPin ? `You can pin ${MAX_PINNED}` : undefined}>
            <span className="inline-flex" tabIndex={!pinned && !canPin ? 0 : undefined}>
              <Button
                variant="ghost"
                size="icon"
                disabled={saving || (!pinned && !canPin)}
                onClick={onTogglePin}
                aria-pressed={pinned}
                aria-label={pinned ? `Unpin ${achievement.name}` : `Pin ${achievement.name}`}
              >
                {pinned ? <PinOff /> : <Pin />}
              </Button>
            </span>
          </Hint>
        )}
      </div>
      <ol className={cn("grid gap-2", tierColumns(achievement.tiers.length))}>
        {achievement.tiers.map((tier) => (
          <li
            key={tier.tier}
            className={cn(
              "flex flex-col items-center rounded-lg px-2 py-2 text-center",
              tier.awarded_at ? "bg-accent-primary/10" : "bg-layer-2 text-secondary",
            )}
          >
            <span className={cn("text-12 font-semibold", tier.awarded_at && "text-accent-primary")}>
              {TIER_LABEL(tier.tier)}
            </span>
            {!secret && (
              <span className="text-12 tabular-nums">
                {tier.threshold} {achievement.unit}
              </span>
            )}
            {tier.xp ? <span className="text-11 font-medium text-accent-primary">+{tier.xp} XP</span> : null}
            <span className="text-11 text-secondary">{percent(tier.held_by)}</span>
          </li>
        ))}
      </ol>
      {!secret && (
        <div>
          <Progress aria-label={`${achievement.name} progress`} value={Math.round(progress * 100)} max={100} />
          <p className="mt-1.5 text-12 text-secondary tabular-nums">
            {next
              ? `${achievement.value} of ${next.threshold} ${achievement.unit} for ${TIER_LABEL(next.tier)}`
              : achievement.tiers.length === 1
                ? `Earned ${earnedOn({ awarded_at: achievement.tiers[0]!.awarded_at! })}`
                : `All tiers earned · ${achievement.value} ${achievement.unit}`}
          </p>
        </div>
      )}
    </li>
  );
}

function Pinned({ data }: { data: AchievementsMe }) {
  return (
    <Section
      title="Shown on your profile"
      action={
        data.pinned_is_default ? <span className="text-12 text-secondary">Your rarest, until you pin</span> : undefined
      }
    >
      <div className="flex flex-wrap gap-2">
        {data.pinned.length === 0 ? (
          <p className="text-13 text-secondary">No achievements yet.</p>
        ) : (
          data.pinned.map((badge) => <BadgeChip key={badge.code} badge={badge} />)
        )}
      </div>
    </Section>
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
    <Section
      title="Choose pins"
      action={
        <span className="text-12 text-secondary tabular-nums">
          {pinnedCodes.length} of {MAX_PINNED}
        </span>
      }
    >
      <ul className="flex flex-wrap gap-2">
        {data.held.map((badge) => {
          const pinned = pinnedCodes.includes(badge.code);
          return (
            <li key={badge.code}>
              <Hint label={!pinned && full ? `You can pin ${MAX_PINNED}` : undefined}>
                <span className="inline-flex" tabIndex={!pinned && full ? 0 : undefined}>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-pressed={pinned}
                    disabled={saving || (!pinned && full)}
                    onClick={() => onToggle(badge.code)}
                    className={cn(
                      "inline-flex h-auto min-h-10 items-center gap-1.5 rounded-full px-3 py-1 text-13 font-medium disabled:opacity-50 sm:min-h-8",
                      pinned
                        ? "bg-accent-subtle text-accent-primary hover:bg-accent-subtle-hover"
                        : "bg-layer-transparent-hover hover:bg-layer-transparent-active",
                    )}
                  >
                    <span aria-hidden>{badge.emoji}</span>
                    {badge.name}
                    <span className="text-12 text-secondary">{TIER_LABEL(badge.tier)}</span>
                    {pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
                  </Button>
                </span>
              </Hint>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function EarnedList({ title, badges }: { title: string; badges: readonly EarnedBadge[] }) {
  if (badges.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {badges.map((badge) => (
          <li
            key={`${badge.code}:${badge.tier}:${badge.name}:${badge.awarded_at}`}
            className="flex items-center gap-3 rounded-lg bg-layer-2 p-3"
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-20"
              aria-hidden
            >
              {badge.emoji}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h3 className="text-14 font-semibold">{badge.name}</h3>
              <p className="text-13 text-secondary">
                <span className="font-medium text-accent-primary">{TIER_LABEL(badge.tier)}</span> · earned{" "}
                {earnedOn(badge)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** "Lobby secrets: 7 of 31 found". Counts only; the names of the ones still hidden stay masked on their cards. */
function SecretsStrip({ achievements }: { achievements: readonly Achievement[] }) {
  const { found, total } = secretsProgress(achievements);
  if (total === 0) return null;
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-14 font-semibold">Lobby secrets</h2>
        <p className="text-13 text-secondary" role="status">
          {found} of {total} found
        </p>
      </div>
      <Progress value={Math.round((found / total) * 100)} aria-label={`${found} of ${total} lobby secrets found`} />
    </Card>
  );
}

export function AchievementList() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ACHIEVEMENTS_KEY, queryFn: fetchAchievements });
  const pin = useMutation({
    mutationFn: putPinned,
    onSettled: () => client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY }),
  });

  if (query.isPending) return <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />;
  if (query.isError) return <Card className="text-13 text-danger-primary">Could not load your achievements.</Card>;

  const data = query.data;
  const pinnedCodes = data.pinned.map((badge) => badge.code);
  const toggle = (code: string) => pin.mutate(togglePin(pinnedCodes, code, MAX_PINNED));

  return (
    <div className="flex flex-col gap-4">
      <Pinned data={data} />
      <PinPicker data={data} pinnedCodes={pinnedCodes} saving={pin.isPending} onToggle={toggle} />
      <SecretsStrip achievements={data.achievements} />
      {pin.isError && <p className="text-13 text-danger-primary">That pin did not save. Try again.</p>}
      {groupAchievements(data.achievements).map((section) => (
        <Section key={section.group} title={section.title}>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
        </Section>
      ))}
      <EarnedList title="Leaderboard crowns" badges={data.crowns} />
      <EarnedList title="Events" badges={data.registered} />
    </div>
  );
}
