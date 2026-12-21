import type { Achievement, AchievementGroup, EarnedBadge } from "@plaza/contracts";

export const GROUP_TITLE: Record<AchievementGroup, string> = {
  work: "Work and streaks",
  games: "Games",
  "sap-lab": "SAP Lab",
  plaza: "Focus and Plaza",
  lobby: "Lobby",
  radio: "Radio",
  avatar: "Avatar",
  seasonal: "Seasonal",
};

const GROUP_ORDER: readonly AchievementGroup[] = [
  "work",
  "games",
  "sap-lab",
  "plaza",
  "lobby",
  "radio",
  "avatar",
  "seasonal",
];

/** A secret nobody has shown yet: the server sent "???" and a hint, so the card hides the numbers too. */
export const isMaskedSecret = (achievement: Pick<Achievement, "hidden" | "tiers">) =>
  achievement.hidden && achievement.tiers.every((tier) => tier.awarded_at === null);

/**
 * How many of the lobby's hidden achievements are earned, out of all of them. Names stay masked:
 * the strip only counts. Hidden achievements in other sections do not count.
 */
export function secretsProgress(achievements: readonly Achievement[]): { found: number; total: number } {
  const secrets = achievements.filter((achievement) => achievement.hidden && achievement.group === "lobby");
  return { found: secrets.filter((achievement) => !isMaskedSecret(achievement)).length, total: secrets.length };
}

/** Tailwind columns for a card's tier row: one per tier. */
export const tierColumns = (count: number) =>
  count === 1 ? "grid-cols-1" : count === 2 ? "grid-cols-2" : "grid-cols-3";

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
