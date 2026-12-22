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
  "org",
  "work",
  "bookends",
  "approvals",
  "rhythm",
  "items",
  "months",
  "streak",
  "badges",
  "cards",
  "plaza",
  "rank",
  "persona",
  "player",
  "all",
  "outro",
] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];

/** Each slide's colours (`a` and `b` blobs over `bg`), so the background shifts slide to slide. */
export const PALETTES: Record<SlideKind, { bg: string; a: string; b: string; c: string }> = {
  intro: { bg: "#1b1035", a: "#7c3aed", b: "#f43f5e", c: "#f59e0b" },
  xp: { bg: "#06213a", a: "#0ea5e9", b: "#22d3ee", c: "#a3e635" },
  level: { bg: "#10261c", a: "#10b981", b: "#facc15", c: "#22d3ee" },
  org: { bg: "#0b1f2e", a: "#06b6d4", b: "#6366f1", c: "#a3e635" },
  work: { bg: "#13230f", a: "#22c55e", b: "#0ea5e9", c: "#facc15" },
  bookends: { bg: "#21150a", a: "#f59e0b", b: "#14b8a6", c: "#f472b6" },
  approvals: { bg: "#1a1230", a: "#8b5cf6", b: "#22c55e", c: "#f43f5e" },
  rhythm: { bg: "#06232a", a: "#14b8a6", b: "#3b82f6", c: "#fde047" },
  plaza: { bg: "#1b0f2f", a: "#d946ef", b: "#22d3ee", c: "#f59e0b" },
  all: { bg: "#101a2b", a: "#38bdf8", b: "#a78bfa", c: "#34d399" },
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

/** Whether the lobby, focus, photo, collection or game figures give the Plaza slide anything to say. */
export function hasPlazaLife(stats: WrappedStats): boolean {
  const { lobby, focus, photos, cards, games } = stats;
  return (
    lobby.days_active > 0 ||
    lobby.rooms > 0 ||
    lobby.golf_rounds > 0 ||
    lobby.emotes_tried > 0 ||
    lobby.all_time.lobby_minutes > 0 ||
    focus.blocks > 0 ||
    photos.taken > 0 ||
    cards.owned_unique > 0 ||
    games.played > 0
  );
}

export function buildSlides(stats: WrappedStats): SlideKind[] {
  const anyQuarter = stats.quarters.some((q) => q.rank !== null);
  const work = stats.space_work;
  const show: Record<SlideKind, boolean> = {
    intro: true,
    xp: stats.xp.total > 0,
    level: stats.level.reached > 1,
    org: work !== null && (work.organization.division !== null || work.organization.departments.length > 0),
    work: work !== null && work.items.created + work.items.assigned + work.items.completed > 0,
    bookends: work !== null && (work.items.first_created !== null || work.items.fastest !== null),
    approvals: work !== null && work.approvals.requested.total + work.approvals.decided.total > 0,
    rhythm: work !== null && work.rhythm.active_days > 0,
    items: stats.work.items > 0,
    months: stats.months.some((m) => m.xp > 0),
    streak: stats.streak.days_active > 0,
    badges: stats.achievements.earned > 0,
    cards: stats.cards.packs_opened > 0 && stats.cards.best_pull !== null,
    plaza: hasPlazaLife(stats),
    rank: anyQuarter || stats.percentile !== null,
    persona: true,
    player: stats.player_of_year.winners.length > 0,
    all: statSections(stats).some((section) => section.rows.length > 0),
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

/** `31 h`, `3 days`, `42 min`: a duration in seconds, in the biggest sensible unit. */
export function durationLabel(seconds: number): string {
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min`;
  if (seconds < 48 * 3600) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86400)} days`;
}

/** `2 h 1 min` from minutes. */
export function minutesLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export type StatRow = { label: string; value: string };
export type StatSection = { title: string; rows: StatRow[] };

/**
 * The "all stats" page: every figure worth a tile, in two sections (work from Space, then the
 * Plaza), zero or missing ones left out. Pure, so the page and its tests share it.
 */
export function statSections(stats: WrappedStats): StatSection[] {
  const work = stats.space_work;
  const row = (label: string, value: string, show: boolean): StatRow[] => (show ? [{ label, value }] : []);
  const division = work?.organization.division;
  const department = work?.organization.departments[0];
  const workRows: StatRow[] = work
    ? [
        ...row("Division", division?.nama ?? "", Boolean(division)),
        ...row("Department", department?.nama ?? "", Boolean(department)),
        ...row(
          "Rank in department",
          department?.rank ? `#${department.rank} of ${department.of}` : "",
          Boolean(department?.rank),
        ),
        ...row("Items created", formatNumber(work.items.created), work.items.created > 0),
        ...row("Items assigned", formatNumber(work.items.assigned), work.items.assigned > 0),
        ...row("Items completed", formatNumber(work.items.completed), work.items.completed > 0),
        ...row("On time", percent(work.items.on_time.rate), work.items.on_time.rate !== null),
        ...row("Approvals asked", formatNumber(work.approvals.requested.total), work.approvals.requested.total > 0),
        ...row("Approvals given", formatNumber(work.approvals.decided.total), work.approvals.decided.total > 0),
        ...row("Comments", formatNumber(work.comments), work.comments > 0),
        ...row("Projects", formatNumber(work.items.projects.count), work.items.projects.count > 0),
        ...row("Days active", formatNumber(work.rhythm.active_days), work.rhythm.active_days > 0),
        ...row("Work streak", `${work.rhythm.longest_streak} days`, work.rhythm.longest_streak > 0),
        ...row("Busiest day", weekdayName(work.rhythm.busiest_weekday), work.rhythm.busiest_weekday !== null),
        ...row("Time logged", minutesLabel(work.worklog.minutes), work.worklog.minutes > 0),
      ]
    : [];
  const { lobby, cards } = stats;
  const plazaRows: StatRow[] = [
    ...row("Level XP", formatNumber(stats.xp.total), stats.xp.total > 0),
    ...row("Task XP", formatNumber(stats.xp.work), stats.xp.work > 0),
    ...row(
      "Plaza XP",
      formatNumber(stats.xp.achievements + stats.xp.games),
      stats.xp.achievements + stats.xp.games > 0,
    ),
    ...row("Level reached", String(stats.level.reached), stats.level.reached > 1),
    ...row("Best streak", `${stats.streak.longest} days`, stats.streak.longest > 0),
    ...row("Achievements", formatNumber(stats.achievements.earned), stats.achievements.earned > 0),
    ...row("Cards held", `${cards.owned_unique}/${cards.series_size}`, cards.owned_unique > 0 && cards.series_size > 0),
    ...row("Packs opened", formatNumber(cards.packs_opened), cards.packs_opened > 0),
    ...row("Games won", formatNumber(stats.games.won), stats.games.won > 0),
    ...row("Lobby days", formatNumber(lobby.days_active), lobby.days_active > 0),
    ...row("Rooms found", formatNumber(lobby.rooms), lobby.rooms > 0),
    ...row("Focus blocks", formatNumber(stats.focus.blocks), stats.focus.blocks > 0),
    ...row("Photos", formatNumber(stats.photos.taken), stats.photos.taken > 0),
    ...row("Golf rounds", formatNumber(lobby.golf_rounds), lobby.golf_rounds > 0),
    ...row("Top", stats.percentile ? `${stats.percentile.top}%` : "", stats.percentile !== null),
  ];
  return [
    { title: "Work", rows: workRows.slice(0, 9) },
    { title: "Plaza", rows: plazaRows.slice(0, 9) },
  ];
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
    { label: "Achievements", value: formatNumber(stats.achievements.earned), show: stats.achievements.earned > 0 },
    { label: "On time", value: percent(stats.work.on_time_rate), show: stats.work.on_time_rate !== null },
    { label: "Packs opened", value: formatNumber(stats.cards.packs_opened), show: stats.cards.packs_opened > 0 },
    { label: "Games won", value: formatNumber(stats.games.won), show: stats.games.won > 0 },
    { label: "Days active", value: formatNumber(stats.streak.days_active), show: stats.streak.days_active > 0 },
    {
      label: "Items completed",
      value: formatNumber(stats.space_work?.items.completed ?? 0),
      show: (stats.space_work?.items.completed ?? 0) > 0,
    },
    { label: "Focus blocks", value: formatNumber(stats.focus.blocks), show: stats.focus.blocks > 0 },
  ];
  const shown = rows
    .filter((row) => row.show)
    .slice(0, limit)
    .map(({ label, value }) => ({ label, value }));
  return shown.length > 0 ? shown : [{ label: "Level", value: String(stats.level.reached) }];
}
