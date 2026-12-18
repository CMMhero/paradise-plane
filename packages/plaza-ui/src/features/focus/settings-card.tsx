import { BREAK_MINUTES, FOCUS_MINUTES, FocusSettings } from "@plaza/contracts";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../common/work-item-select";
import { useSaveFocusSettings } from "./use-focus";

export function SettingsCard({ settings }: { settings: FocusSettings }) {
  const save = useSaveFocusSettings();
  const [focus, setFocus] = useState(String(settings.focus_min));
  const [rest, setRest] = useState(String(settings.break_min));
  const parsed = FocusSettings.safeParse({ focus_min: Number(focus), break_min: Number(rest) });
  const changed =
    parsed.success && (parsed.data.focus_min !== settings.focus_min || parsed.data.break_min !== settings.break_min);

  return (
    <form
      className="rounded-xl border bg-layer-1 p-5"
      aria-labelledby="settings-heading"
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success) save.mutate(parsed.data);
      }}
    >
      <h2 id="settings-heading" className="text-14 font-semibold">
        Block length
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="focus-min" className="text-14 font-medium">
            Focus (minutes)
          </label>
          <input
            id="focus-min"
            type="number"
            inputMode="numeric"
            min={FOCUS_MINUTES.min}
            max={FOCUS_MINUTES.max}
            value={focus}
            onChange={(event) => setFocus(event.target.value)}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="break-min" className="text-14 font-medium">
            Break (minutes)
          </label>
          <input
            id="break-min"
            type="number"
            inputMode="numeric"
            min={BREAK_MINUTES.min}
            max={BREAK_MINUTES.max}
            value={rest}
            onChange={(event) => setRest(event.target.value)}
            className={fieldClass}
          />
        </div>
      </div>
      <p className="mt-2 text-12 text-secondary">
        Focus {FOCUS_MINUTES.min} to {FOCUS_MINUTES.max}, break {BREAK_MINUTES.min} to {BREAK_MINUTES.max}. Applies from
        the next block.
      </p>
      <div className="mt-3 flex items-center gap-3">
        <Button type="submit" variant="outline" disabled={!parsed.success || !changed || save.isPending}>
          Save
        </Button>
        <span className="text-14 text-secondary" role="status">
          {!parsed.success
            ? "Use whole minutes inside the range."
            : save.isError
              ? "Not saved. Try again."
              : save.isSuccess && !changed
                ? "Saved."
                : ""}
        </span>
      </div>
    </form>
  );
}
