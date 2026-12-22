import type { FocusMe, PeopleBoard } from "@plaza/contracts";
import type { HostStateGroup, HostWikiFolder, HostWorkItem } from "../../../host-lobby-tools";

/**
 * The pure parts of the lobby's widget boards: what each screen picks to show, and the words for
 * it. The canvas painters (board-draw.ts) and the panels (board-panels.tsx) both read these, so a
 * screen and its panel never disagree.
 */

const TZ = "Asia/Jakarta";
const dayKey = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });
const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MS = 86_400_000;

/** Today in the office's time zone, `YYYY-MM-DD`. */
export const officeToday = (now: Date): string => dayKey.format(now);

/** Whole days from `today` to `date` (both `YYYY-MM-DD`); negative when it is past. */
export const daysUntil = (date: string, today: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);

export type DueStatus = "overdue" | "today" | "soon" | "later" | "none";

/** `soon` is within three days. */
export function dueStatus(targetDate: string | null, today: string): DueStatus {
  if (!targetDate) return "none";
  const days = daysUntil(targetDate, today);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days <= 3) return "soon";
  return "later";
}

/** "2 days late", "Due today", "Due tomorrow", "Due 24 Dec", or "" without a date. */
export function dueLabel(targetDate: string | null, today: string): string {
  if (!targetDate) return "";
  const days = daysUntil(targetDate, today);
  if (days < -1) return `${-days} days late`;
  if (days === -1) return "1 day late";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${shortDay.format(new Date(`${targetDate}T00:00:00Z`))}`;
}

/** Overdue and dated items first, soonest first; undated last. Stable for equal dates. */
export function sortByDue<T extends Pick<HostWorkItem, "targetDate">>(items: readonly T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ad = a.item.targetDate;
      const bd = b.item.targetDate;
      if (ad !== bd) {
        if (!ad) return 1;
        if (!bd) return -1;
        return ad < bd ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

/** How many of `items` are late or due today: the number the team board shouts. */
export const urgentCount = (items: readonly Pick<HostWorkItem, "targetDate">[], today: string): number =>
  items.filter((item) => {
    const status = dueStatus(item.targetDate, today);
    return status === "overdue" || status === "today";
  }).length;

/** Paper and ink for a due chip on the canvas and in panels. */
export const DUE_COLORS: Record<DueStatus, { paper: string; ink: string; chip: string }> = {
  overdue: { paper: "#f4a4a4", ink: "#7a1420", chip: "bg-danger-primary/10 text-danger-primary" },
  today: { paper: "#f7c873", ink: "#6b3d00", chip: "bg-warning-primary/15 text-warning-primary" },
  soon: { paper: "#f2d06b", ink: "#5a4300", chip: "bg-warning-primary/10 text-warning-primary" },
  later: { paper: "#b8e0a0", ink: "#24502a", chip: "bg-success-primary/10 text-success-primary" },
  none: { paper: "#f4f1ea", ink: "#40464c", chip: "bg-layer-2 text-secondary" },
};

export const STATE_LABEL: Record<HostStateGroup, string> = {
  backlog: "Backlog",
  unstarted: "To do",
  started: "In progress",
  completed: "Done",
  cancelled: "Cancelled",
};

export const STATE_CHIP: Record<HostStateGroup, string> = {
  backlog: "bg-layer-2 text-secondary",
  unstarted: "bg-accent-primary/10 text-accent-primary",
  started: "bg-warning-primary/15 text-warning-primary",
  completed: "bg-success-primary/10 text-success-primary",
  cancelled: "bg-layer-2 text-tertiary line-through",
};

/** Default sticky paper when the host gives no colour. */
export const STICKY_PAPER = "#f2d06b";
/** Paper colours the boards cycle through for things without a colour of their own (links, notices). */
export const PAPERS = ["#f2d06b", "#f4a4a4", "#9fd3e8", "#b8e0a0", "#e3d8fd", "#ffe3cd"] as const;

/** The paper for the `index`th note of a board. */
export const paperAt = (index: number): string => PAPERS[((index % PAPERS.length) + PAPERS.length) % PAPERS.length]!;

/** Collapsed whitespace, cut at `max` characters with an ellipsis. */
export function snippet(text: string, max = 80): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** The longest start of `text` that fits `maxWidth`, with an ellipsis when it was cut. */
export function fitText(text: string, maxWidth: number, measure: (text: string) => number): string {
  if (measure(text) <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(`${text.slice(0, mid).trimEnd()}…`) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo === 0 ? "…" : `${text.slice(0, lo).trimEnd()}…`;
}

/** `text` broken into at most `maxLines` lines that fit `maxWidth`; the last one ellipsised if cut. */
export function wrapText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (text: string) => number,
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  let i = 0;
  for (; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (measure(next) <= maxWidth || !line) {
      line = next;
      continue;
    }
    lines.push(line);
    line = words[i]!;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) {
    lines.push(line);
    i = words.length;
  }
  if (lines.length === 0) return [];
  const cut = i < words.length;
  const last = lines.length - 1;
  lines[last] = cut || measure(lines[last]!) > maxWidth ? fitText(`${lines[last]}…`, maxWidth, measure) : lines[last]!;
  return lines;
}

export type FocusFace = { label: string; time: string; running: boolean; phase: "focus" | "break" };

/**
 * What the clock screen says about your timer: `25:00` while it runs (counting down to `ends_at`,
 * corrected by the server's clock), the frozen time while paused, null without a timer.
 */
export function focusFace(
  me: Pick<FocusMe, "timer" | "server_time"> | null | undefined,
  now: number,
  fetchedAt = now,
): FocusFace | null {
  const timer = me?.timer;
  if (!timer) return null;
  const phase = timer.phase;
  if (timer.status === "paused" || !timer.ends_at) {
    return {
      label: phase === "break" ? "Break paused" : "Focus paused",
      time: mmssOf(timer.remaining_s),
      running: false,
      phase,
    };
  }
  // The server's clock was `server_time` when this answer was fetched: count from there.
  const skew = me?.server_time ? Date.parse(me.server_time) - fetchedAt : 0;
  const left = Math.max(0, (Date.parse(timer.ends_at) - (now + skew)) / 1000);
  return { label: phase === "break" ? "Break" : "Focus", time: mmssOf(left), running: true, phase };
}

function mmssOf(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export type LeaderRow = { rank: number | null; sub: string; name: string; xp: number; isMe: boolean };

/**
 * The leaderboard screen's rows: the top `count` ranked people, and your own row after them when
 * you are not among them.
 */
export function leaderRows(
  board: Pick<PeopleBoard, "entries" | "me"> | null | undefined,
  count = 3,
): {
  top: LeaderRow[];
  me: LeaderRow | null;
} {
  if (!board) return { top: [], me: null };
  const row = (p: PeopleBoard["entries"][number]): LeaderRow => ({
    rank: p.rank,
    sub: p.sub,
    name: p.name,
    xp: p.xp,
    isMe: p.is_me,
  });
  const top = board.entries
    .filter((p) => p.rank !== null)
    .slice(0, count)
    .map(row);
  const me = board.me && !top.some((p) => p.isMe) ? row(board.me) : null;
  return { top, me };
}

/** "Ana" from "Ana Putri Lestari". */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** "3m ago", "2h ago", "Yesterday", "12 Dec": how old an announcement is. */
export function agoLabel(iso: string, now: number): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = daysUntil(officeToday(new Date(now)), officeToday(new Date(at)));
  if (days === 1) return "Yesterday";
  return shortDay.format(new Date(`${officeToday(new Date(at))}T00:00:00Z`));
}

/** The host name of a link, for a note too small for its title: `docs.google.com`. */
export function linkHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Projects grouped by department for the picker: departments A to Z, projects without one last. */
export function groupProjects<T extends { name: string; department: string | null }>(
  projects: readonly T[],
): { department: string | null; projects: T[] }[] {
  const groups = new Map<string | null, T[]>();
  for (const project of projects) {
    const list = groups.get(project.department) ?? [];
    list.push(project);
    groups.set(project.department, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([department, list]) => ({ department, projects: [...list].sort((a, b) => a.name.localeCompare(b.name)) }));
}

/** What the wiki search sends: the trimmed text once it is two characters or more, else "" (recent pages). */
export const wikiQuery = (text: string): string => {
  const trimmed = text.trim();
  return trimmed.length >= 2 ? trimmed : "";
};

/** The wiki folders directly inside `parentId` (null: the top level), A to Z. */
export function wikiChildren<T extends Pick<HostWikiFolder, "parentId" | "name">>(
  folders: readonly T[],
  parentId: string | null,
): T[] {
  return folders.filter((folder) => folder.parentId === parentId).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The folders from the top level down to `id`, for the library's breadcrumb. Stops at a folder
 * whose parent is missing (or at a loop), so a bad tree never hangs the panel.
 */
export function wikiTrail<T extends Pick<HostWikiFolder, "id" | "parentId">>(
  folders: readonly T[],
  id: string | null,
): T[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const trail: T[] = [];
  const seen = new Set<string>();
  for (let folder = id ? byId.get(id) : undefined; folder && !seen.has(folder.id);) {
    seen.add(folder.id);
    trail.unshift(folder);
    folder = folder.parentId ? byId.get(folder.parentId) : undefined;
  }
  return trail;
}

/** A work item title the host will take: trimmed, not empty, at most 255 characters. */
export function titleProblem(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return "Give it a title.";
  if (trimmed.length > 255) return "Keep the title under 255 characters.";
  return null;
}
