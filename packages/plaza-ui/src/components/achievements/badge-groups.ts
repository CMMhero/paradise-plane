import type { Achievement, AchievementGroup, EarnedBadge } from "@plaza/contracts";

export const GROUP_TITLE: Record<AchievementGroup, string> = {
  work: "Work and streaks",
  games: "Games",
  "sap-lab": "SAP Lab",
};

const GROUP_ORDER: readonly AchievementGroup[] = ["work", "games", "sap-lab"];

/** Static achievements by section, in catalog order. Locked ones stay in, so the requirement shows. */
export function groupAchievements(achievements: readonly Achievement[]) {
  return GROUP_ORDER.map((group) => ({
    group,
    title: GROUP_TITLE[group],
    achievements: achievements.filter((achievement) => achievement.group === group),
  })).filter((section) => section.achievements.length > 0);
}

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

/** The day a badge was earned, as the office sees it (Jakarta). */
export const earnedOn = (badge: Pick<EarnedBadge, "awarded_at">) => DATE.format(new Date(badge.awarded_at));

/**
 * The codes after toggling one. Pins keep their order, a new one goes last, and a fourth is
 * refused (the list comes back unchanged).
 */
export function togglePin(current: readonly string[], code: string, max: number): string[] {
  if (current.includes(code)) return current.filter((pinned) => pinned !== code);
  return current.length >= max ? [...current] : [...current, code];
}
