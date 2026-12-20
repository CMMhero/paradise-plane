import { SEASON_IDS, SEASONS, SeasonMode } from "@plaza/contracts";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { useSaveSeasonMode, useSeasonSettings } from "./use-season";

/** Admin: dress the lobby by the calendar, force one season, or switch decor off. */
export function SeasonAdminPanel() {
  const settings = useSeasonSettings(true);
  const save = useSaveSeasonMode();
  const data = settings.data;
  const calendar = data?.calendar ? `${data.calendar.emoji} ${data.calendar.name}` : "nothing";

  return (
    <section aria-labelledby="season-heading" className="flex flex-col gap-3 border-t pt-4">
      <h2 id="season-heading" className="text-14 font-semibold">
        Seasonal theme
      </h2>
      {settings.isError && <p className="text-14 text-danger-primary">The setting did not load.</p>}
      {data && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="season-mode">Decor</Label>
            <Select
              value={data.mode}
              disabled={save.isPending}
              onValueChange={(value) => {
                const mode = SeasonMode.safeParse(value);
                if (mode.success) save.mutate(mode.data);
              }}
            >
              <SelectTrigger id="season-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto, by date</SelectItem>
                <SelectItem value="off">Off</SelectItem>
                {SEASON_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {SEASONS[id].emoji} {SEASONS[id].name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-13 text-secondary">
            The calendar picks {calendar} today.
            {data.mode !== "auto" && " Everyone sees your choice instead until you set it back to Auto."}
          </p>
          {save.isError && <p className="text-14 text-danger-primary">That did not save. Try again.</p>}
        </>
      )}
    </section>
  );
}
