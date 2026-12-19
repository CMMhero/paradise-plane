import type { HomeFeed, KanbanData, KanbanMoveRequest } from "@plaza/contracts";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, test } from "vite-plus/test";
import { ApiError } from "../features/common/http";
import { HOME_FEED_KEY } from "./home-api";
import { moveCardIn, moveErrorText, moveKanbanCard } from "./kanban-move";

const card = (ref: string) => ({
  id: `id-${ref}`,
  ref,
  name: `Item ${ref}`,
  priority: null,
  project_name: null,
  target_date: null,
});

const board = (): KanbanData => ({
  columns: [
    { group: "backlog", total: 1, items: [card("PP-1")] },
    { group: "unstarted", total: 0, items: [] },
    { group: "started", total: 2, items: [card("PP-2"), card("PP-3")] },
    { group: "completed", total: 1, items: [{ ...card("PP-9"), id: null }] },
  ],
});

const refs = (data: KanbanData, group: string) => data.columns.find((c) => c.group === group)!.items.map((i) => i.ref);
const totals = (data: KanbanData) => data.columns.map((c) => c.total);

describe("moveCardIn", () => {
  test("takes the card out of its column and puts it first in the target, keeping totals right", () => {
    const moved = moveCardIn(board(), "PP-3", "backlog")!;
    expect(refs(moved.data, "backlog")).toEqual(["PP-3", "PP-1"]);
    expect(refs(moved.data, "started")).toEqual(["PP-2"]);
    expect(totals(moved.data)).toEqual([2, 0, 1, 1]);
    expect([moved.from, moved.index]).toEqual(["started", 1]);
  });

  test("Done joins this week's column and Cancelled just removes the card", () => {
    expect(refs(moveCardIn(board(), "PP-2", "completed")!.data, "completed")).toEqual(["PP-2", "PP-9"]);
    const cancelled = moveCardIn(board(), "PP-2", "cancelled")!.data;
    expect(cancelled.columns.flatMap((c) => c.items.map((i) => i.ref))).not.toContain("PP-2");
    expect(totals(cancelled)).toEqual([1, 0, 1, 1]);
  });

  test("a card already in the column, or not on the board, is no move", () => {
    expect(moveCardIn(board(), "PP-2", "started")).toBeNull();
    expect(moveCardIn(board(), "PP-404", "started")).toBeNull();
  });

  test("putting a card back at its old index restores the column", () => {
    const moved = moveCardIn(board(), "PP-2", "unstarted")!;
    expect(moveCardIn(moved.data, "PP-2", moved.from, moved.index)!.data).toEqual(board());
  });
});

describe("moveKanbanCard", () => {
  const feed = (): HomeFeed => ({
    board: {
      tiles: [
        { id: "k1", widget: "kanban", x: 0, y: 0, w: 4, h: 2, options: {} },
        { id: "k2", widget: "kanban", x: 0, y: 2, w: 4, h: 2, options: {} },
        { id: "c", widget: "clock", x: 0, y: 4, w: 2, h: 1, options: {} },
      ],
    },
    version: 1,
    generated_at: "2026-12-19T03:00:00.000Z",
    tiles: {
      k1: { status: "ok", as_of: "2026-12-19T03:00:00.000Z", stale: false, data: board() },
      k2: { status: "unavailable", reason: "off" },
    },
  });
  const clientWith = () => {
    const client = new QueryClient();
    client.setQueryData(HOME_FEED_KEY, feed());
    return client;
  };
  const kanbanNow = (client: QueryClient) => {
    const entry = client.getQueryData<HomeFeed>(HOME_FEED_KEY)!.tiles["k1"]!;
    if (entry.status !== "ok") throw new Error("no data");
    return entry.data as KanbanData;
  };
  const target = { id: "id-PP-2", ref: "PP-2" };

  test("moves the card on the board before Space answers, then asks Space once", async () => {
    const client = clientWith();
    const posted: unknown[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const pending = moveKanbanCard(client, target, "unstarted", async (request) => {
      posted.push(request);
      await gate;
      return { id: request.issue_id, state_group: request.state_group, state_name: "Todo" };
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(refs(kanbanNow(client), "unstarted")).toEqual(["PP-2"]);
    expect(refs(kanbanNow(client), "started")).toEqual(["PP-3"]);
    release();
    expect(await pending).toEqual({ ok: true });
    expect(posted).toEqual([{ issue_id: "id-PP-2", state_group: "unstarted" }]);
    expect(refs(kanbanNow(client), "unstarted")).toEqual(["PP-2"]);
  });

  test.each([
    [new ApiError(403, "forbidden"), "You can't move this item."],
    [new ApiError(409, "approval_required"), "This move needs approval in Space."],
    [new ApiError(409, "no_state"), "Its project has no such state."],
    [new ApiError(404, "not_found"), "That item is gone."],
    [new ApiError(429, "rate_limited"), "Too many moves. Wait a moment."],
    [new Error("offline"), "Couldn't move it. Try again."],
  ])("a refusal puts the card back where it was and says why", async (error, message) => {
    const client = clientWith();
    const outcome = await moveKanbanCard(client, target, "backlog", async () => {
      throw error;
    });
    expect(outcome).toEqual({ ok: false, message });
    expect(moveErrorText(error)).toBe(message);
    expect(kanbanNow(client)).toEqual(board());
  });

  test("moving the same card twice to the same column asks the server twice and ends in one place", async () => {
    const client = clientWith();
    let calls = 0;
    const post = async (request: KanbanMoveRequest) => {
      calls += 1;
      return { id: request.issue_id, state_group: request.state_group, state_name: "Todo" };
    };
    await moveKanbanCard(client, target, "unstarted", post);
    await moveKanbanCard(client, target, "unstarted", post);
    expect(refs(kanbanNow(client), "unstarted")).toEqual(["PP-2"]);
    expect(calls).toBe(2);
  });
});
