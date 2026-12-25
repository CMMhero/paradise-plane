import type { RadioPreset, RadioSnapshot } from "@plaza/contracts";
import { useId } from "react";
import { Card } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SELECT_NONE } from "../../components/ui/select";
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
    <Select
      value={value === null ? SELECT_NONE : String(value)}
      disabled={disabled}
      onValueChange={(next) => onChange(next === SELECT_NONE ? null : Number(next))}
    >
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={SELECT_NONE}>None</SelectItem>
        {presets.map((preset) => (
          <SelectItem key={preset.id} value={String(preset.id)}>
            {preset.emoji ? `${preset.emoji} ` : ""}
            {preset.name}
            {preset.enabled ? "" : " (off)"}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Room settings for the owner and admins: what plays while the queue is empty. */
export function AutoplaySetting({ station }: { station: RadioSnapshot["station"] }) {
  const id = useId();
  const presets = usePresets();
  const set = useSetAutoplay(station.id);
  const list = (presets.data ?? []).filter((preset) => preset.enabled || preset.id === station.autoplay_preset_id);
  return (
    <Card className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="block text-14 font-semibold">
        Autoplay station
      </Label>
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
    </Card>
  );
}
