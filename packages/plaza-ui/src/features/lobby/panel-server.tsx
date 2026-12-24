import { levelOf, serverMetrics, type LobbyServerStats, type ServerLevel, type ServerMetric } from "@plaza/contracts";
import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { useHostLobbyTools, type HostServerMetric, type HostServerStats } from "../../host-lobby-tools";
import { cn } from "../../lib/utils";
import { demandServerStats, useServerStats, type ServerSample } from "./annex-stats";
import type { ObjectPanelProps } from "./world-objects";
import { foundFeat } from "./world-play";

/**
 * The Server status panel (the server room's console, status wall and racks): Plaza's own server,
 * live, from `GET /api/lobby/server-stats` (annex-stats.ts polls it while the panel is open), with
 * gauges, sparklines over the readings this browser has seen, status lights, and a calm
 * "unavailable" state that keeps the last reading greyed. A host that offers `serverStats` gets an
 * extra tab with its own numbers.
 */

const LEVEL: Record<ServerLevel, { colour: string; word: string }> = {
  ok: { colour: "#16a34a", word: "OK" },
  warn: { colour: "#d97706", word: "High" },
  alarm: { colour: "#dc2626", word: "Alarm" },
  unknown: { colour: "#6b7280", word: "Unknown" },
};

const METRIC_NAME: Record<ServerMetric, string> = {
  cpu: "CPU",
  mem: "Memory",
  disk: "Disk",
  loopLag: "Event loop delay",
  dbPing: "Database",
};

export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);
const msText = (v: number | null | undefined) =>
  v === null || v === undefined ? "–" : `${v.toFixed(v < 10 ? 1 : 0)} ms`;

