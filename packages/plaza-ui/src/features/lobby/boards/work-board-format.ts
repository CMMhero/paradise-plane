import type {
  HostBoardItem,
  HostPriority,
  HostStateGroup,
  HostWikiPage,
  HostWorkState,
} from "../../../host-lobby-tools";
import { sortByDue, STATE_LABEL } from "./board-format";

/**
 * The pure parts of the lobby's Work board (work-board.tsx) and the wiki reader's recent pages:
 * which columns the board shows, which cards go in each, and where a move lands.
 */

export const STATE_GROUPS: readonly HostStateGroup[] = ["backlog", "unstarted", "started", "completed", "cancelled"];
const CLOSED: ReadonlySet<HostStateGroup> = new Set(["completed", "cancelled"]);

export const PRIORITY_LABEL: Record<HostPriority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
  none: "No priority",
};

export const PRIORITY_CHIP: Record<HostPriority, string> = {
  urgent: "bg-danger-primary/10 text-danger-primary",
  high: "bg-warning-primary/15 text-warning-primary",
  medium: "bg-accent-primary/10 text-accent-primary",
  low: "bg-layer-2 text-secondary",
  none: "bg-layer-2 text-tertiary",
};

/** One column: a state group, or one of a project's states (`stateId`). */
export type BoardColumn = {
  id: string;
  label: string;
  group: HostStateGroup;
  stateId: string | null;
  color: string | null;
  items: HostBoardItem[];
};

/** Items with `priority`, or all of them for null. */
export const withPriority = (items: readonly HostBoardItem[], priority: HostPriority | null): HostBoardItem[] =>
  items.filter((item) => priority === null || (item.priority ?? "none") === priority);

/**
 * One column per state group in workflow order, soonest due first in each. Done and cancelled
 * show only with `closed`; an item without a known group goes to Backlog.
 */
export function groupColumns(items: readonly HostBoardItem[], closed: boolean): BoardColumn[] {
  return STATE_GROUPS.filter((group) => closed || !CLOSED.has(group)).map((group) => ({
    id: group,
    label: STATE_LABEL[group],
    group,
    stateId: null,
    color: null,
    items: sortByDue(items.filter((item) => (item.stateGroup ?? "backlog") === group)),
  }));
}

/**
 * One column per state of a project, in the host's order. Closed states show only with
 * `closed`; items in a state not listed (just moved, or a stale list) go by their group's first
 * column, so nothing disappears.
 */
export function stateColumns(
  items: readonly HostBoardItem[],
  states: readonly HostWorkState[],
  closed: boolean,
): BoardColumn[] {
  const shown = states.filter((state) => closed || !CLOSED.has(state.group));
  const columns: BoardColumn[] = shown.map((state) => ({
    id: state.id,
    label: state.name,
    group: state.group,
    stateId: state.id,
    color: state.color,
    items: [],
  }));
  const byId = new Map(columns.map((column) => [column.id, column]));
  for (const item of items) {
    const column =
      (item.stateId ? byId.get(item.stateId) : undefined) ??
      columns.find((candidate) => candidate.group === (item.stateGroup ?? "backlog"));
    column?.items.push(item);
  }
  return columns.map((column) => ({ ...column, items: sortByDue(column.items) }));
}

/** The state a move into `column` sets: the column's own, else the first of the project's states in its group. */
export function targetState(column: BoardColumn, states: readonly HostWorkState[]): HostWorkState | null {
  if (column.stateId) return states.find((state) => state.id === column.stateId) ?? null;
  return states.find((state) => state.group === column.group) ?? null;
}

/** Whether `item` already sits in `column`. */
export const inColumn = (item: HostBoardItem, column: BoardColumn): boolean =>
  column.stateId ? item.stateId === column.stateId : (item.stateGroup ?? "backlog") === column.group;

/** `item` as it looks once moved to `state` or given `priority`, before the host answers. */
export const patched = (
  item: HostBoardItem,
  change: { state?: HostWorkState; priority?: HostPriority },
): HostBoardItem => ({
  ...item,
  ...(change.state ? { stateId: change.state.id, stateName: change.state.name, stateGroup: change.state.group } : {}),
  ...(change.priority ? { priority: change.priority } : {}),
});

/** "Ana", "Ana, Budi", "Ana +2", or "" for nobody. */
export function assigneeLabel(item: Pick<HostBoardItem, "assignees">): string {
  const names = item.assignees.map((person) => person.name);
  if (names.length <= 2) return names.join(", ");
  return `${names[0]} +${names.length - 1}`;
}

/** Recently read pages, newest first: `page` moved to the front, at most `max`. */
export function pushRecent(list: readonly HostWikiPage[], page: HostWikiPage, max = 6): HostWikiPage[] {
  return [page, ...list.filter((other) => other.id !== page.id || other.kind !== page.kind)].slice(0, max);
}

/** A list read back from storage: only well-formed pages, at most `max`. */
export function readRecent(raw: unknown, max = 6): HostWikiPage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (page): page is HostWikiPage =>
        !!page &&
        typeof page === "object" &&
        typeof page.id === "string" &&
        typeof page.title === "string" &&
        typeof page.href === "string" &&
        (page.kind === "page" || page.kind === "material") &&
        (page.trail === null || typeof page.trail === "string"),
    )
    .slice(0, max);
}

/** A readable message from a host's refusal. */
export const messageOf = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : "That didn't work. Try again in a moment.";
