import type { Achievement, PinnedBadge, SeasonRewardView } from "@plaza/contracts";
import { useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { CollectibleDetail } from "./collectible-detail";
import { useCollectionActions } from "./collection-context";
import { achievementHeld } from "./collection-model";
import { GRID, SectionHead } from "./collection-items";
import { achievementDetail, topTier } from "./detail-data";
import { ItemPreview } from "./item-preview";

/** Achievements, earned first. A secret one stays "???" until earned (the server already hides it). */
export function AchievementsSection({
  achievements,
  all = achievements,
}: {
  achievements: readonly Achievement[];
  /** The whole list when `achievements` is a filtered view of it: the header counts the whole. */
  all?: readonly Achievement[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const { name } = useCollectionActions();
  const owned = all.filter(achievementHeld).length;
  const sorted = [...achievements].sort((a, b) => Number(achievementHeld(b)) - Number(achievementHeld(a)));
  const current = all.find((a) => a.code === open) ?? null;
  return (
    <section className="flex flex-col gap-3" aria-label="Achievements" data-testid="section-achievements">
      <SectionHead heading="Achievements" owned={owned} total={all.length} />
      <ul className={GRID}>
        {sorted.map((achievement) => {
          const held = achievementHeld(achievement);
          const best = topTier(achievement);
          const next = achievement.tiers.find((tier) => tier.awarded_at === null);
          return (
            <li
              key={achievement.code}
              data-testid="achievement"
              data-held={held}
              className="flex min-w-0 flex-col rounded-xl bg-surface-1 p-2 [contain-intrinsic-size:auto_210px] [content-visibility:auto] sm:p-3"
            >
              {/* oxlint-disable-next-line react/forbid-elements -- a whole tile is the tap target; Button's chrome does not fit */}
              <button
                type="button"
                onClick={() => setOpen(achievement.code)}
                aria-label={`${held || !achievement.hidden ? achievement.name : "Secret achievement"}${held ? ", earned" : ", locked"}. Open details`}
                className="flex min-w-0 flex-col gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-strong/60"
              >
                <ItemPreview
                  subject={{ kind: "medal", emoji: achievement.emoji, tone: best === null ? undefined : String(best) }}
                  name={name}
                  locked={!held}
                />
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 text-14 font-medium">{achievement.name}</span>
                  {held && <Badge>Earned</Badge>}
                </span>
                <span className="line-clamp-2 text-12 text-secondary">{achievement.description}</span>
                {!held && !achievement.hidden && next && (
                  <span className="text-12 text-secondary tabular-nums">
                    Locked: {achievement.value} / {next.threshold} {achievement.unit}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <CollectibleDetail data={current && achievementDetail(current)} onClose={() => setOpen(null)} />
    </section>
  );
}

/** Badges the person holds, as chips that open the badge up close. */
export function BadgesSection({
  badges,
  achievements,
}: {
  badges: readonly PinnedBadge[];
  /** The catalog, to tell a catalog tier (shown off as an achievement) from an event badge or crown. */
  achievements: readonly Achievement[];
}) {
  const [open, setOpen] = useState<PinnedBadge | null>(null);
  const catalog = new Set(achievements.map((a) => a.code));
  return (
    <section className="flex flex-col gap-3" aria-label="Badges" data-testid="section-badges">
      <h2 className="text-14 font-semibold">Badges held ({badges.length})</h2>
      {badges.length === 0 ? (
        <p className="text-13 text-secondary">No badges yet. Earn achievements to collect them.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {badges.map((badge) => (
            <li key={`${badge.code}-${badge.tier}`}>
              <Button variant="secondary" className="min-h-11 rounded-full" onClick={() => setOpen(badge)}>
                <span aria-hidden>{badge.emoji}</span> {badge.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <CollectibleDetail
        data={
          open && {
            title: open.name,
            subject: { kind: "medal", emoji: open.emoji, tone: String(open.tier) },
            owned: true,
            how: "A badge you hold.",
            show: {
              kind: catalog.has(open.code) ? "achievement" : "badge",
              ref: catalog.has(open.code) ? `${open.code}:${open.tier}` : open.code,
            },
          }
        }
        onClose={() => setOpen(null)}
      />
    </section>
  );
}

/** Rewards paid at the end of a season. */
export function SeasonRewardsSection({ rewards }: { rewards: readonly SeasonRewardView[] }) {
  return (
    <section className="flex flex-col gap-3" aria-label="Season rewards" data-testid="section-season-rewards">
      <h2 className="text-14 font-semibold">Season rewards ({rewards.length})</h2>
      {rewards.length === 0 ? (
        <p className="text-13 text-secondary">Finish a season in the top 10 to earn rewards.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rewards.map((reward) => (
            <li
              key={`${reward.season}-${reward.reward}`}
              className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-1 px-3 py-2 text-13"
            >
              <Badge variant="outline">{reward.season}</Badge>
              <span className="font-medium">{reward.label}</span>
              <span className="text-secondary">Rank #{reward.rank}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
