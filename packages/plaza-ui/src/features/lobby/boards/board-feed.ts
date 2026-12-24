import type { FocusMe, PeopleBoard } from "@plaza/contracts";
import type {
  HostAnnouncement,
  HostInboxCount,
  HostQuickLink,
  HostRelease,
  HostSticky,
  HostWorkItem,
} from "../../../host-lobby-tools";

/**
 * What the widget boards in the rooms show, read on demand and kept for a while.
 *
 * A screen's painter runs every frame and cannot wait for a request, so it reads a slot here and
 * `touch`es it: the first touch (and any after the slot went stale) starts one fetch, and the
 * painter draws whatever is cached meanwhile (a skeleton until the first answer). Only the screens
 * of the room you are in touch anything, so a room you never enter costs nothing.
 *
 * Everything here is the signed-in person's own data, held in this tab only. `setSources` with a
 * different account drops all of it.
 */

export type BoardData = {
  leaderboard: PeopleBoard;
  focus: FocusMe;
  myWork: readonly HostWorkItem[];
  announcements: readonly HostAnnouncement[];
  stickies: readonly HostSticky[];
  quickLinks: readonly HostQuickLink[];
  /** The newest release only: the screen shows the current version. The panel reads its own pages. */
  changelog: readonly HostRelease[];
  inbox: HostInboxCount;
};
export type BoardKey = keyof BoardData;
export const BOARD_KEYS = [
  "leaderboard",
  "focus",
  "myWork",
  "announcements",
  "stickies",
  "quickLinks",
  "changelog",
  "inbox",
] as const;

/** `off`: nothing can serve it (the host leaves it out, or the feature is off). */
export type BoardStatus = "off" | "idle" | "loading" | "ready" | "error";

export type BoardSlot<K extends BoardKey> = {
  status: BoardStatus;
  /** The last good answer, kept through later refreshes and errors. */
  data: BoardData[K] | null;
  /** When `data` arrived (ms since the epoch), or 0. */
  at: number;
};

export type BoardSources = { [K in BoardKey]?: (() => Promise<BoardData[K]>) | null };

/** How long an answer is fresh, per board. */
export const BOARD_REFRESH_MS: Record<BoardKey, number> = {
  leaderboard: 120_000,
  focus: 60_000,
  myWork: 120_000,
  announcements: 120_000,
  stickies: 60_000,
  quickLinks: 300_000,
  changelog: 600_000,
  inbox: 60_000,
};
/** After a failure, the next try waits this long. */
export const BOARD_RETRY_MS = 30_000;

const OFF: BoardSlot<BoardKey> = Object.freeze({ status: "off", data: null, at: 0 }) as BoardSlot<BoardKey>;
const IDLE: BoardSlot<BoardKey> = Object.freeze({ status: "idle", data: null, at: 0 }) as BoardSlot<BoardKey>;

export type BoardFeed = ReturnType<typeof createBoardFeed>;

export function createBoardFeed({
  now = () => Date.now(),
  refreshMs = BOARD_REFRESH_MS,
  retryMs = BOARD_RETRY_MS,
}: { now?: () => number; refreshMs?: Record<BoardKey, number>; retryMs?: number } = {}) {
  let account: string | null = null;
  let sources: BoardSources = {};
  let generation = 0;
  const slots = new Map<BoardKey, BoardSlot<BoardKey>>();
  /** When the last attempt of each board started, for staleness and retry spacing. */
  const tried = new Map<BoardKey, number>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  function peek<K extends BoardKey>(key: K): BoardSlot<K> {
    if (!sources[key]) return OFF as BoardSlot<K>;
    return (slots.get(key) ?? IDLE) as BoardSlot<K>;
  }

  function load<K extends BoardKey>(key: K) {
    const source = sources[key] as (() => Promise<BoardData[K]>) | null | undefined;
    if (!source) return;
    const mine = generation;
    const before = peek(key);
    tried.set(key, now());
    slots.set(key, { status: "loading", data: before.data, at: before.at });
    notify();
    let request: Promise<BoardData[K]>;
    try {
      request = source();
    } catch (error) {
      request = Promise.reject(error);
    }
    request.then(
      (data) => {
        if (mine !== generation) return;
        slots.set(key, { status: "ready", data, at: now() });
        notify();
      },
      () => {
        if (mine !== generation) return;
        const last = peek(key);
        slots.set(key, { status: "error", data: last.data, at: last.at });
        notify();
      },
    );
  }

  /** Starts a fetch when the board has never loaded, went stale, or failed long enough ago. */
  function touch(key: BoardKey) {
    const slot = peek(key);
    if (slot.status === "off" || slot.status === "loading") return;
    const last = tried.get(key) ?? -Infinity;
    const wait = slot.status === "error" ? retryMs : refreshMs[key];
    if (slot.status === "idle" || now() - last >= wait) load(key);
  }

  return {
    peek,
    touch,
    /** `peek` after `touch`: what a painter calls each frame. */
    read<K extends BoardKey>(key: K): BoardSlot<K> {
      touch(key);
      return peek(key);
    },
    /** Fetches now, even if fresh (after an edit in a panel). */
    refresh(key: BoardKey) {
      if (peek(key).status !== "off" && peek(key).status !== "loading") load(key);
    },
    /** Puts the data in directly (an answer the caller already has, such as a created item). */
    put<K extends BoardKey>(key: K, data: BoardData[K]) {
      if (!sources[key]) return;
      slots.set(key, { status: "ready", data, at: now() });
      tried.set(key, now());
      notify();
    },
    /**
     * Who is signed in and where each board comes from. A different account forgets everything
     * (and ignores answers still on their way); the same account keeps what it has and only
     * notices boards that were added or taken away.
     */
    setSources(nextAccount: string | null, next: BoardSources) {
      if (nextAccount !== account) {
        account = nextAccount;
        generation++;
        slots.clear();
        tried.clear();
      } else {
        for (const key of BOARD_KEYS) {
          if (!next[key]) {
            slots.delete(key);
            tried.delete(key);
          }
        }
      }
      sources = next;
      notify();
    },
    account: () => account,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The tab's one feed: the painters and the panels share it. */
export const boardFeed = createBoardFeed();
