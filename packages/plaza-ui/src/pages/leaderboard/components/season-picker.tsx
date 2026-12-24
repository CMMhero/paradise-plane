import type { QuarterId, QuarterInfo } from "@plaza/contracts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { seasonIdsBetween, seasonLabel, shiftSeason } from "../api";

/** Step through seasons (calendar quarters), or jump to one. The current season is the last stop; the boards reset on the first day of each quarter, 00:00 Jakarta. */
export function SeasonPicker({ season, onChange }: { season: QuarterInfo; onChange: (id: QuarterId) => void }) {
  const ids = seasonIdsBetween(season.earliest_season_id, season.current_season_id);
  const canGoBack = season.id > season.earliest_season_id;
  const canGoForward = season.id < season.current_season_id;
  return (
    <div className="flex items-center gap-2">
      <Button
        size="icon"
        variant="outline"
        className="max-sm:size-11"
        aria-label="Previous season"
        disabled={!canGoBack}
        onClick={() => onChange(shiftSeason(season.id, -1))}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col text-12 text-secondary @xl/page:flex-none">
        <Select value={season.id} onValueChange={(value) => onChange(value as QuarterId)}>
          <SelectTrigger aria-label="Season" size="sm" className="w-full max-sm:h-11 @xl/page:min-w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(ids.includes(season.id) ? ids : [season.id, ...ids]).map((id) => (
              <SelectItem key={id} value={id}>
                {seasonLabel(id)}
                {id === season.current_season_id ? " (now)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        size="icon"
        variant="outline"
        className="max-sm:size-11"
        aria-label="Next season"
        disabled={!canGoForward}
        onClick={() => onChange(shiftSeason(season.id, 1))}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
