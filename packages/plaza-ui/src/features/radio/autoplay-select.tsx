import type { RadioPreset, RadioSnapshot } from "@plaza/contracts";
import { useId } from "react";
import { fieldClass } from "../common/work-item-select";
import { apiErrorCopy } from "./radio-format";
import { usePresets, useSetAutoplay } from "./use-radio";

export const enabledPresets = (presets: readonly RadioPreset[] | undefined) =>
  (presets ?? []).filter((preset) => preset.enabled);

/** A select of the enabled stations plus "None". The value is a preset id, or null for none. */
export function AutoplaySelect({
  id,
  value,
  presets,
  disabled,
  onChange,
}: {
  id: string;
  value: number | null;
  presets: readonly RadioPreset[];
  disabled?: boolean;
  onChange: (presetId: number | null) => void;
}) {
  // A station that was switched off since it was picked still shows, so the select never lies.
  return (
    <select
      id={id}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
      className={fieldClass}
    >
      <option value="">None</option>
      {presets.map((preset) => (
        <option key={preset.id} value={preset.id}>
          {preset.emoji ? `${preset.emoji} ` : ""}
          {preset.name}
          {preset.enabled ? "" : " (off)"}
        </option>
      ))}
    </select>
  );
}

/** Room settings for the owner and admins: what plays while the queue is empty. */
export function AutoplaySetting({ station }: { station: RadioSnapshot["station"] }) {
  const id = useId();
  const presets = usePresets();
  const set = useSetAutoplay(station.id);
  const list = (presets.data ?? []).filter((preset) => preset.enabled || preset.id === station.autoplay_preset_id);
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-layer-1 p-4">
      <label htmlFor={id} className="text-14 font-medium">
        Autoplay station
      </label>
      <AutoplaySelect
        id={id}
        value={station.autoplay_preset_id}
        presets={list}
        disabled={set.isPending || presets.isLoading}
        onChange={(presetId) => set.mutate(presetId)}
      />
      <p className="text-12 text-secondary" role="status">
        {set.isError ? apiErrorCopy(set.error) : "Plays when the queue is empty."}
      </p>
    </div>
  );
}
