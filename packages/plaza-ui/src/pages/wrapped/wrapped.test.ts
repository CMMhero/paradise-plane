import { WrappedStats, type WrappedStats as Stats } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { buildSlides, topStats } from "./slides";
import { initialStory, pressIntent, storyReducer } from "./story-state";

const empty: Stats = {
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
};

const full: Stats = {
  ...empty,
  xp: { total: 2400, work: 2000, achievements: 250, games: 150 },
  level: { start: 1, reached: 14, progress: 0.3, previous_year: 9 },
  months: empty.months.map((m) => ({ ...m, xp: m.month * 10, items: m.month })),
  work: { ...empty.work, items: 78, busiest_month: 12, busiest_weekday: 2, on_time_rate: 0.75, rated: 40 },
  streak: { longest: 12, days_active: 140 },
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

describe("slides", () => {
  test("the fixtures are valid payloads", () => {
    expect(WrappedStats.parse(empty)).toBeTruthy();
    expect(WrappedStats.parse(full)).toBeTruthy();
  });

  test("a person with no data gets a short story, never empty slides", () => {
    expect(buildSlides(empty)).toEqual(["intro", "persona", "outro"]);
    expect(topStats(empty)).toEqual([{ label: "Level", value: "1" }]);
  });

  test("a full year gets every slide, Player of the Year included", () => {
    expect(buildSlides(full)).toEqual([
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
    ]);
    const stats = topStats(full);
    expect(stats).toHaveLength(6);
    expect(stats[0]).toEqual({ label: "Level XP", value: "2,400" });
    expect(stats.find((s) => s.label === "This year")?.value).toBe("Top 8%");
  });
});

describe("story navigation", () => {
  test("next, prev and go stay in bounds; reaching the last slide marks it finished", () => {
    let s = initialStory(3);
    expect(s.finished).toBe(false);
    s = storyReducer(s, { type: "prev" });
    expect(s.index).toBe(0);
    s = storyReducer(storyReducer(s, { type: "next" }), { type: "next" });
    expect(s).toMatchObject({ index: 2, finished: true });
    s = storyReducer(s, { type: "next" });
    expect(s.index).toBe(2);
    s = storyReducer(s, { type: "replay" });
    expect(s).toMatchObject({ index: 0, finished: true, replays: 1 });
  });

  test("taps: left third back, the rest forward; holds and drags do nothing; swipes go their way", () => {
    const tap = { dx: 0, dy: 0, ms: 80, width: 300 };
    expect(pressIntent({ ...tap, x: 40 })).toBe("prev");
    expect(pressIntent({ ...tap, x: 200 })).toBe("next");
    expect(pressIntent({ ...tap, x: 200, ms: 600 })).toBe("none");
    expect(pressIntent({ ...tap, x: 200, dx: -80 })).toBe("next");
    expect(pressIntent({ ...tap, x: 200, dx: 80 })).toBe("prev");
    expect(pressIntent({ ...tap, x: 200, dy: 140 })).toBe("close");
  });
});