/** A small line chart of `values` (0..1 shares, or ms scaled to `max`). */
function Spark({ values, max = 1, colour }: { values: readonly (number | null)[]; max?: number; colour: string }) {
  const points = values
    .map((v, i) =>
      v === null ? null : `${(i / Math.max(1, values.length - 1)) * 100},${30 - Math.min(1, v / max) * 28}`,
    )
    .filter((p): p is string => p !== null);
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <rect x="0" y="0" width="100" height="32" rx="3" className="fill-[rgba(127,127,127,0.08)]" />
      {points.length > 1 && (
        <polyline
          points={points.join(" ")}
          fill="none"
          stroke={colour}
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

function Light({ level, label }: { level: ServerLevel; label: string }) {
  return (
    <li className="flex items-center gap-2 text-13">
      <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: LEVEL[level].colour }} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-12 text-secondary">{LEVEL[level].word}</span>
    </li>
  );
}

function Gauge({
  metric,
  value,
  history,
  detail,
}: {
  metric: "cpu" | "mem" | "disk";
  value: number | null;
  history: readonly ServerSample[];
  detail: string;
}) {
  const level = levelOf(metric, value);
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-layer-transparent-hover p-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-12 text-secondary">{METRIC_NAME[metric]}</span>
        <span className="text-16 font-semibold tabular-nums" style={{ color: LEVEL[level].colour }}>
          {pct(value)}
        </span>
      </div>
      <div
        role="meter"
        aria-label={METRIC_NAME[metric]}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(value * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-[rgba(127,127,127,0.18)]"
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${Math.min(100, (value ?? 0) * 100)}%`, background: LEVEL[level].colour }}
        />
      </div>
      <Spark values={history.map((s) => s[metric])} colour={LEVEL[level].colour} />
      <span className="truncate text-12 text-secondary">{detail}</span>
    </div>
  );
}

function PlazaStats({
  stats,
  history,
  unavailable,
}: {
  stats: LobbyServerStats;
  history: readonly ServerSample[];
  unavailable: boolean;
}) {
  const m = serverMetrics(stats);
  const { host, disk, process: proc, db, bus, realtime } = stats;
  const rows: [string, string][] = [
    ["Load (1, 5, 15 min)", host.load.map((l) => l.toFixed(2)).join(" · ")],
    ["CPUs", String(host.cpus)],
    ["Host up", formatUptime(host.uptime)],
    ["Plaza up", formatUptime(proc.uptime)],
    ["Plaza memory", `${formatBytes(proc.rss)} (heap ${formatBytes(proc.heapUsed)} of ${formatBytes(proc.heapTotal)})`],
    ["Event loop delay", `${msText(proc.loopLag)} avg · ${msText(proc.loopLagP99)} p99`],
    ["Database", db ? `${msText(db.pingMs)} · ${db.connections} connections` : "Not answering"],
    ["Realtime bus", `${bus.kind === "postgres" ? "Postgres" : "In process"} · ${msText(bus.pingMs)}`],
    ["Sockets", realtime.sockets === null ? "–" : String(realtime.sockets)],
    [
      "In the lobby",
      `${realtime.people} ${realtime.people === 1 ? "person" : "people"} in ${realtime.roomsOccupied} ${realtime.roomsOccupied === 1 ? "room" : "rooms"}`,
    ],
  ];
  return (
    <div className={cn("flex flex-col gap-3", unavailable && "opacity-50 grayscale")}>
      <div className="grid grid-cols-1 gap-2 @[22rem]:grid-cols-3">
        <Gauge metric="cpu" value={m.cpu} history={history} detail={`${host.cpus} CPUs`} />
        <Gauge
          metric="mem"
          value={m.mem}
          history={history}
          detail={`${formatBytes(host.memTotal - host.memFree)} of ${formatBytes(host.memTotal)}`}
        />
        <Gauge
          metric="disk"
          value={m.disk}
          history={history}
          detail={disk ? `${formatBytes(disk.free)} free of ${formatBytes(disk.total)}` : "Not measured"}
        />
      </div>
      <ul
        className="grid grid-cols-1 gap-1.5 rounded-lg bg-layer-transparent-hover p-2 @[22rem]:grid-cols-2"
        aria-label="Status lights"
      >
        <Light
          level={(["cpu", "mem", "disk"] as const).map((k) => levelOf(k, m[k])).reduce(worse, "ok")}
          label="Host"
        />
        <Light level={db ? levelOf("dbPing", m.dbPing) : "alarm"} label="Database" />
        <Light level={levelOf("loopLag", m.loopLag)} label="Event loop" />
        <Light level={bus.pingMs === null ? "warn" : "ok"} label="Realtime bus" />
      </ul>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-13">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-secondary">{k}</dt>
            <dd className="min-w-0 truncate text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const RANK: Record<ServerLevel, number> = { unknown: 0, ok: 1, warn: 2, alarm: 3 };
const worse = (a: ServerLevel, b: ServerLevel): ServerLevel => (RANK[b] > RANK[a] ? b : a);

/** Plaza's own server tab. */
function PlazaTab() {
  const { latest, history, status, alarms } = useServerStats();
  if (!latest)
    return status === "unavailable" ? (
      <p className="text-14 text-secondary" role="alert">
        Server status is unavailable right now. The console keeps trying.
      </p>
    ) : (
      <p className="text-14 text-secondary" role="status">
        Reading the servers…
      </p>
    );
  return (
    <div className="flex flex-col gap-3">
      {status === "unavailable" && (
        <p className="rounded-md bg-layer-transparent-hover px-2 py-1.5 text-13 text-secondary" role="alert">
          Lost contact with the server. Showing the last reading; trying again.
        </p>
      )}
      {status === "ok" && alarms.length > 0 && (
        <p className="rounded-md bg-danger-primary/15 px-2 py-1.5 text-13 font-medium text-danger-primary" role="alert">
          🚨 {alarms.map((a) => METRIC_NAME[a]).join(", ")} over the alarm line.
        </p>
      )}
      <PlazaStats stats={latest} history={history} unavailable={status === "unavailable"} />
      <p className="text-12 text-secondary">
        Updated {new Date(latest.t).toLocaleTimeString()} · readings every few seconds while you are here.
      </p>
    </div>
  );
}

const HOST_POLL_MS = 10_000;

/** The host's own numbers, polled while the tab is shown. */
function HostTab({ source }: { source: HostServerStats }) {
  const [metrics, setMetrics] = useState<readonly HostServerMetric[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const load = async () => {
      try {
        const next = await source.read();
        if (!live) return;
        setMetrics(next);
        setFailed(false);
      } catch {
        if (live) setFailed(true);
      } finally {
        if (live) timer = window.setTimeout(load, HOST_POLL_MS);
      }
    };
    void load();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [source]);
  if (metrics === null)
    return failed ? (
      <p className="text-14 text-secondary" role="alert">
        {source.name} did not answer. Trying again shortly.
      </p>
    ) : (
      <p className="text-14 text-secondary" role="status">
        Asking {source.name}…
      </p>
    );
  if (metrics.length === 0) return <p className="text-14 text-secondary">{source.name} has nothing to show yet.</p>;
  const groups = new Map<string, HostServerMetric[]>();
  for (const metric of metrics) {
    const key = metric.group ?? "Other";
    groups.set(key, [...(groups.get(key) ?? []), metric]);
  }
  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <p className="text-13 text-secondary" role="alert">
          The last update failed; these numbers may be stale.
        </p>
      )}
      {[...groups].map(([group, list]) => (
        <section key={group} className="flex flex-col gap-1.5">
          <h3 className="text-12 font-semibold text-secondary">{group}</h3>
          <ul className="flex flex-col gap-1.5">
            {list.map((metric) => (
              <li key={metric.id} className="flex flex-col gap-1 text-13">
                <div className="flex items-center gap-2">
                  {metric.level && (
                    <span
                      aria-hidden
                      className="size-2.5 rounded-full"
                      style={{ background: LEVEL[metric.level].colour }}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">{metric.label}</span>
                  <span className="tabular-nums">
                    {Number.isInteger(metric.value) ? metric.value : metric.value.toFixed(1)}
                    {metric.unit ? ` ${metric.unit}` : ""}
                  </span>
                </div>
                {metric.max ? (
                  <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(127,127,127,0.18)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, (metric.value / metric.max) * 100)}%`,
                        background: LEVEL[metric.level ?? "ok"].colour,
                      }}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function ServerStatsPanel({ object }: ObjectPanelProps) {
  const tools = useHostLobbyTools();
  const host = tools?.serverStats;
  // Keep the poller going while the panel is open, even with the racks out of view.
  useEffect(() => {
    demandServerStats();
    const timer = window.setInterval(() => demandServerStats(), 2_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (object.id === "console") foundFeat("server-check");
  }, [object.id]);
  return (
    <div data-lobby-app className="@container flex flex-col gap-3 p-4">
      {host ? (
        <Tabs defaultValue="plaza">
          <TabsList>
            <TabsTrigger value="plaza">Plaza</TabsTrigger>
            <TabsTrigger value="host">{host.name}</TabsTrigger>
          </TabsList>
          <TabsContent value="plaza" className="pt-3">
            <PlazaTab />
          </TabsContent>
          <TabsContent value="host" className="pt-3">
            <HostTab source={host} />
          </TabsContent>
        </Tabs>
      ) : (
        <PlazaTab />
      )}
    </div>
  );
}
