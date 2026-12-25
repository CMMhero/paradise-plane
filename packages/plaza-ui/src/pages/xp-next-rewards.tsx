import {
  ITEM_PACK_SPECS,
  levelRewardSeed,
  nextLevelRewards,
  packName,
  PACK_SPECS,
  type LevelReward,
  type LevelXp,
} from "@plaza/contracts";
import { ItemPackMini, PackMini } from "./collection/pack-face";

const sizeOf = ({ kind }: LevelReward["card"]) => PACK_SPECS[kind].sizeLabel;

/** "Valves pack, size S", or "Premium pack, plus Style pack". */
export function rewardText({ card, items }: LevelReward): string {
  const list = items.map((kind) => ITEM_PACK_SPECS[kind].name).join(" and ");
  const label = card.category
    ? `${packName(card.kind, card.category)}, size ${sizeOf(card)}`
    : PACK_SPECS[card.kind].label;
  return items.length > 0 ? `${label}, plus ${list}` : label;
}

/** What the next level pays, and the next better one (every 5th and 10th level). */
export function NextRewards({ level, sub }: { level: LevelXp; sub: string }) {
  const rewards = nextLevelRewards(level.level, levelRewardSeed(sub, level.year));
  if (rewards.length === 0) return null;
  return (
    <ul className="mt-3 grid gap-2 @xl/page:grid-cols-2" aria-label="Next rewards" data-testid="next-rewards">
      {rewards.map((reward) => (
        <li key={reward.level} className="flex items-center gap-3 rounded-lg bg-layer-2/50 px-3 py-2">
          <span className="flex shrink-0 gap-1" aria-hidden>
            <PackMini kind={reward.card.kind} category={reward.card.category} className="w-7!" />
            {reward.items.map((kind) => (
              <ItemPackMini key={kind} kind={kind} className="w-7! @max-xl/page:hidden" />
            ))}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-13 font-medium">Level {reward.level}</span>
            <span className="text-12 text-secondary">{rewardText(reward)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
