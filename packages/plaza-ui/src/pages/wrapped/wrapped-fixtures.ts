import { WrappedStats, type WrappedStats as Stats } from "@plaza/contracts";

/** Fixtures shared by the wrapped tests. */
/** The shape saved before 2.41: parsing it also proves old snapshots still load, with defaults. */
export const empty: Stats = WrappedStats.parse({
  v: 1,
  year: 2026,
  generated_at: "2026-12-21T03:00:00.000Z",
  person: { sub: "u-1", name: "Ana Wulandari", avatar_url: null },
  xp: { total: 0, work: 0, achievements: 0, games: 0 },
  level: { start: 1, reached: 1, progress: 0, previous_year: null },
  months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, xp: 0, items: 0 })),
  work: {
    items: 0,
    heaviest: null,
    busiest_month: null,
    busiest_weekday: null,
    best_day: null,
    on_time_rate: null,
    rated: 0,
    by_weight: { xs: 0, s: 0, m: 0, l: 0, xl: 0 },
    night_items: 0,
    early_items: 0,
  },
  streak: { longest: 0, days_active: 0 },
  quarters: [{ season: "2026-Q4", rank: null, of: 3, flange_class: 150, season_xp: 0 }],
  achievements: { earned: 0, badges: [], rarest: null, first: null, last: null },
  cards: { packs_opened: 0, cards_pulled: 0, new_cards: 0, best_pull: null, completion: 0, trophies: [] },
  games: { won: 0, played: 0 },
  lobby: { rooms: 0, people_met: 0 },
  percentile: null,
  persona: "fresh-start",
  player_of_year: { is_winner: false, winners: [] },
});

export const full: Stats = {
  ...empty,
  xp: { total: 2400, work: 2000, achievements: 250, games: 150 },
  level: { start: 1, reached: 14, progress: 0.3, previous_year: 9 },
  months: empty.months.map((m) => ({ ...m, xp: m.month * 10, items: m.month })),
  work: { ...empty.work, items: 78, busiest_month: 12, busiest_weekday: 2, on_time_rate: 0.75, rated: 40 },
  streak: { longest: 12, days_active: 140, current: 4 },
  quarters: [{ season: "2026-Q1", rank: 3, of: 40, flange_class: 600, season_xp: 500 }],
  achievements: { ...empty.achievements, earned: 9 },
  cards: {
    ...empty.cards,
    packs_opened: 13,
    best_pull: { card_id: "S1-001", rarity: "epic", finish: "holo", serial: null },
  },
  percentile: { top: 8, of: 40 },
  persona: "steady-hand",
  player_of_year: { is_winner: false, winners: [{ sub: "u-2", name: "Bo", avatar_url: null, xp: 3000 }] },
};

export const workYear: NonNullable<Stats["space_work"]> = {
  year: 2026,
  user_sub: "u-1",
  organization: {
    level: "staff",
    division: {
      id: "d1",
      kode: "OPS",
      nama: "Operations",
      emoji: "🛠️",
      completed_items: 120,
      my_completed: 14,
      share: 0.1167,
      rank: 3,
      of: 9,
    },
    departments: [
      {
        id: "p1",
        nama: "Maintenance",
        level: "staff",
        project_id: "pr1",
        completed_items: 60,
        my_completed: 14,
        share: 0.2333,
        rank: 2,
        of: 5,
      },
    ],
  },
  items: {
    created: 22,
    assigned: 31,
    completed: 24,
    by_state_group: { backlog: 1, unstarted: 3, started: 2, completed: 24, cancelled: 1 },
    first_created: { ref: "PMP-3", name: "First", at: "2026-01-05T03:00:00+00:00" },
    last_created: { ref: "PMP-90", name: "Last", at: "2026-12-15T03:00:00+00:00" },
    fastest: { ref: "PMP-7", name: "Quick", seconds: 3600, completed_at: "2026-02-01T03:00:00+00:00" },
    longest: { ref: "PMP-11", name: "Slow", seconds: 5_184_000, completed_at: "2026-06-01T03:00:00+00:00" },
    on_time: { rated: 20, on_time: 17, rate: 0.85 },
    projects: { count: 3, top: [{ id: "pr1", name: "Pump Board", items: 18 }] },
  },
  approvals: {
    requested: { total: 9, approved: 7, rejected: 1, pending: 1 },
    decided: { total: 4, approved: 3, rejected: 1, avg_hours: 3.2 },
  },
  comments: 48,
  worklog: { entries: 12, minutes: 480 },
  rhythm: {
    active_days: 96,
    longest_streak: 11,
    busiest_weekday: 3,
    busiest_month: 5,
    by_month: Array.from({ length: 12 }, () => 1),
    by_weekday: [4, 5, 9, 3, 2, 0, 0],
  },
};
export const withLife: Stats = {
  ...full,
  space_work: workYear,
  lobby: { ...full.lobby, rooms: 6, days_active: 20, golf_rounds: 3 },
  focus: { blocks: 12, minutes: 300 },
};
