import {
  LobbyServerStats,
  SERVER_STATS_CACHE_MS,
  serverAlarms,
  serverMetrics,
  type ServerMetric,
} from "@plaza/contracts";
import { useSyncExternalStore } from "react";
import { ApiError, apiJson } from "../common/http";

/**
 * The server room's live numbers in the browser: one poller for `GET /api/lobby/server-stats` that
 * runs only while something wants it (the racks drawing in view, the Server status panel open), a
 * rolling history for the sparklines, and alarm listeners called when a metric newly crosses its
 * alarm threshold. Shared by the room art (annex-draw.ts) and the panel (panel-server.tsx).
 */

/** Ten minutes of five-second readings. */
export const HISTORY_MAX = 120;
/** Polling stops this long after the last thing that wanted it. */
export const IDLE_MS = 15_000;
const MAX_BACKOFF_MS = 60_000;

export type ServerSample = { t: number } & Record<ServerMetric, number | null>;

export type ServerStatsSnapshot = {
  latest: LobbyServerStats | null;
  history: readonly ServerSample[];
  /** `idle` before the first ask; `unavailable` after a failed one (the last reading stays). */
  status: "idle" | "loading" | "ok" | "unavailable";
  /** Metrics at alarm level in the latest reading. */
  alarms: readonly ServerMetric[];
};

type Fetcher = () => Promise<LobbyServerStats>;
type AlarmListener = (alarms: readonly ServerMetric[], stats: LobbyServerStats) => void;

const fetchStats: Fetcher = () => apiJson(LobbyServerStats, "/lobby/server-stats");

let fetcher: Fetcher = fetchStats;
let snapshot: ServerStatsSnapshot = { latest: null, history: [], status: "idle", alarms: [] };
let lastDemand = -Infinity;
let timer: ReturnType<typeof setTimeout> | undefined;
let polling = false;
let failures = 0;
const listeners = new Set<() => void>();
const alarmListeners = new Set<AlarmListener>();

const set = (next: Partial<ServerStatsSnapshot>) => {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
};

/** Adds a reading: history (deduplicated by measurement time), alarms, and alarm listeners for new alarms. */
export function acceptReading(stats: LobbyServerStats) {
  const previous = new Set(snapshot.alarms);
  const alarms = serverAlarms(stats);
  const last = snapshot.history.at(-1);
  const history =
    last && last.t === stats.t
      ? snapshot.history
      : [...snapshot.history, { t: stats.t, ...serverMetrics(stats) }].slice(-HISTORY_MAX);
  set({ latest: stats, history, status: "ok", alarms });
  const fresh = alarms.filter((metric) => !previous.has(metric));
  if (fresh.length > 0) for (const listener of alarmListeners) listener(fresh, stats);
}

async function tick() {
  timer = undefined;
  if (Date.now() - lastDemand > IDLE_MS) {
    polling = false;
    return;
  }
  if (typeof document !== "undefined" && document.hidden) {
    timer = setTimeout(tick, SERVER_STATS_CACHE_MS);
    return;
  }
  if (snapshot.status === "idle") set({ status: "loading" });
  try {
    acceptReading(await fetcher());
    failures = 0;
  } catch (error) {
    // Too quick (429) is not an outage: keep what we have and wait a step.
    if (!(error instanceof ApiError && error.status === 429)) set({ status: "unavailable" });
    failures += 1;
  }
  const delay =
    failures === 0 ? SERVER_STATS_CACHE_MS : Math.min(MAX_BACKOFF_MS, SERVER_STATS_CACHE_MS * 2 ** failures);
  timer = setTimeout(tick, delay);
}

/** Something wants the numbers now (call it every frame or every second): starts polling if it is not running. */
export function demandServerStats(now = Date.now()) {
  lastDemand = now;
  if (polling) return;
  polling = true;
  timer = setTimeout(tick, 0);
}

export const serverStatsSnapshot = (): ServerStatsSnapshot => snapshot;

export function subscribeServerStats(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useServerStats = (): ServerStatsSnapshot =>
  useSyncExternalStore(subscribeServerStats, serverStatsSnapshot, serverStatsSnapshot);

/** Calls `listener` when metrics newly reach alarm level. Returns the unsubscribe. */
export function onServerAlarm(listener: AlarmListener): () => void {
  alarmListeners.add(listener);
  return () => void alarmListeners.delete(listener);
}

/** CPU busy share of the latest reading (0..1), or null before one arrived or while unavailable. */
export const serverLoad = (): number | null => (snapshot.status === "ok" ? (snapshot.latest?.host.cpu ?? null) : null);

/** For tests: a fake fetcher, and a clean slate. */
export function setServerStatsFetcher(next: Fetcher | null) {
  fetcher = next ?? fetchStats;
}
export function resetServerStats() {
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  polling = false;
  failures = 0;
  lastDemand = -Infinity;
  snapshot = { latest: null, history: [], status: "idle", alarms: [] };
  for (const listener of listeners) listener();
}
