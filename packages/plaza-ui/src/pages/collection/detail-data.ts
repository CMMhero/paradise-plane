import type { Achievement, SeasonTrophy } from "@plaza/contracts";
import type { CardsMe } from "../../lib/cards-api";
import type { CupTone } from "../../components/cards/trophy-cup";
import type { DetailData } from "./collectible-detail";
import type { StyleKind, ViewItem } from "./collection-model";
import { achievementHeld } from "./collection-model";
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
  };
}

/** The highest tier an achievement has been awarded, or null. */
export const topTier = (achievement: Achievement): number | null => {
  const held = achievement.tiers.filter((tier) => tier.awarded_at !== null).map((tier) => tier.tier);
  return held.length > 0 ? Math.max(...held) : null;
};

const TIER_NAME: Record<number, string> = { 40: "Bronze", 80: "Silver", 160: "Gold" };

/** An achievement: the medal in its best tier, what it asks for, and where the person is. */
export function achievementDetail(achievement: Achievement): DetailData {
  const held = achievementHeld(achievement);
  const best = topTier(achievement);
  const next = achievement.tiers.find((tier) => tier.awarded_at === null);
  const more: string[] = [];
  if (best !== null) more.push(`${TIER_NAME[best] ?? "Earned"} tier earned.`);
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
  };
}
