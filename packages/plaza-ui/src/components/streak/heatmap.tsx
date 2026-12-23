import type { Heatmap as HeatmapData } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { fetchHeatmap, HEATMAP_KEY } from "../../lib/streaks-api";
import { Skeleton } from "../ui/skeleton";
import { Hint } from "../ui/tooltip";
import { monthLabels, streakCells, type HeatCell } from "./heatmap-model";
import "./heatmap.css";

/** Row labels, Monday first: GitHub's Mon, Wed, Fri. */
const DAY_LABELS: readonly [number, string][] = [
  [0, "Mon"],
  [2, "Wed"],
  [4, "Fri"],
];

/** The legend's five shades, Less to More. */
function Legend() {
  return (
    <span className="hm-legend" aria-hidden data-testid="heatmap-legend">
      <span className="mr-1">Less</span>
      {[0, 1, 2, 3, 4].map((level) => (
        <span key={level} className="hm-cell" data-level={level} />
      ))}
      <span className="ml-1">More</span>
    </span>
  );
}

/**
 * The contribution grid: one column per week (Monday on top), month names along the top, Mon, Wed
 * and Fri on the left, a legend and the total under it. Cells grow with the width (never under
 * 10px); on a narrow screen the grid scrolls sideways inside its plate. Used by the profile card's
 * "Finished work" block and the streak heatmap on your own profile.
 */
export function HeatmapGrid({
  cells,
  today,
  colour,
  label,
  total,
}: {
  /** Monday first, whole weeks of 7. */
  cells: readonly HeatCell[];
  /** Outlined, so you can find today. */
  today?: string;
  /** The shade colour (the owner's accent); Space's accent without one. */
  colour?: string;
  /** The whole grid in words, for screen readers. */
  label: string;
  /** The line under the grid: "167 items in the last 26 weeks". */
  total: string;
}) {
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) => cells.slice(week * 7, week * 7 + 7));
  const style = (colour ? { "--hm-c": colour } : {}) as CSSProperties;
  return (
    <div className="hm" style={style} data-testid="heatmap">
      <div className="hm-scroll" tabIndex={0} role="group" aria-label={label}>
        <div
          className="hm-grid"
          style={{
            gridTemplateColumns: `auto repeat(${weeks.length}, minmax(10px, 1fr))`,
            minWidth: `calc(2rem + ${weeks.length} * 13px)`,
          }}
          data-weeks={weeks.length}
        >
          {monthLabels(weeks).map(({ week, label: month }) => (
            <span key={`m-${week}`} className="hm-month" style={{ gridColumn: week + 2, gridRow: 1 }} aria-hidden>
              {month}
            </span>
          ))}
          {DAY_LABELS.map(([row, day]) => (
            <span key={day} className="hm-day" style={{ gridColumn: 1, gridRow: row + 2 }} aria-hidden>
              {day}
            </span>
          ))}
          {weeks.flatMap((week, column) =>
            week.map((cell, row) => {
              const place = { gridColumn: column + 2, gridRow: row + 2 };
              const props = {
                className: "hm-cell",
                style: place,
                "data-level": cell.level,
                "data-rest": cell.rest ?? undefined,
                "data-today": cell.date === today || undefined,
                "data-date": cell.date,
              };
              return cell.level < 0 ? (
                <span key={cell.date} {...props} aria-hidden />
              ) : (
                <Hint key={cell.date} label={cell.title}>
                  <span {...props} role="img" aria-label={cell.title} />
                </Hint>
              );
            }),
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-12 text-secondary">
        <span className="tabular-nums">{total}</span>
        <Legend />
      </div>
    </div>
  );
}

function StreakGrid({ data }: { data: HeatmapData }) {
  const cells = streakCells(data);
  const total = cells.reduce((sum, cell) => sum + cell.count, 0);
  const words = `${total} ${total === 1 ? "item" : "items"} in the last 26 weeks`;
  return (
    <>
      <HeatmapGrid
        cells={cells}
        today={data.today}
        label={`Finished work over the last 26 weeks, ${words}`}
        total={words}
      />
      <p className="mt-2 text-12 text-secondary">
        Shows items you finished, and ones you moved forward with a comment. Your streak counts any work on an item and
        daily games too. Weekends, holidays and leave are drawn fainter.
      </p>
    </>
  );
}

/** Your own finished-work heatmap, on your profile page and the standby board. */
export function Heatmap() {
  const heatmap = useQuery({ queryKey: HEATMAP_KEY, queryFn: fetchHeatmap });
  return (
    <section className="rounded-xl bg-layer-1 p-5" aria-labelledby="heatmap-heading">
      <h2 id="heatmap-heading" className="mb-3 text-14 font-semibold">
        Finished work
      </h2>
      {heatmap.isPending && <Skeleton className="h-28 rounded-lg" aria-label="Loading" />}
      {heatmap.isError && <p className="text-14 text-danger-primary">Could not load the heatmap.</p>}
      {heatmap.data && <StreakGrid data={heatmap.data} />}
    </section>
  );
}
