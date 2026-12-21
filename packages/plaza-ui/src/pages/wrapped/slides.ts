import type { WrappedStats } from "@plaza/contracts";

/*
 * Which slides a Wrapped shows, as a pure function of the stats, so a person with little data
 * gets a shorter story instead of empty slides. Also the small formatters the slides and the
 * summary image share.
 */

export const SLIDE_KINDS = [
  "intro",
  "xp",
  "level",
  "items",
  "months",
  "streak",
  "badges",
  "cards",
  "rank",
  "persona",
  "player",
  "outro",
] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];

/** Each slide's colours (`a` and `b` blobs over `bg`), so the background shifts slide to slide. */
export const PALETTES: Record<SlideKind, { bg: string; a: string; b: string; c: string }> = {
  intro: { bg: "#1b1035", a: "#7c3aed", b: "#f43f5e", c: "#f59e0b" },
  xp: { bg: "#06213a", a: "#0ea5e9", b: "#22d3ee", c: "#a3e635" },
  level: { bg: "#10261c", a: "#10b981", b: "#facc15", c: "#22d3ee" },
  items: { bg: "#2a1406", a: "#f97316", b: "#ef4444", c: "#fde047" },
  months: { bg: "#0c1a3d", a: "#6366f1", b: "#ec4899", c: "#38bdf8" },
  streak: { bg: "#2b0a0a", a: "#ef4444", b: "#f59e0b", c: "#fb7185" },
  badges: { bg: "#160d33", a: "#a855f7", b: "#38bdf8", c: "#facc15" },
  cards: { bg: "#08202a", a: "#14b8a6", b: "#8b5cf6", c: "#f472b6" },
  rank: { bg: "#1c1a06", a: "#eab308", b: "#84cc16", c: "#f97316" },
  persona: { bg: "#2a0b2c", a: "#d946ef", b: "#f43f5e", c: "#fbbf24" },
  player: { bg: "#231a03", a: "#f59e0b", b: "#fde047", c: "#fb923c" },
  outro: { bg: "#0f1730", a: "#3b82f6", b: "#a855f7", c: "#f43f5e" },
};

export function buildSlides(stats: WrappedStats): SlideKind[] {
  const anyQuarter = stats.quarters.some((q) => q.rank !== null);
  const show: Record<SlideKind, boolean> = {
    intro: true,
    xp: stats.xp.total > 0,
    level: stats.level.reached > 1,
    items: stats.work.items > 0,
    months: stats.months.some((m) => m.xp > 0),
    streak: stats.streak.days_active > 0,
    badges: stats.achievements.earned > 0,
    cards: stats.cards.packs_opened > 0 && stats.cards.best_pull !== null,
    rank: anyQuarter || stats.percentile !== null,
    persona: true,
    player: stats.player_of_year.winners.length > 0,
    outro: true,
  };
  return SLIDE_KINDS.filter((kind) => show[kind]);
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const monthName = (month: number | null) => (month ? (MONTHS[month - 1] ?? "") : "");
export const monthShort = (month: number) => monthName(month).slice(0, 3);
export const weekdayName = (day: number | null) => (day ? (WEEKDAYS[day - 1] ?? "") : "");
export const formatNumber = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "0");
export const percent = (share: number | null) =>
  share === null || !Number.isFinite(share) ? "–" : `${Math.round(share * 100)}%`;

/** `2026-03-03` as `3 March`. */
export function dayLabel(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${monthName(m ?? null)}`;
}

/** The figures the outro card and the PNG print, best first, at most `limit`. */
export function topStats(stats: WrappedStats, limit = 6): { label: string; value: string }[] {
  const rows: { label: string; value: string; show: boolean }[] = [
    { label: "Level XP", value: formatNumber(stats.xp.total), show: stats.xp.total > 0 },
    { label: "Items finished", value: formatNumber(stats.work.items), show: stats.work.items > 0 },
    { label: "Longest streak", value: `${stats.streak.longest} days`, show: stats.streak.longest > 0 },
    {
      label: "This year",
      value: stats.percentile ? `Top ${stats.percentile.top}%` : "",
      show: stats.percentile !== null,
    },
    { label: "Busiest month", value: monthName(stats.work.busiest_month), show: stats.work.busiest_month !== null },
    { label: "Badges", value: formatNumber(stats.achievements.earned), show: stats.achievements.earned > 0 },
    { label: "On time", value: percent(stats.work.on_time_rate), show: stats.work.on_time_rate !== null },
    { label: "Packs opened", value: formatNumber(stats.cards.packs_opened), show: stats.cards.packs_opened > 0 },
    { label: "Games won", value: formatNumber(stats.games.won), show: stats.games.won > 0 },
    { label: "Days active", value: formatNumber(stats.streak.days_active), show: stats.streak.days_active > 0 },
  ];
  const shown = rows
    .filter((row) => row.show)
    .slice(0, limit)
    .map(({ label, value }) => ({ label, value }));
  return shown.length > 0 ? shown : [{ label: "Level", value: String(stats.level.reached) }];
}
