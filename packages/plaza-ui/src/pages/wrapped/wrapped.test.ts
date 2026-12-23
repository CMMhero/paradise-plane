import { WrappedStats } from "@plaza/contracts";
import { empty, full, withLife, workYear } from "./wrapped-fixtures";
import { describe, expect, test } from "vite-plus/test";
import { buildSlides, durationLabel, minutesLabel, statSections, topStats } from "./slides";
import { initialStory, pressIntent, storyReducer } from "./story-state";

describe("slides", () => {
  test("the fixtures are valid payloads", () => {
    expect(WrappedStats.parse(empty)).toBeTruthy();
    expect(WrappedStats.parse(full)).toBeTruthy();
  });

  test("a person with no data gets a short story, never empty slides", () => {
    expect(buildSlides(empty)).toEqual(["intro", "persona", "outro"]);
    expect(topStats(empty)).toEqual([{ label: "Level", value: "1" }]);
  });

  test("a full year gets every slide", () => {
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
      "all",
      "outro",
    ]);
    // A snapshot saved before 2.45 may hold the year's #1: still no slide about them.
    const older = {
      ...full,
      player_of_year: { is_winner: true, winners: [{ sub: "u-2", name: "Bo", avatar_url: null, xp: 3000 }] },
    };
    expect(buildSlides(older)).toEqual(buildSlides(full));
    const stats = topStats(full);
    expect(stats).toHaveLength(6);
    expect(stats[0]).toEqual({ label: "Level XP", value: "2,400" });
    expect(stats.find((s) => s.label === "This year")?.value).toBe("Top 8%");
  });
});

describe("work and Plaza slides", () => {
  test("with Space's work and some Plaza life the story gets every new slide, in story order", () => {
    expect(buildSlides(withLife)).toEqual([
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
      "all",
      "outro",
    ]);
  });

  test("if Space was unreachable (no work) the work slides are skipped, never broken", () => {
    const slides = buildSlides({ ...withLife, space_work: null });
    for (const kind of ["org", "work", "bookends", "approvals", "rhythm"] as const) expect(slides).not.toContain(kind);
    expect(slides).toContain("plaza");
    expect(slides).toContain("outro");
  });

  test("work slides only appear when their figures exist", () => {
    const quiet = {
      ...workYear,
      organization: { level: null, division: null, departments: [] },
      items: { ...workYear.items, created: 0, assigned: 0, completed: 0, first_created: null, fastest: null },
      approvals: {
        requested: { total: 0, approved: 0, rejected: 0, pending: 0 },
        decided: { total: 0, approved: 0, rejected: 0, avg_hours: null },
      },
      rhythm: { ...workYear.rhythm, active_days: 0 },
    };
    const slides = buildSlides({ ...full, space_work: quiet });
    for (const kind of ["org", "work", "bookends", "approvals", "rhythm"] as const) expect(slides).not.toContain(kind);
  });

  test("the all stats page lists work then Plaza, leaves zeros out and stays compact", () => {
    const [work, plaza] = statSections(withLife);
    expect(work!.title).toBe("Work");
    expect(work!.rows.map((r) => r.label)).toContain("Rank in department");
    expect(work!.rows.find((r) => r.label === "Division")?.value).toBe("Operations");
    expect(work!.rows.find((r) => r.label === "Items completed")?.value).toBe("24");
    expect(plaza!.rows.find((r) => r.label === "Plaza XP")?.value).toBe("400");
    expect(plaza!.rows.find((r) => r.label === "Task XP")?.value).toBe("2,000");
    expect(plaza!.rows.every((r) => r.value !== "0" && r.value !== "")).toBe(true);
    expect(work!.rows.length).toBeLessThanOrEqual(9);
    expect(plaza!.rows.length).toBeLessThanOrEqual(9);
    expect(statSections(empty).every((section) => section.rows.length === 0)).toBe(true);
  });

  test("durations read naturally", () => {
    expect(durationLabel(30)).toBe("1 min");
    expect(durationLabel(3600)).toBe("1 h");
    expect(durationLabel(5 * 86400)).toBe("5 days");
    expect(minutesLabel(121)).toBe("2 h 1 min");
    expect(minutesLabel(45)).toBe("45 min");
  });

  test("a frozen snapshot from before 2.41 parses and tells the old story", () => {
    expect(empty.space_work).toBeNull();
    expect(empty.focus).toEqual({ blocks: 0, minutes: 0 });
    expect(buildSlides({ ...full, space_work: null })).not.toContain("work");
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
