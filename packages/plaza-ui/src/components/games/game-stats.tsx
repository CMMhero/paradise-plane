import type { GameStats } from "@plaza/contracts";
import type { CSSProperties } from "react";
import { cn } from "../../lib/utils";

const winRate = (stats: GameStats) => (stats.played === 0 ? 0 : Math.round((stats.won / stats.played) * 100));

/** Played, win rate, streaks and the score distribution. `highlight` marks today's bucket. */
export function GameStatsPanel({ stats, highlight }: { stats: GameStats; highlight?: string }) {
  const most = Math.max(1, ...stats.distribution.map((bucket) => bucket.count));
  const figures = [
    ["Played", stats.played],
    ["Win %", winRate(stats)],
    ["Streak", stats.current_streak],
    ["Best", stats.max_streak],
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-2 text-center min-[360px]:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse gap-0.5">
            <dt className="text-12 text-secondary">{label}</dt>
            <dd className="text-20 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <figure className="flex flex-col gap-1.5">
        <figcaption className="text-12 font-semibold text-secondary">Wins by score</figcaption>
        <ul className="flex flex-col gap-1">
          {stats.distribution.map((bucket, i) => (
            <li key={bucket.label} className="grid grid-cols-[6.5rem_1fr] items-center gap-2 text-12">
              <span className="truncate text-secondary">{bucket.label}</span>
              <span
                className={cn(
                  "pz-bar min-w-7 rounded-sm px-1.5 py-0.5 text-right font-semibold tabular-nums",
                  bucket.label === highlight ? "bg-accent-primary text-on-color" : "bg-layer-2 text-primary",
                )}
                style={{ width: `${Math.max(8, (bucket.count / most) * 100)}%`, "--i": i } as CSSProperties}
                aria-label={`${bucket.label}: ${bucket.count} ${bucket.count === 1 ? "win" : "wins"}`}
              >
                {bucket.count}
              </span>
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}
