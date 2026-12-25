import {
  ITEM_PACK_SPECS,
  PACK_SPECS,
  TIER_LABEL,
  type Achievement,
  type CollectionBadge,
  type ItemPackKind,
  type PackKind,
  type SeasonRewardView,
  type SeasonTrophy,
  type UnlockRule,
} from "@plaza/contracts";
import type { CardsMe } from "../../lib/cards-api";
import { isMaskedSecret } from "../../components/achievements/badge-groups";
import type { CupTone } from "../../components/cards/trophy-cup";
import type { DetailData } from "./collectible-detail";
import type { StyleKind, ViewItem } from "./collection-model";
import { achievementHeld } from "./collection-model";
import { firstAwardOf } from "./item-filter";
import type { PreviewSubject } from "./item-preview";
import { STYLE_SINGULAR } from "./style-labels";
import { trophyView } from "./trophy-shelf";
import type { ReactNode } from "react";

const seasonLines = (item: ViewItem) =>
  item.seasons.length > 0 ? [`Won in ${item.seasons.map((s) => s.label).join(", ")}.`] : [];
const itemBadges = (item: ViewItem) => [
  ...(item.equipped ? ["Worn"] : []),
  ...(item.animated ? ["Animated"] : []),
  ...(item.grandfathered ? ["Kept from before"] : []),
];

/**
 * A free item, or one a season on now opens: nothing records when it "unlocked", so no line shows
 * (not even "before tracking").
 */
const undatable = (rules: readonly UnlockRule[]) =>
  rules.length === 0 ||
  rules.some((r) => r.kind === "always" || r.kind === "season" || (r.kind === "level" && r.level <= 1));

/** What the detail says about when: the server's date, or null for "before tracking" (never for free things). */
const itemUnlockedAt = (item: ViewItem): string | null | undefined =>
  item.unlocked_at === undefined
    ? undefined
    : item.unlocked_at === null && undatable(item.rules) && !item.grandfathered
      ? undefined
      : item.unlocked_at;

/** A border, name style, card style or background. */
export function styleDetail(kind: StyleKind, item: ViewItem, actions?: ReactNode): DetailData {
  return {
    title: item.name,
    subject: { kind, id: item.id },
    rarity: item.rarity,
    owned: item.owned,
    badges: itemBadges(item),
    how: item.requirement,
    more: [`A ${STYLE_SINGULAR[kind]} for your profile.`, ...seasonLines(item)],
    actions,
    unlockedAt: itemUnlockedAt(item),
  };
}

/** A gated lobby look part (`id` is `<field>:<value>`). */
export function lookDetail(item: ViewItem, actions?: ReactNode): DetailData {
  return {
    title: item.name,
    subject: { kind: "look", id: item.id },
    rarity: item.rarity,
    owned: item.owned,
    badges: itemBadges(item),
    how: item.requirement,
    more: ["Worn in the lobby customizer."],
    actions,
    unlockedAt: itemUnlockedAt(item),
  };
}

/** The highest tier an achievement has been awarded, or null. */
export const topTier = (achievement: Achievement): number | null => {
  const held = achievement.tiers.filter((tier) => tier.awarded_at !== null).map((tier) => tier.tier);
  return held.length > 0 ? Math.max(...held) : null;
};

/**
 * The one line under an achievement tile: the best tier and the way to the next one ("SCH 80 · 12 / 20"), the
 * best tier alone once the top is reached, or just the progress while nothing is earned. A locked secret says
 * nothing, so it does not give the count away.
 */
export function achievementCaption(achievement: Achievement): string | undefined {
  const best = topTier(achievement);
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  const progress = next ? `${achievement.value} / ${next.threshold}` : null;
  if (best === null) return achievement.hidden ? undefined : (progress ?? undefined);
  return progress ? `${TIER_LABEL(best)} · ${progress}` : TIER_LABEL(best);
}

/**
 * An achievement's medal: the best tier held, or the first one still to earn. A secret not found yet shows a
 * lock. With "ring" it carries the way to the next tier, once there is any.
 */
export function achievementSubject(achievement: Achievement, ring?: "ring"): PreviewSubject {
  const secret = isMaskedSecret(achievement);
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  const tier = topTier(achievement) ?? next?.tier ?? 40;
  const progress = ring && next && !secret && achievement.value > 0 ? achievement.value / next.threshold : null;
  return { kind: "medal", code: achievement.code, tone: String(tier), secret, progress };
}

/** What a season paid, as the thing itself: the pack, the cup, the border or style. */
export function rewardSubject({ reward, rank }: Pick<SeasonRewardView, "reward" | "rank">): PreviewSubject {
  const [kind = "", id = ""] = reward.split(":");
  if (kind === "pack" && Object.hasOwn(PACK_SPECS, id)) return { kind: "pack", pack: id as PackKind };
  if (kind === "items" && Object.hasOwn(ITEM_PACK_SPECS, id)) return { kind: "item_pack", pack: id as ItemPackKind };
  if (kind === "border" || kind === "name_style" || kind === "card_style" || kind === "background") return { kind, id };
  return { kind: "trophy", tone: rank === 1 ? "gold" : rank === 2 ? "silver" : "bronze" };
}

/** An achievement: the medal in its best tier, what it asks for, and where the person is. */
export function achievementDetail(achievement: Achievement): DetailData {
  const held = achievementHeld(achievement);
  const best = topTier(achievement);
  // The way to the next tier is on the ladder (`TierLadder`), which the Awards book adds.
  const more: string[] = [];
  if (best !== null) more.push(`${TIER_LABEL(best)} tier earned.`);
  return {
    title: held || !achievement.hidden ? achievement.name : "Secret achievement",
    subject: achievementSubject(achievement),
    owned: held,
    badges: held ? [] : achievement.hidden ? ["Secret"] : [],
    how: achievement.description,
    more,
    // Every award keeps its time, so a held achievement always has one.
    unlockedAt: held ? firstAwardOf(achievement) : undefined,
  };
}

/**
 * An event achievement: an event badge or a leaderboard crown, held but not in the catalog. Same medal and dialog
 * as a catalog achievement, flagged Event.
 */
export function eventDetail(badge: CollectionBadge): DetailData {
  return {
    title: badge.name,
    subject: { kind: "medal", code: badge.code, tone: String(badge.tier) },
    owned: true,
    badges: ["Event"],
    how: "An event achievement, given for taking part or placing.",
    more: [`${TIER_LABEL(badge.tier)} tier earned.`],
    unlockedAt: badge.unlocked_at,
  };
}

/** A book cover. `actions` carries the Use button. */
export function coverDetail(cover: CardsMe["covers"][number], selected: boolean, actions?: ReactNode): DetailData {
  return {
    title: `${cover.name} cover`,
    subject: { kind: "cover", id: cover.id },
    owned: cover.unlocked,
    badges: selected ? ["In use"] : [],
    how: cover.requirement,
    more: ["The cover of your collection book."],
    actions,
    // Free covers carry no date; a gated one may lack one when the ledger does not show the level.
    unlockedAt: cover.unlocked_at ?? undefined,
  };
}

/** A season trophy, as a cup. */
export function trophyDetail(trophy: SeasonTrophy): DetailData {
  const view = trophyView(trophy);
  return {
    title: view.title,
    subject: { kind: "trophy", tone: view.tone as CupTone },
    owned: true,
    how: view.detail,
    unlockedAt: trophy.awarded_at,
  };
}
