import { z } from "zod";

/**
 * The server room's live numbers: `GET /api/lobby/server-stats` (any signed-in person, like the
 * other lobby routes). The Plaza server answers with its own host and process, measured at most once
 * every `SERVER_STATS_CACHE_MS` and shared by everyone who asks in that window; one person may ask at
 * most once every `SERVER_STATS_MIN_INTERVAL_MS` (faster asks get 429).
 *
 * Numbers only: no hostnames, paths, addresses, versions or connection strings leave the server.
 * A part the server cannot measure (no `statfs`, the database down) is null, and the panel greys it
 * out instead of failing.
 */

export const SERVER_STATS_CACHE_MS = 5_000;
export const SERVER_STATS_MIN_INTERVAL_MS = 2_000;

const ms = z.number().nonnegative();
const bytes = z.number().nonnegative();
const ratio = z.number().min(0).max(1);

export const LobbyServerStats = z.object({
  /** When it was measured (server ms since the epoch). */
  t: z.number(),
  host: z.object({
    /** Logical CPUs. */
    cpus: z.int().positive(),
    /** Load averages over 1, 5 and 15 minutes, as the OS reports them. */
    load: z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()]),
    /** CPU busy share since the last measurement (all cores), 0..1. */
    cpu: ratio,
    memTotal: bytes,
    memFree: bytes,
    /** Seconds since the host booted. */
    uptime: z.number().nonnegative(),
  }),
  /** The volume Plaza writes to; null when the OS cannot say. */
  disk: z.object({ total: bytes, free: bytes }).nullable(),
  process: z.object({
    /** Seconds since this server process started. */
    uptime: z.number().nonnegative(),
    rss: bytes,
    heapUsed: bytes,
    heapTotal: bytes,
    /** Event loop delay: the mean and the 99th percentile over the last window, in ms. */
    loopLag: ms,
    loopLagP99: ms,
  }),
  /** The database: a round trip of `select 1` and the open connections to Plaza's database. Null while it does not answer. */
  db: z.object({ pingMs: ms, connections: z.int().nonnegative() }).nullable(),
  /** The realtime bus between server processes: `local` (one process) or `postgres` (LISTEN/NOTIFY), and a ping of it. */
  bus: z.object({ kind: z.enum(["local", "postgres"]), pingMs: ms.nullable() }),
  realtime: z.object({
    /** WebSockets open on this process; null when the hub does not say. */
    sockets: z.int().nonnegative().nullable(),
    /** People in the lobby rooms, and how many rooms have anyone in them. */
    people: z.int().nonnegative(),
    roomsOccupied: z.int().nonnegative(),
  }),
});
export type LobbyServerStats = z.infer<typeof LobbyServerStats>;

/** What counts as a problem: the panel turns a light amber at `warn` and red at `alarm`, and the room's alarm beacon spins at `alarm`. */
export const SERVER_THRESHOLDS = {
  /** CPU busy share. */
  cpu: { warn: 0.7, alarm: 0.9 },
  /** Memory in use (1 - free / total). */
  mem: { warn: 0.8, alarm: 0.92 },
  /** Disk in use. */
  disk: { warn: 0.85, alarm: 0.95 },
  /** Event loop delay p99, ms. */
  loopLag: { warn: 100, alarm: 400 },
  /** Database round trip, ms. */
  dbPing: { warn: 100, alarm: 500 },
} as const;

export type ServerMetric = keyof typeof SERVER_THRESHOLDS;
export type ServerLevel = "ok" | "warn" | "alarm" | "unknown";

/** Each metric's value from a reading (shares 0..1, ms), or null when it was not measured. */
export function serverMetrics(stats: LobbyServerStats): Record<ServerMetric, number | null> {
  return {
    cpu: stats.host.cpu,
    mem: stats.host.memTotal > 0 ? 1 - stats.host.memFree / stats.host.memTotal : null,
    disk: stats.disk && stats.disk.total > 0 ? 1 - stats.disk.free / stats.disk.total : null,
    loopLag: stats.process.loopLagP99,
    dbPing: stats.db?.pingMs ?? null,
  };
}

export const levelOf = (metric: ServerMetric, value: number | null): ServerLevel => {
  if (value === null) return "unknown";
  const { warn, alarm } = SERVER_THRESHOLDS[metric];
  return value >= alarm ? "alarm" : value >= warn ? "warn" : "ok";
};

/** The metrics at alarm level in a reading; the database being down counts as one. */
export function serverAlarms(stats: LobbyServerStats): ServerMetric[] {
  const values = serverMetrics(stats);
  const out = (Object.keys(values) as ServerMetric[]).filter((metric) => levelOf(metric, values[metric]) === "alarm");
  if (stats.db === null && !out.includes("dbPing")) out.push("dbPing");
  return out;
}
