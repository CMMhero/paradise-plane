import type { WeekId, WeekInfo } from "@plaza/contracts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { shiftWeek, weekIdsBetween, weekLabel } from "../api";

/** Step through weeks, or jump to one. The current week is the last stop; the board resets on Monday 00:00 Jakarta. */
export function WeekPicker({ week, onChange }: { week: WeekInfo; onChange: (id: WeekId) => void }) {
  const ids = weekIdsBetween(week.earliest_week_id, week.current_week_id);
  const canGoBack = week.id > week.earliest_week_id;
  const canGoForward = week.id < week.current_week_id;
  return (
    <div className="flex items-center gap-2">
      <Button
        size="icon"
        variant="outline"
        aria-label="Previous week"
        disabled={!canGoBack}
        onClick={() => onChange(shiftWeek(week.id, -1))}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <label className="flex min-w-0 flex-1 flex-col text-12 text-secondary sm:flex-none">
        <span className="sr-only">Week</span>
        <select
          value={week.id}
          onChange={(event) => onChange(event.target.value as WeekId)}
          className="h-10 w-full rounded-lg border bg-surface-1 px-2 text-14 text-primary max-sm:text-16 sm:h-8 focus-visible:ring-[3px] focus-visible:ring-accent-strong/50 focus-visible:outline-none"
        >
          {(ids.includes(week.id) ? ids : [week.id, ...ids]).map((id) => (
            <option key={id} value={id}>
              {weekLabel(id)}
              {id === week.current_week_id ? " (now)" : ""}
            </option>
          ))}
        </select>
      </label>
      <Button
        size="icon"
        variant="outline"
        aria-label="Next week"
        disabled={!canGoForward}
        onClick={() => onChange(shiftWeek(week.id, 1))}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
