import type { Achievement, PinnedBadge, SeasonRewardView } from "@plaza/contracts";
import { Badge } from "../../components/ui/badge";
import { achievementHeld } from "./collection-model";
import { SectionHead } from "./collection-items";

type SimLike = { active: boolean; unlockAll: boolean; badges: readonly string[] };

/** Achievements, earned first. A secret one stays "???" until earned (the server already hides it). */
export function AchievementsSection({
  achievements,
  sim,
  all = achievements,
}: {
  achievements: readonly Achievement[];
  sim: SimLike;
  /** The whole list when `achievements` is a filtered view of it: the header counts the whole. */
  all?: readonly Achievement[];
}) {
  const rows = achievements.map((achievement) => ({ achievement, held: achievementHeld(achievement, sim) }));
  const owned = all.filter((achievement) => achievementHeld(achievement, sim)).length;
  const sorted = [...rows].sort((a, b) => Number(b.held) - Number(a.held));
  return (
    <section className="flex flex-col gap-3" aria-label="Achievements" data-testid="section-achievements">
      <SectionHead heading="Achievements" owned={owned} total={all.length} />
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map(({ achievement, held }) => {
          const next = achievement.tiers.find((tier) => tier.awarded_at === null);
          return (
            <li
              key={achievement.code}
              data-testid="achievement"
              data-held={held}
              className={`flex items-start gap-3 rounded-xl bg-surface-1 p-3 ${held ? "" : "opacity-70"}`}
            >
              <span className="text-24 leading-none" aria-hidden>
                {achievement.emoji}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-14 font-medium">{achievement.name}</span>
                <span className="text-12 text-secondary">{achievement.description}</span>
                {!held && !achievement.hidden && next && (
                  <span className="text-12 text-secondary tabular-nums">
                    Locked: {achievement.value} / {next.threshold} {achievement.unit}
                  </span>
                )}
              </div>
              {held && <Badge className="ml-auto">Earned</Badge>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Badges the person holds, as small chips. */
export function BadgesSection({ badges }: { badges: readonly PinnedBadge[] }) {
  return (
    <section className="flex flex-col gap-3" aria-label="Badges" data-testid="section-badges">
      <h2 className="text-14 font-semibold">Badges held ({badges.length})</h2>
      {badges.length === 0 ? (
        <p className="text-13 text-secondary">No badges yet. Earn achievements to collect them.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {badges.map((badge) => (
            <li key={`${badge.code}-${badge.tier}`}>
              <Badge variant="secondary">
                <span aria-hidden>{badge.emoji}</span> {badge.name}
              </Badge>
            </li>
          ))}
        </ul>
      )}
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
