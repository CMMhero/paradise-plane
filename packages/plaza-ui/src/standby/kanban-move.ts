import {
  KANBAN_COLUMN_MAX,
  KanbanData,
  KanbanMoveResult,
  type HomeFeed,
  type KanbanMoveRequest,
  type MoveStateGroup,
} from "@plaza/contracts";
import type { QueryClient } from "@tanstack/react-query";
import { ApiError, apiJson } from "../features/common/http";
import { HOME_FEED_KEY } from "./home-api";

/** What the "Move to" menu offers, in column order. */
export const MOVE_TARGETS: readonly { group: MoveStateGroup; label: string }[] = [
  { group: "backlog", label: "Backlog" },
  { group: "unstarted", label: "To do" },
  { group: "started", label: "In progress" },
  { group: "completed", label: "Done" },
  { group: "cancelled", label: "Cancelled" },
];

/** The columns a card can be dropped on. "Done this week" is filled from finished work, so it takes no drops. */
export const DROP_GROUPS: readonly MoveStateGroup[] = ["backlog", "unstarted", "started"];

export const groupLabel = (group: MoveStateGroup) => MOVE_TARGETS.find((t) => t.group === group)!.label;

export type KanbanCard = { id: string; ref: string };

export type Moved = { data: KanbanData; from: MoveStateGroup; index: number };

/**
 * The board with the card `ref` taken out of its column and put at `index` of `to`. A card sent
 * to Done joins this week's column; Cancelled just takes it off the board. Null when the card isn't on the board or
 * already sits in `to`.
 */
export function moveCardIn(data: KanbanData, ref: string, to: MoveStateGroup, index = 0): Moved | null {
  const fromColumn = data.columns.find((column) => column.items.some((item) => item.ref === ref));
  if (!fromColumn || fromColumn.group === to) return null;
  const at = fromColumn.items.findIndex((item) => item.ref === ref);
  const card = fromColumn.items[at]!;
  return {
    from: fromColumn.group,
    index: at,
    data: {
      columns: data.columns.map((column) => {
        if (column.group === fromColumn.group)
          return { ...column, total: column.total - 1, items: column.items.filter((item) => item.ref !== ref) };
        if (column.group !== to) return column;
        const items = [...column.items];
        items.splice(index, 0, card);
        return { ...column, total: column.total + 1, items: items.slice(0, KANBAN_COLUMN_MAX) };
      }),
    },
  };
}

/** A short line for a refused move, for the toast. */
export function moveErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return "You can't move this item.";
    if (error.status === 404) return "That item is gone.";
    if (error.status === 409 && error.code === "approval_required") return "This move needs approval in Space.";
    if (error.status === 409 && error.code === "no_state") return "Its project has no such state.";
    if (error.status === 429) return "Too many moves. Wait a moment.";
  }
  return "Couldn't move it. Try again.";
}

export const postKanbanMove = (request: KanbanMoveRequest) =>
  apiJson(KanbanMoveResult, "/boards/kanban/move", { method: "POST", body: request });

type Post = typeof postKanbanMove;

/** Applies `change` to every kanban tile's data in the cached Home feed, and returns what it replaced per tile. */
function updateTiles<T>(
  client: QueryClient,
  change: (tileId: string, data: KanbanData) => { data: KanbanData; note: T } | null,
) {
  const notes = new Map<string, T>();
  client.setQueryData<HomeFeed>(HOME_FEED_KEY, (feed) => {
    if (!feed) return feed;
    const tiles = { ...feed.tiles };
    for (const tile of feed.board.tiles) {
      const entry = tiles[tile.id];
      if (tile.widget !== "kanban" || entry?.status !== "ok") continue;
      const parsed = KanbanData.safeParse(entry.data);
      if (!parsed.success) continue;
      const changed = change(tile.id, parsed.data);
      if (!changed) continue;
      tiles[tile.id] = { ...entry, data: changed.data };
      notes.set(tile.id, changed.note);
    }
    return { ...feed, tiles };
  });
  return notes;
}

export type MoveOutcome = { ok: true } | { ok: false; message: string };

/**
 * Moves a card now and tells Space. The board changes at once; if Space refuses (or can't be
 * reached) the card goes back to its old place in its old column and the outcome carries the line
 * to show. Either way the feed is fetched again afterwards, so the board ends up as Space has it.
 */
export async function moveKanbanCard(
  client: QueryClient,
  card: KanbanCard,
  to: MoveStateGroup,
  post: Post = postKanbanMove,
): Promise<MoveOutcome> {
  await client.cancelQueries({ queryKey: HOME_FEED_KEY });
  const before = updateTiles(client, (_id, data) => {
    const moved = moveCardIn(data, card.ref, to);
    return moved ? { data: moved.data, note: { from: moved.from, index: moved.index } } : null;
  });
  try {
    await post({ issue_id: card.id, state_group: to });
    return { ok: true };
  } catch (error) {
    updateTiles(client, (id, data) => {
      const back = before.get(id);
      const restored = back ? moveCardIn(data, card.ref, back.from, back.index) : null;
      return restored ? { data: restored.data, note: null } : null;
    });
    return { ok: false, message: moveErrorText(error) };
  } finally {
    void client.invalidateQueries({ queryKey: HOME_FEED_KEY });
  }
}
