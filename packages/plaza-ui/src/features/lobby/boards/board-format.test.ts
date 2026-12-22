import { describe, expect, test } from "vite-plus/test";
import {
  agoLabel,
  dueLabel,
  dueStatus,
  fitText,
  focusFace,
  groupProjects,
  leaderRows,
  officeToday,
  paperAt,
  snippet,
  sortByDue,
  titleProblem,
  urgentCount,
  wikiChildren,
  wikiQuery,
  wikiTrail,
  wrapText,
} from "./board-format";

/** One unit per character, so widths are easy to reason about. */
const measure = (text: string) => text.length;

describe("due dates", () => {
  const today = "2026-12-20";

  test("status by days left", () => {
    expect(dueStatus(null, today)).toBe("none");
    expect(dueStatus("2026-12-18", today)).toBe("overdue");
    expect(dueStatus("2026-12-20", today)).toBe("today");
    expect(dueStatus("2026-12-23", today)).toBe("soon");
    expect(dueStatus("2026-12-24", today)).toBe("later");
  });

  test("labels", () => {
    expect(dueLabel(null, today)).toBe("");
    expect(dueLabel("2026-12-17", today)).toBe("3 days late");
    expect(dueLabel("2026-12-19", today)).toBe("1 day late");
    expect(dueLabel("2026-12-20", today)).toBe("Due today");
    expect(dueLabel("2026-12-21", today)).toBe("Due tomorrow");
    expect(dueLabel("2026-12-24", today)).toBe("Due 24 Dec");
    expect(dueLabel("2027-01-02", today)).toBe("Due 2 Jan");
  });

  test("sorting puts the oldest due first and undated last, keeping order for ties", () => {
    const items = [
      { id: "a", targetDate: null },
      { id: "b", targetDate: "2026-12-25" },
      { id: "c", targetDate: "2026-12-01" },
      { id: "d", targetDate: "2026-12-25" },
      { id: "e", targetDate: null },
    ];
    expect(sortByDue(items).map((item) => item.id)).toEqual(["c", "b", "d", "a", "e"]);
    expect(items[0]!.id).toBe("a");
  });

  test("urgent counts late and due-today items", () => {
    expect(
      urgentCount(
        [{ targetDate: "2026-12-01" }, { targetDate: today }, { targetDate: "2026-12-21" }, { targetDate: null }],
        today,
      ),
    ).toBe(2);
  });

  test("today is the office's day, not UTC's", () => {
    // 20:00 UTC on the 19th is already the 20th in Jakarta.
    expect(officeToday(new Date("2026-12-19T20:00:00Z"))).toBe("2026-12-20");
  });
});

describe("text fitting", () => {
  test("fitText keeps text that fits and cuts with an ellipsis", () => {
    expect(fitText("Short", 10, measure)).toBe("Short");
    expect(fitText("A much longer line", 8, measure)).toBe("A much…");
    expect(fitText("Anything", 1, measure)).toBe("…");
  });

  test("wrapText breaks by words and ellipsises the last line when cut", () => {
    expect(wrapText("one two three four", 9, 3, measure)).toEqual(["one two", "three", "four"]);
    const cut = wrapText("one two three four five six", 9, 2, measure);
    expect(cut).toHaveLength(2);
    expect(cut[1]!.endsWith("…")).toBe(true);
    expect(wrapText("   ", 9, 2, measure)).toEqual([]);
    // A single word too long for the line is cut rather than overflowing.
    expect(wrapText("Supercalifragilistic", 8, 1, measure)[0]!.length).toBeLessThanOrEqual(8);
  });

  test("snippet collapses whitespace and cuts", () => {
    expect(snippet("  hello \n\n world ")).toBe("hello world");
    expect(snippet("abcdefghij", 5)).toBe("abcd…");
  });

  test("papers cycle, negative indexes included", () => {
    expect(paperAt(0)).toBe(paperAt(6));
    expect(paperAt(-1)).toBe(paperAt(5));
  });
});

