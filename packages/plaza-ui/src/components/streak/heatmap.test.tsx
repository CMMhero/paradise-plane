import { HEATMAP_WEEKS, type Heatmap as HeatmapData } from "@plaza/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { HeatmapGrid } from "./heatmap";
import { monthLabels, streakCells, type HeatCell } from "./heatmap-model";

/** 26 whole weeks, Monday first, ending with the week of `today` (2026-12-17, a Thursday). */
function data(counts: Record<string, number> = {}): HeatmapData {
  const today = "2026-12-17";
  const lastMonday = Date.UTC(2026, 11, 14);
  const first = lastMonday - (HEATMAP_WEEKS - 1) * 7 * 86_400_000;
  const days = Array.from({ length: HEATMAP_WEEKS * 7 }, (_, i) => {
    const date = new Date(first + i * 86_400_000).toISOString().slice(0, 10);
    const weekday = i % 7;
    return {
      date,
      kind: weekday >= 5 ? ("weekend" as const) : date === "2026-12-15" ? ("holiday" as const) : ("office" as const),
      count: counts[date] ?? 0,
      advanced: 0,
    };
  });
  return { today, days };
}

const render = (cells: HeatCell[], today = "2026-12-17") =>
  renderToStaticMarkup(
    <HeatmapGrid cells={cells} today={today} label="Finished work" total="7 items in the last 26 weeks" />,
  );

describe("HeatmapGrid", () => {
  test("draws 26 weeks x 7 days: one cell per day, empty days included", () => {
    const html = render(streakCells(data({ "2026-12-16": 1 })));
    expect(html.match(/class="hm-cell"[^>]*data-date=/g)).toHaveLength(182);
    expect(html).toContain('data-weeks="26"');
    // Every past day without work is still a drawn cell (level 0), so the grid's shape reads.
    const empty = html.match(/data-level="0"[^>]*data-date=/g) ?? [];
    expect(empty.length).toBeGreaterThan(150);
  });

  test("five shades, days after today blank, weekends and holidays marked, today outlined", () => {
    const html = render(
      streakCells(data({ "2026-12-07": 1, "2026-12-08": 2, "2026-12-09": 3, "2026-12-10": 5, "2026-12-16": 9 })),
    );
    for (const level of [0, 1, 2, 3, 4]) expect(html).toContain(`data-level="${level}"`);
    expect(html).toMatch(/data-level="-1"[^>]*data-date="2026-12-18"/);
    expect(html).toMatch(/data-level="0" data-rest="weekend"[^>]*data-date="2026-12-13"/);
    expect(html).toMatch(/data-rest="holiday"[^>]*data-date="2026-12-15"/);
    expect(html).toMatch(/data-today="true" data-date="2026-12-17"/);
  });

  test("each day is labelled with its date and count; the grid with the total", () => {
    const html = render(streakCells(data({ "2026-12-16": 2 })));
    expect(html).toContain('aria-label="Wed 16 Dec 2026: 2 items finished"');
    expect(html).toContain('aria-label="Sat 12 Dec 2026 (weekend): 0 items finished"');
    expect(html).toContain('role="group" aria-label="Finished work"');
    expect(html).toContain("7 items in the last 26 weeks");
  });

  test("month labels along the top, Mon, Wed and Fri on the left, a legend from Less to More", () => {
    const html = render(streakCells(data()));
    for (const month of ["Jul", "Aug", "Oct", "Nov", "Dec"]) expect(html).toContain(`>${month}</span>`);
    expect(html).toMatch(/>Sept?<\/span>/);
    for (const day of ["Mon", "Wed", "Fri"]) expect(html).toContain(`>${day}</span>`);
    expect(html).not.toContain(">Tue</span>");
    expect(html).toMatch(/data-testid="heatmap-legend"[\s\S]*Less[\s\S]*More/);
  });

  test("cells are at least 10px and the grid scrolls sideways inside its plate", () => {
    const html = render(streakCells(data()));
    expect(html).toContain("repeat(26, minmax(10px, 1fr))");
    expect(html).toMatch(/class="hm-scroll" tabindex="0"/);
  });

  test("monthLabels drops a first label crowded by the next month", () => {
    const week = (date: string): HeatCell[] => [{ date, count: 0, level: 0, rest: null, title: date }];
    expect(monthLabels([week("2026-06-29"), week("2026-07-06"), week("2026-07-13")]).map((m) => m.label)).toEqual([
      "Jul",
    ]);
    expect(
      monthLabels([week("2026-06-08"), week("2026-06-15"), week("2026-06-22"), week("2026-07-06")]).map((m) => m.label),
    ).toEqual(["Jun", "Jul"]);
  });
});
