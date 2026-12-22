import { MAX_PINNED, TIER_LABEL, type Achievement } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pin, PinOff } from "lucide-react";
import { useMemo } from "react";
import { earnedOn, isMaskedSecret, tierColumns, togglePin } from "../../components/achievements/badge-groups";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { ACHIEVEMENTS_KEY, fetchAchievements, putPinned } from "../../lib/streaks-api";
import { cn } from "../../lib/utils";

/** "12%", or "<1%" for a share above zero that rounds to nothing. */
export const heldShare = (share: number) => (share < 0.01 && share > 0 ? "<1%" : `${Math.round(share * 100)}%`);

/**
 * The line under the progress bar: the way to the next tier ("9 / 20 items to SCH 160"), the day a one-off was
 * earned, or every tier done. Null for a secret nobody has shown yet, so the count does not give it away.
 */
export function ladderProgress(achievement: Achievement): { percent: number; text: string } | null {
  if (isMaskedSecret(achievement)) return null;
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  if (next)
    return {
      percent: Math.round(Math.min(1, achievement.value / next.threshold) * 100),
      text: `${achievement.value} / ${next.threshold} ${achievement.unit} to ${TIER_LABEL(next.tier)}`,
    };
  const only = achievement.tiers.length === 1 ? achievement.tiers[0]! : null;
  return {
    percent: 100,
    text:
      only?.awarded_at != null
        ? `Earned ${earnedOn({ awarded_at: only.awarded_at })}`
        : `All tiers earned · ${achievement.value} ${achievement.unit}`,
  };
}

/**
 * Every tier of an achievement, as the Arena card showed it: the schedule name, its threshold (hidden for a secret
 * not yet found), the level XP it pays, the day it was earned or "not yet", and how many people hold it. Under it a
 * progress bar to the next tier.
 */
export function TierLadder({ achievement }: { achievement: Achievement }) {
  const masked = isMaskedSecret(achievement);
  const progress = ladderProgress(achievement);
  return (
    <div className="flex flex-col gap-2" data-testid="tier-ladder">
      <h3 className="text-12 font-semibold tracking-wide text-secondary uppercase">Tiers</h3>
      <ol className={cn("grid gap-2", tierColumns(achievement.tiers.length))}>
        {achievement.tiers.map((tier) => (
          <li
            key={tier.tier}
            data-testid="tier-row"
            data-earned={tier.awarded_at !== null}
            className={cn(
              "flex flex-col items-center rounded-lg px-2 py-2 text-center",
              tier.awarded_at ? "bg-accent-primary/10" : "bg-layer-2 text-secondary",
            )}
          >
            <span className={cn("text-12 font-semibold", tier.awarded_at && "text-accent-primary")}>
              {TIER_LABEL(tier.tier)}
            </span>
            {!masked && (
              <span className="text-12 tabular-nums">
                {tier.threshold} {achievement.unit}
              </span>
            )}
            {tier.xp ? <span className="text-11 font-medium text-accent-primary">+{tier.xp} XP</span> : null}
            <span className="text-11">{tier.awarded_at ? earnedOn({ awarded_at: tier.awarded_at }) : "not yet"}</span>
            <span className="text-11 text-secondary">{heldShare(tier.held_by)} of people have this</span>
          </li>
        ))}
      </ol>
      {progress && (
        <div>
          <Progress aria-label={`${achievement.name} progress`} value={progress.percent} max={100} />
          <p className="mt-1.5 text-12 text-secondary tabular-nums" data-testid="tier-progress">
            {progress.text}
          </p>
        </div>
      )}
    </div>
  );
}

/** What the Awards book knows about the profile pins, and how to change them. */
export type ProfilePins = {
  codes: readonly string[];
  max: number;
  /** The pins were never chosen: the profile shows the rarest ones until the person pins. */
  isDefault: boolean;
  /** Codes the person may pin (held, at any tier). */
  held: ReadonlySet<string>;
  ready: boolean;
  pending: boolean;
  failed: boolean;
  toggle: (code: string) => void;
};

/** The profile pins from the shared achievements query (the toaster and the Display widget read the same one). */
export function useProfilePins(): ProfilePins {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ACHIEVEMENTS_KEY, queryFn: fetchAchievements });
  const save = useMutation({
    mutationFn: putPinned,
    onSettled: () => client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY }),
  });
  const codes = useMemo(() => query.data?.pinned.map((badge) => badge.code) ?? [], [query.data]);
  const held = useMemo(() => new Set(query.data?.held.map((badge) => badge.code) ?? []), [query.data]);
  return {
    codes,
    max: MAX_PINNED,
    isDefault: query.data?.pinned_is_default ?? false,
    held,
    ready: query.isSuccess,
    pending: save.isPending,
    failed: save.isError,
    toggle: (code) => save.mutate(togglePin(codes, code, MAX_PINNED)),
  };
}

/** Why a held achievement cannot be pinned right now, or null when it can. */
export function pinBlocker(pins: ProfilePins, code: string): string | null {
  if (!pins.ready) return "Your pins are still loading.";
  if (!pins.codes.includes(code) && pins.codes.length >= pins.max)
    return `You can pin ${pins.max}. Unpin one first to make room.`;
  return null;
}

/** "Pin to profile" / "Unpin" for one held achievement, in its detail dialog. */
export function ProfilePinButton({ pins, code }: { pins: ProfilePins; code: string }) {
  const pinned = pins.codes.includes(code);
  const blocked = pinBlocker(pins, code);
  return (
    <>
      <Button
        variant={pinned ? "outline" : "secondary"}
        disabled={pins.pending || blocked !== null}
        aria-pressed={pinned}
        data-testid="profile-pin"
        onClick={() => pins.toggle(code)}
      >
        {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
        {pinned ? "Unpin" : "Pin to profile"}
      </Button>
      {blocked && (
        <p className="w-full text-12 text-secondary" data-testid="profile-pin-reason">
          {blocked}
        </p>
      )}
      {pinned && pins.isDefault && (
        <p className="w-full text-12 text-secondary">
          Shown on your profile as one of your rarest, until you choose your own pins.
        </p>
      )}
      {pins.failed && (
        <p role="alert" className="w-full text-12 text-danger-primary">
          That pin did not save. Try again.
        </p>
      )}
    </>
  );
}
