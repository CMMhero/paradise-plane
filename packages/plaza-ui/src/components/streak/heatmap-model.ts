import { heatDay, heatLevel, type Heatmap as HeatmapData, type HeatmapDay } from "@plaza/contracts";

/**
 * One day on the heatmap. `level` is 0 (nothing) to 4 (`heatLevel`), or -1 for a day after today,
 * which keeps its place in the grid but draws nothing. `rest` marks a day off (weekend, holiday,
 * leave), drawn fainter. `title` is the day in words, for the tooltip and screen readers.
 */
export type HeatCell = {
  date: string;
  count: number;
  level: number;
  rest: "weekend" | "holiday" | "leave" | null;
  title: string;
};

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
/** A month label over the first week that starts in a new month. A first label too close to the next is dropped. */
export function monthLabels(weeks: readonly (readonly HeatCell[])[]): { week: number; label: string }[] {
  const labels: { week: number; label: string }[] = [];
  weeks.forEach((week, index) => {
    const month = week[0]?.date.slice(0, 7);
    const before = weeks[index - 1]?.[0]?.date.slice(0, 7);
    if (month && month !== before)
      labels.push({ week: index, label: MONTH.format(new Date(`${week[0]!.date}T00:00:00Z`)) });
  });
  if (labels.length > 1 && labels[0]!.week === 0 && labels[1]!.week < 3) labels.shift();
  return labels;
}

const REST_WORD = { weekend: "weekend", holiday: "holiday", leave: "on leave" } as const;

/** Your own heatmap's days as grid cells: finished items plus items moved forward with a comment. */
export function streakCells(data: HeatmapData): HeatCell[] {
  return data.days.map((day: HeatmapDay) => {
    const future = day.date > data.today;
    const count = day.count + day.advanced;
    const rest = day.kind === "office" ? null : day.kind;
    const items = day.count === 1 ? "1 item" : `${day.count} items`;
    const moved = day.advanced > 0 ? `, ${day.advanced} moved forward with a comment` : "";
    return {
      date: day.date,
      count: future ? 0 : count,
      level: future ? -1 : heatLevel(count),
      rest,
      title: `${heatDay(day.date)}${rest ? ` (${REST_WORD[rest]})` : ""}: ${future ? "still to come" : `${items} finished${moved}`}`,
    };
  });
}