describe("focus face", () => {
  const base = { server_time: "2026-12-20T03:00:00.000Z" };
  const timer = {
    phase: "focus" as const,
    status: "running" as const,
    planned_s: 1500,
    remaining_s: 1500,
    ends_at: "2026-12-20T03:25:00.000Z",
    started_at: "2026-12-20T03:00:00.000Z",
    item: null,
  };

  test("no timer, nothing to show", () => {
    expect(focusFace(null, 0)).toBeNull();
    expect(focusFace({ ...base, timer: null }, 0)).toBeNull();
  });

  test("counts down to ends_at on the server's clock", () => {
    // The device clock runs 10 minutes fast: fetched at what it thinks is 03:10.
    const fetchedAt = Date.parse("2026-12-20T03:10:00Z");
    const face = focusFace({ ...base, timer }, fetchedAt + 60_000, fetchedAt);
    expect(face).toEqual({ label: "Focus", time: "24:00", running: true, phase: "focus" });
  });

  test("a paused timer shows its frozen time", () => {
    const face = focusFace(
      { ...base, timer: { ...timer, status: "paused", ends_at: null, remaining_s: 61, phase: "break" } },
      0,
    );
    expect(face).toEqual({ label: "Break paused", time: "01:01", running: false, phase: "break" });
  });
});

describe("leaderboard rows", () => {
  const person = (rank: number | null, name: string, xp: number, isMe = false) => ({
    rank,
    sub: name,
    name,
    avatar_url: null,
    division: null,
    xp,
    on_time_rate: null,
    movement: { direction: "same" as const, by: 0 },
    is_me: isMe,
  });

  test("top ranked people, then you when you are not among them", () => {
    const me = person(7, "Ana", 40, true);
    const board = {
      entries: [person(1, "Budi", 300), person(null, "Nobody", 0), person(2, "Citra", 200), person(3, "Dewi", 100), me],
      me,
    };
    const rows = leaderRows(board, 3);
    expect(rows.top.map((row) => row.name)).toEqual(["Budi", "Citra", "Dewi"]);
    expect(rows.me).toEqual({ rank: 7, sub: "Ana", name: "Ana", xp: 40, isMe: true });
  });

  test("no separate row when you are in the top", () => {
    const me = person(1, "Ana", 300, true);
    expect(leaderRows({ entries: [me], me }, 3).me).toBeNull();
    expect(leaderRows(null)).toEqual({ top: [], me: null });
  });
});

describe("misc", () => {
  test("ago labels", () => {
    const now = Date.parse("2026-12-20T05:00:00Z");
    expect(agoLabel("2026-12-20T04:59:40Z", now)).toBe("Just now");
    expect(agoLabel("2026-12-20T04:30:00Z", now)).toBe("30m ago");
    expect(agoLabel("2026-12-20T01:00:00Z", now)).toBe("4h ago");
    expect(agoLabel("2026-12-19T02:00:00Z", now)).toBe("Yesterday");
    expect(agoLabel("2026-12-12T02:00:00Z", now)).toBe("12 Dec");
    expect(agoLabel("not a date", now)).toBe("");
  });

  test("projects group by department, A to Z, loose ones last", () => {
    const groups = groupProjects([
      { id: "1", name: "Zeta", department: "Warehouse" },
      { id: "2", name: "Loose", department: null },
      { id: "3", name: "Alpha", department: "Warehouse" },
      { id: "4", name: "Books", department: "Finance" },
    ]);
    expect(groups.map((g) => [g.department, g.projects.map((p) => p.name)])).toEqual([
      ["Finance", ["Books"]],
      ["Warehouse", ["Alpha", "Zeta"]],
      [null, ["Loose"]],
    ]);
  });

  test("wiki query waits for two characters", () => {
    expect(wikiQuery(" a ")).toBe("");
    expect(wikiQuery("  sop ")).toBe("sop");
  });

  test("wiki folders: children A to Z, and the trail down to a folder", () => {
    const folders = [
      { id: "wh", parentId: null, name: "Warehouse" },
      { id: "fin", parentId: null, name: "Finance" },
      { id: "sop", parentId: "wh", name: "SOP" },
      { id: "fork", parentId: "sop", name: "Forklift" },
      { id: "lost", parentId: "gone", name: "Orphan" },
      { id: "a", parentId: "b", name: "Loop A" },
      { id: "b", parentId: "a", name: "Loop B" },
    ];
    expect(wikiChildren(folders, null).map((f) => f.id)).toEqual(["fin", "wh"]);
    expect(wikiChildren(folders, "wh").map((f) => f.id)).toEqual(["sop"]);
    expect(wikiTrail(folders, "fork").map((f) => f.id)).toEqual(["wh", "sop", "fork"]);
    expect(wikiTrail(folders, null)).toEqual([]);
    expect(wikiTrail(folders, "lost").map((f) => f.id)).toEqual(["lost"]);
    expect(wikiTrail(folders, "a").map((f) => f.id)).toEqual(["b", "a"]);
  });

  test("title problems", () => {
    expect(titleProblem("  ")).toBe("Give it a title.");
    expect(titleProblem("x".repeat(256))).toMatch(/255/);
    expect(titleProblem("Fix the forklift")).toBeNull();
  });
});
