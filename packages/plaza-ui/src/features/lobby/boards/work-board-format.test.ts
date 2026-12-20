import { describe, expect, test } from "vite-plus/test";
import type { HostBoardItem, HostWikiPage, HostWorkState } from "../../../host-lobby-tools";
import {
  assigneeLabel,
  groupColumns,
  inColumn,
  patched,
  pushRecent,
  readRecent,
  stateColumns,
  targetState,
  withPriority,
} from "./work-board-format";

const card = (ref: string, extra: Partial<HostBoardItem> = {}): HostBoardItem => ({
  id: ref,
  ref,
  name: `Item ${ref}`,
  projectName: "Gudang",
  stateName: "Todo",
  stateGroup: "unstarted",
  priority: "none",
  targetDate: null,
  href: `/acme/browse/${ref}/`,
  projectId: "p-wh",
  stateId: "s-todo",
  assignees: [],
  editable: true,
  ...extra,
});

const STATES: HostWorkState[] = [
  { id: "s-back", name: "Backlog", group: "backlog", color: null },
  { id: "s-todo", name: "Todo", group: "unstarted", color: "#999" },
  { id: "s-doing", name: "Doing", group: "started", color: null },
  { id: "s-review", name: "Review", group: "started", color: null },
  { id: "s-done", name: "Done", group: "completed", color: null },
];

describe("work board columns", () => {
  test("by state group: open groups only unless done shows, soonest due first", () => {
    const items = [
      card("WH-1", { targetDate: "2026-12-30" }),
      card("WH-2", { targetDate: "2026-12-21" }),
      card("WH-3", { stateGroup: "completed", stateId: "s-done" }),
      card("WH-4", { stateGroup: null, stateId: null }),
    ];
    const open = groupColumns(items, false);
    expect(open.map((column) => column.label)).toEqual(["Backlog", "To do", "In progress"]);
    expect(open[1]!.items.map((item) => item.ref)).toEqual(["WH-2", "WH-1"]);
    // Without a known group an item still shows, in Backlog.
    expect(open[0]!.items.map((item) => item.ref)).toEqual(["WH-4"]);
    const all = groupColumns(items, true);
    expect(all.map((column) => column.id)).toEqual(["backlog", "unstarted", "started", "completed", "cancelled"]);
    expect(all[3]!.items.map((item) => item.ref)).toEqual(["WH-3"]);
  });

  test("by a project's states, in its order; an unknown state falls back to its group", () => {
    const columns = stateColumns(
      [
        card("WH-1", { stateId: "s-review", stateGroup: "started" }),
        card("WH-2", { stateId: "gone", stateGroup: "started" }),
      ],
      STATES,
      false,
    );
    expect(columns.map((column) => column.label)).toEqual(["Backlog", "Todo", "Doing", "Review"]);
    expect(columns[2]!.items.map((item) => item.ref)).toEqual(["WH-2"]);
    expect(columns[3]!.items.map((item) => item.ref)).toEqual(["WH-1"]);
    expect(columns[1]!.color).toBe("#999");
  });

  test("a move lands on the column's state, or the first of its group", () => {
    const [, todo, started] = groupColumns([], false);
    expect(targetState(started!, STATES)?.id).toBe("s-doing");
    expect(targetState(todo!, [])).toBeNull();
    const review = stateColumns([], STATES, false)[3]!;
    expect(targetState(review, STATES)?.id).toBe("s-review");
    expect(inColumn(card("WH-1"), todo!)).toBe(true);
    expect(inColumn(card("WH-1", { stateId: "s-doing", stateGroup: "started" }), review)).toBe(false);
  });

  test("an optimistic change keeps the rest of the item", () => {
    const moved = patched(card("WH-1"), { state: STATES[2] });
    expect(moved).toMatchObject({ stateId: "s-doing", stateName: "Doing", stateGroup: "started", priority: "none" });
    expect(patched(card("WH-1"), { priority: "high" })).toMatchObject({ priority: "high", stateId: "s-todo" });
  });

  test("priority filter and assignee names", () => {
    const items = [card("A", { priority: "high" }), card("B", { priority: null }), card("C")];
    expect(withPriority(items, "high").map((item) => item.ref)).toEqual(["A"]);
    expect(withPriority(items, "none").map((item) => item.ref)).toEqual(["B", "C"]);
    expect(withPriority(items, null)).toHaveLength(3);
    const people = (...names: string[]) => names.map((name, i) => ({ id: `${i}`, name }));
    expect(assigneeLabel({ assignees: [] })).toBe("");
    expect(assigneeLabel({ assignees: people("Ana", "Budi") })).toBe("Ana, Budi");
    expect(assigneeLabel({ assignees: people("Ana", "Budi", "Citra") })).toBe("Ana +2");
  });
});

describe("recently read wiki pages", () => {
  const page = (id: string, kind: HostWikiPage["kind"] = "page"): HostWikiPage => ({
    id,
    title: `Page ${id}`,
    trail: null,
    kind,
    href: `/acme/wiki/${id}`,
  });

  test("newest first, no duplicates, capped", () => {
    let list: HostWikiPage[] = [];
    for (const id of ["1", "2", "3", "2"]) list = pushRecent(list, page(id), 3);
    expect(list.map((p) => p.id)).toEqual(["2", "3", "1"]);
    // A material and a page may share an id.
    expect(pushRecent(list, page("2", "material"), 3).map((p) => `${p.kind}:${p.id}`)).toEqual([
      "material:2",
      "page:2",
      "page:3",
    ]);
  });

  test("storage junk is dropped", () => {
    expect(readRecent(null)).toEqual([]);
    expect(readRecent([page("1"), { id: 2 }, "x", { ...page("3"), kind: "video" }])).toEqual([page("1")]);
  });
});
