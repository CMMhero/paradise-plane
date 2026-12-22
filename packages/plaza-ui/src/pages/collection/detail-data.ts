import type { Achievement, CollectionBadge, SeasonTrophy, UnlockRule } from "@plaza/contracts";
import type { CardsMe } from "../../lib/cards-api";
import type { CupTone } from "../../components/cards/trophy-cup";
import type { DetailData } from "./collectible-detail";
import type { StyleKind, ViewItem } from "./collection-model";
import { achievementHeld } from "./collection-model";
import { firstAwardOf } from "./item-filter";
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
    show: { kind, ref: item.id },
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
    more: ["Worn in the lobby customiser."],
    show: { kind: "look", ref: item.id },
    actions,
    unlockedAt: itemUnlockedAt(item),
  };
}

/** The highest tier an achievement has been awarded, or null. */
export const topTier = (achievement: Achievement): number | null => {
  const held = achievement.tiers.filter((tier) => tier.awarded_at !== null).map((tier) => tier.tier);
  return held.length > 0 ? Math.max(...held) : null;
};

const TIER_NAME: Record<number, string> = { 40: "Bronze", 80: "Silver", 160: "Gold" };
/** A tier's medal name: Bronze, Silver or Gold. */
export const tierName = (tier: number): string => TIER_NAME[tier] ?? "Earned";

/**
 * The one line under an achievement tile: the best tier and the way to the next one ("Silver · 12 / 20"), the
 * best tier alone once the top is reached, or just the progress while nothing is earned. A locked secret says
 * nothing, so it does not give the count away.
 */
export function achievementCaption(achievement: Achievement): string | undefined {
  const best = topTier(achievement);
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  const progress = next ? `${achievement.value} / ${next.threshold}` : null;
  if (best === null) return achievement.hidden ? undefined : (progress ?? undefined);
  return progress ? `${tierName(best)} · ${progress}` : tierName(best);
}

/** An achievement: the medal in its best tier, what it asks for, and where the person is. */
export function achievementDetail(achievement: Achievement): DetailData {
  const held = achievementHeld(achievement);
  const best = topTier(achievement);
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  const more: string[] = [];
  if (best !== null) more.push(`${tierName(best)} tier earned.`);
  if (!achievement.hidden || held)
    if (next) more.push(`Next tier: ${achievement.value} / ${next.threshold} ${achievement.unit}.`);
  return {
    title: held || !achievement.hidden ? achievement.name : "Secret achievement",
    subject: { kind: "medal", emoji: achievement.emoji, tone: best === null ? undefined : String(best) },
    owned: held,
    badges: held ? [] : achievement.hidden ? ["Secret"] : [],
    how: achievement.description,
    more,
    show: best === null ? null : { kind: "achievement", ref: `${achievement.code}:${best}` },
    // Every award keeps its time, so a held achievement always has one.
    unlockedAt: held ? firstAwardOf(achievement) : undefined,
  };
}

/**
 * An event achievement: an event badge or a leaderboard crown, held but not in the catalog. Same medal and dialog
 * as a catalog achievement, flagged Event; it is shown off as itself (`badge` on the server).
 */
export function eventDetail(badge: CollectionBadge): DetailData {
  return {
    title: badge.name,
    subject: { kind: "medal", emoji: badge.emoji, tone: String(badge.tier) },
    owned: true,
    badges: ["Event"],
    how: "An event achievement, given for taking part or placing.",
    more: [`${tierName(badge.tier)} tier earned.`],
    show: { kind: "badge", ref: badge.code },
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
    show: { kind: "cover", ref: cover.id },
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
    show: {
      kind: "trophy",
      ref: `${trophy.kind === "division" ? "trophy_division_season" : "trophy_season"}:${trophy.season}`,
    },
    unlockedAt: trophy.awarded_at,
  };
}
