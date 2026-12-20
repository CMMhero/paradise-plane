import type { Heatmap as HeatmapData, HeatmapDay } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { cn } from "../../lib/utils";
import { fetchHeatmap, HEATMAP_KEY } from "../../lib/streaks-api";
import { Skeleton } from "../ui/skeleton";
import { Hint } from "../ui/tooltip";

const ROWS = ["Mon", "", "Wed", "", "Fri", "", "Sun"] as const;
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Shade steps by items finished, like GitHub's contribution graph. */
function shade(count: number): string {
  if (count === 0) return "bg-layer-2";
  if (count === 1) return "bg-accent-primary/30";
  if (count === 2) return "bg-accent-primary/55";
  if (count <= 4) return "bg-accent-primary/80";
  return "bg-accent-primary";
}

function cellLabel(day: HeatmapDay): string {
  const items = day.count === 1 ? "1 item" : `${day.count} items`;
  const kind = day.kind === "office" ? "" : ` (${day.kind})`;
  const moved = day.advanced > 0 ? `, ${day.advanced} moved forward with a comment` : "";
  return `${DAY.format(new Date(`${day.date}T00:00:00Z`))}${kind}: ${items} finished${moved}`;
}

function Grid({ data }: { data: HeatmapData }) {
  const weeks = Array.from({ length: data.days.length / 7 }, (_, week) => data.days.slice(week * 7, week * 7 + 7));
  const total = data.days.reduce((sum, day) => sum + day.count, 0);
  return (
    <>
      <div className="overflow-x-auto pb-1">
        <div className="inline-grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: "auto repeat(7, 0.75rem)" }}>
          <span />
          {ROWS.map((label, row) => (
            <span key={row} className="pr-1.5 text-[10px] leading-3 text-secondary">
              {label}
            </span>
          ))}
          {weeks.map((week, index) => {
            const first = week[0]!;
            const newMonth = index === 0 || first.date.slice(5, 7) !== weeks[index - 1]![0]!.date.slice(5, 7);
            return [
              <span key={`m-${first.date}`} className="h-4 text-[10px] leading-4 whitespace-nowrap text-secondary">
                {newMonth ? MONTH.format(new Date(`${first.date}T00:00:00Z`)) : ""}
              </span>,
              ...week.map((day, row) =>
                day.date > data.today ? (
                  <span key={day.date} className="size-3" />
                ) : (
                  <Hint key={day.date} label={cellLabel(day)}>
                    <span
                      aria-label={cellLabel(day)}
                      role="img"
                      className={cn(
                        "size-3 rounded-[3px]",
                        shade(day.count + day.advanced),
                        row >= 5 && "opacity-50",
                        day.date === data.today && "ring-1 ring-strong/40",
                      )}
                    />
                  </Hint>
                ),
              ),
            ];
          })}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-12 text-secondary">
        <span>
          {total} {total === 1 ? "item" : "items"} finished in the last 26 weeks. Days you moved work forward with a
          comment count too. Weekends are lighter.
        </span>
        <span className="flex items-center gap-1" aria-hidden>
          Less
          {[0, 1, 2, 3, 5].map((count) => (
            <span key={count} className={cn("size-3 rounded-[3px]", shade(count))} />
          ))}
          More
        </span>
      </div>
    </>
  );
}

export function Heatmap() {
  const heatmap = useQuery({ queryKey: HEATMAP_KEY, queryFn: fetchHeatmap });
  return (
    <section className="rounded-xl bg-layer-1 p-5" aria-labelledby="heatmap-heading">
      <h2 id="heatmap-heading" className="mb-3 text-14 font-semibold">
        Finished work
      </h2>
      {heatmap.isPending && <Skeleton className="h-28 rounded-lg" aria-label="Loading" />}
      {heatmap.isError && <p className="text-14 text-danger-primary">Could not load the heatmap.</p>}
      {heatmap.data && <Grid data={heatmap.data} />}
    </section>
  );
}
