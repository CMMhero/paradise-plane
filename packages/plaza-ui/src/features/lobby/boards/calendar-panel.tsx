import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Hint } from "../../../components/ui/tooltip";
import { cn } from "../../../lib/utils";
import type { HostLobbyTools, HostWorkItem } from "../../../host-lobby-tools";
import { useNow } from "../../common/use-now";
import { useBoard } from "./board-bridge";
import { WorkItemRow } from "./board-panels";
import {
  addMonths,
  dayLabel,
  dayTitle,
  groupDue,
  isoWeek,
  mergeWork,
  monthMatrix,
  monthOf,
  monthTitle,
  moveDay,
  nextHoliday,
  nextHolidayLine,
  specialDaysByDay,
  specialDaysOn,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
  yearOf,
  localYmd,
  type Ymd,
} from "./calendar-format";

const NONE: readonly HostWorkItem[] = [];

/**
 * The lobby's calendar, opened from the desk calendars, the hallway's wall calendar and Apps >
 * Calendar: a month grid (Monday first, ISO week numbers), today from the device's own clock, the
 * public holidays and special days of the season tables, and the person's own due dates (their
 * work, plus their department's) as dots. A day lists its holidays and the work due on it; each
 * work item opens in a new tab. The grid is a keyboard grid: arrows move by day or week, Page Up
 * and Page Down by month, Home and End to the ends of the week. All of it works without host tools
 * (holidays only); the work comes from the same feeds as the boards and the department panel.
 *
 * The panel root carries `data-lobby-app`, so the room's keys stay out of the way while it is used.
 */
