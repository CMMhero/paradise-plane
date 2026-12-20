import type { WeekId, WeekInfo } from "@plaza/contracts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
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
      <div className="flex min-w-0 flex-1 flex-col text-12 text-secondary sm:flex-none">
        <Select value={week.id} onValueChange={(value) => onChange(value as WeekId)}>
          <SelectTrigger aria-label="Week" size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(ids.includes(week.id) ? ids : [week.id, ...ids]).map((id) => (
              <SelectItem key={id} value={id}>
                {weekLabel(id)}
                {id === week.current_week_id ? " (now)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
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