export function CalendarPanel({ tools }: { tools: HostLobbyTools | null }) {
  const now = useNow(60_000);
  const today = localYmd(now);
  const [selected, setSelected] = useState<Ymd>(today);
  const grid = useRef<HTMLTableSectionElement>(null);
  /** Set when a key moved the day, so focus follows it once the new month has rendered. */
  const refocus = useRef(false);

  const year = yearOf(selected);
  const month = monthOf(selected);
  const weeks = useMemo(() => monthMatrix(year, month), [year, month]);
  const specials = useMemo(() => specialDaysByDay(weeks), [weeks]);

  const mine = useBoard("myWork");
  const department = useQuery({
    queryKey: ["lobby-tools", tools?.account ?? "none", "department"],
    queryFn: () => tools!.departmentWork!(),
    enabled: !!tools?.departmentWork,
    staleTime: 60_000,
  });
  const mineItems = mine.data ?? NONE;
  const departmentItems = department.data?.items ?? NONE;
  const due = useMemo(() => groupDue(mergeWork(mineItems, departmentItems)), [mineItems, departmentItems]);
  const mineIds = useMemo(() => new Set(mineItems.map((item) => item.id)), [mineItems]);
  const hasWork = mine.status !== "off" || !!tools?.departmentWork;

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-ymd="${selected}"]`)?.focus();
  }, [selected]);

  const go = (day: Ymd, focus = false) => {
    refocus.current = focus;
    setSelected(day);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = moveDay(selected, event.key, event.shiftKey);
    if (!target) return;
    event.preventDefault();
    go(target, true);
  };

  const holidays = specialDaysOn(selected);
  const dueToday = due.get(selected) ?? [];
  const next = nextHoliday(today);
  const mineDue = dueToday.filter((item) => mineIds.has(item.id));
  const departmentDue = dueToday.filter((item) => !mineIds.has(item.id));

  return (
    <div data-lobby-app className="@container flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <Hint label="Previous month">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => go(addMonths(selected, -1))}>
            <ChevronLeft aria-hidden />
          </Button>
        </Hint>
        <h4 className="min-w-0 flex-1 truncate text-center text-16 font-semibold" aria-live="polite">
          {monthTitle(year, month)}
        </h4>
        <Hint label="Next month">
          <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => go(addMonths(selected, 1))}>
            <ChevronRight aria-hidden />
          </Button>
        </Hint>
        <Button variant="outline" size="sm" disabled={selected === today} onClick={() => go(today, true)}>
          Today
        </Button>
      </div>

      <table className="w-full table-fixed border-separate border-spacing-0.5" aria-label={monthTitle(year, month)}>
        <thead>
          <tr>
            <th scope="col" className="w-7 text-11 font-medium text-tertiary @md:w-9">
              <span className="sr-only">Week</span>
              <span aria-hidden>Wk</span>
            </th>
            {WEEKDAY_SHORT.map((short, index) => (
              <th
                key={short}
                scope="col"
                className={cn("py-1 text-12 font-medium text-secondary", index >= 5 && "text-danger-primary/80")}
              >
                <span className="sr-only">{WEEKDAY_NAMES[index]}</span>
                <span aria-hidden>{short}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={grid} onKeyDown={onKeyDown}>
          {weeks.map((week) => (
            <tr key={week.days[0]!.ymd}>
              <th scope="row" className="text-center text-11 font-regular text-tertiary tabular-nums">
                <span className="sr-only">Week </span>
                {week.week}
              </th>
              {week.days.map((cell) => {
                const specialDays = specials.get(cell.ymd) ?? [];
                const holiday = specialDays.some((day) => day.kind === "holiday");
                const items = due.get(cell.ymd) ?? [];
                const myCount = items.filter((item) => mineIds.has(item.id)).length;
                const isToday = cell.ymd === today;
                const isSelected = cell.ymd === selected;
                return (
                  <td key={cell.ymd} className="p-0">
                    <Button
                      variant={isSelected ? "default" : "ghost"}
                      data-ymd={cell.ymd}
                      tabIndex={isSelected ? 0 : -1}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      aria-label={dayLabel(
                        cell.ymd,
                        specialDays.map((day) => day.name),
                        items.length,
                        isToday,
                      )}
                      onClick={() => go(cell.ymd)}
                      className={cn(
                        "h-11 w-full flex-col gap-0.5 rounded-lg px-0 py-1 text-13 tabular-nums max-sm:h-11",
                        !cell.inMonth && !isSelected && "text-tertiary",
                        holiday && !isSelected && "font-semibold text-danger-primary",
                        isToday && "ring-2 ring-accent-strong ring-inset",
                      )}
                    >
                      <span aria-hidden>{cell.day}</span>
                      <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                        {specialDays.length > 0 && (
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              isSelected ? "bg-on-color" : holiday ? "bg-danger-primary" : "bg-warning-primary",
                            )}
                          />
                        )}
                        {myCount > 0 && (
                          <span
                            className={cn("size-1.5 rounded-full", isSelected ? "bg-on-color" : "bg-accent-primary")}
                          />
                        )}
                        {items.length > myCount && (
                          <span className={cn("size-1.5 rounded-full", isSelected ? "bg-on-color/70" : "bg-layer-3")} />
                        )}
                      </span>
                    </Button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-12 text-secondary" aria-label="Legend">
        <Legend dot="bg-danger-primary" label="Holiday" />
        <Legend dot="bg-warning-primary" label="Special day" />
        {hasWork && <Legend dot="bg-accent-primary" label="Due, assigned to you" />}
        {tools?.departmentWork && <Legend dot="bg-layer-3" label="Due, your department" />}
      </ul>

      <section className="flex flex-col gap-2 rounded-xl bg-layer-1 p-3" aria-label={dayTitle(selected)}>
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-14 font-semibold">{dayTitle(selected)}</h4>
          {selected === today && <Badge>Today</Badge>}
          <span className="text-12 text-tertiary">Week {isoWeek(selected).week}</span>
        </div>
        {holidays.length === 0 && dueToday.length === 0 && (
          <p className="text-13 text-secondary">{hasWork ? "Nothing on this day." : "No holiday on this day."}</p>
        )}
        {holidays.length > 0 && (
          <ul className="flex flex-col gap-1">
            {holidays.map((day) => (
              <li key={day.name} className="flex items-center gap-2 text-14">
                <span aria-hidden>{day.emoji}</span>
                <span className="min-w-0 flex-1 truncate">{day.name}</span>
                <Badge variant={day.kind === "holiday" ? "destructive" : "secondary"}>
                  {day.kind === "holiday" ? "Public holiday" : "Special day"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <DueList heading="Due, assigned to you" items={mineDue} today={today} />
        <DueList heading="Due, your department" items={departmentDue} today={today} />
        {mine.status === "loading" && !mine.data && <p className="text-12 text-tertiary">Loading your work…</p>}
        {(mine.status === "error" || department.isError) && (
          <p className="text-12 text-secondary" role="alert">
            Some work could not be loaded, so a due date may be missing.
          </p>
        )}
      </section>

      <p className="flex items-center gap-1.5 text-12 text-tertiary">
        <CalendarDays className="size-3.5 shrink-0" aria-hidden />
        {next ? nextHolidayLine(next.name, next.ymd, today) : "No later holiday in the calendar."}
      </p>
      <p className="text-11 text-tertiary">
        Holidays follow Plaza's season tables; Isra Miraj, Maulid Nabi, 1 Muharram and cuti bersama are not listed.
      </p>
    </div>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return (
    <li className="flex items-center gap-1">
      <span className={cn("size-2 rounded-full", dot)} aria-hidden />
      {label}
    </li>
  );
}

function DueList({ heading, items, today }: { heading: string; items: readonly HostWorkItem[]; today: Ymd }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <h5 className="text-12 font-semibold text-secondary uppercase">{heading}</h5>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <WorkItemRow key={item.id} item={item} today={today} />
        ))}
      </ul>
    </div>
  );
}
