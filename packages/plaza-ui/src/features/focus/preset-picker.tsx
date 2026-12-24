import {
  BREAK_MINUTES,
  FOCUS_MINUTES,
  FOCUS_PRESETS,
  FOCUS_ROUNDS,
  FocusSettings,
  LONG_BREAK_MINUTES,
  presetFor,
  type FocusPreset,
} from "@plaza/contracts";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Section } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { cn } from "../../lib/utils";
import { lengthsText, useCustomPresets } from "./presets";
import { useSaveFocusSettings } from "./use-focus";

/** The preset the settings match, built-in first, then your own. */
export function activePreset(settings: FocusSettings, custom: readonly FocusPreset[]) {
  return presetFor(settings) ?? presetFor(settings, custom);
}

function PresetBlock({
  preset,
  active,
  disabled,
  compact,
  onPick,
  onRemove,
}: {
  preset: FocusPreset;
  active: boolean;
  disabled: boolean;
  compact: boolean;
  onPick: () => void;
  onRemove?: () => void;
}) {
  return (
    <li className="relative">
      <Button
        type="button"
        variant="outline"
        aria-pressed={active}
        disabled={disabled}
        onClick={onPick}
        className={cn(
          "size-full @max-xl/page:h-full flex-col items-start justify-start gap-0.5 rounded-lg text-left font-regular whitespace-normal",
          compact ? "px-2.5 py-2" : "p-3",
          active && "bg-accent-subtle hover:bg-accent-subtle-hover",
          onRemove && "pr-9",
        )}
      >
        <span className="flex w-full items-center gap-1.5 text-14 font-medium">
          <span className="truncate">{preset.name}</span>
          {active && <Check className="size-3.5 shrink-0 text-accent-primary" aria-label="In use" />}
        </span>
        <span className="text-12 text-secondary tabular-nums">{lengthsText(preset.settings)}</span>
        {!compact && preset.description && <span className="text-12 text-tertiary">{preset.description}</span>}
      </Button>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="absolute top-1.5 right-1.5"
          aria-label={`Remove ${preset.name}`}
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
    </li>
  );
}

/**
 * Every preset as a block: the built-in ones and the ones you saved. Picking one saves it as your
 * block lengths on the server, so every device uses it; a running block keeps its length and the
 * next one uses the new lengths.
 */
export function PresetPicker({
  settings,
  sub,
  compact = false,
  onPicked,
}: {
  settings: FocusSettings;
  sub: string;
  compact?: boolean;
  onPicked?: (preset: FocusPreset) => void;
}) {
  const save = useSaveFocusSettings();
  const custom = useCustomPresets(sub);
  const active = activePreset(settings, custom.presets);
  const all = [...FOCUS_PRESETS, ...custom.presets];
  const pick = (preset: FocusPreset) => save.mutate(preset.settings, { onSuccess: () => onPicked?.(preset) });

  return (
    <div className="flex flex-col gap-2">
      <ul
        aria-label="Presets"
        className={cn(
          "grid gap-2",
          compact ? "grid-cols-2" : "grid-cols-1 min-[30rem]:grid-cols-2 @2xl/page:grid-cols-4",
        )}
      >
        {all.map((preset) => (
          <PresetBlock
            key={preset.id}
            preset={preset}
            active={active?.id === preset.id}
            disabled={save.isPending}
            compact={compact}
            onPick={() => pick(preset)}
            onRemove={
              FOCUS_PRESETS.includes(preset)
                ? undefined
                : () => {
                    if (window.confirm(`Remove the preset ${preset.name}?`)) custom.remove(preset.id);
                  }
            }
          />
        ))}
      </ul>
      {save.isError && (
        <p className="text-12 text-danger-primary" role="alert">
          Not saved. Try again.
        </p>
      )}
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  bounds,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  bounds: { min: number; max: number };
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="block">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={bounds.min}
        max={bounds.max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

/** Your own lengths: use them now, and keep them as a preset of your own in this browser. */
export function CustomPresetCard({ settings, sub }: { settings: FocusSettings; sub: string }) {
  const save = useSaveFocusSettings();
  const custom = useCustomPresets(sub);
  const [focus, setFocus] = useState(String(settings.focus_min));
  const [rest, setRest] = useState(String(settings.break_min));
  const [long, setLong] = useState(String(settings.long_break_min));
  const [rounds, setRounds] = useState(String(settings.rounds));
  const [name, setName] = useState("");
  const [kept, setKept] = useState<string | null>(null);
  const parsed = FocusSettings.safeParse({
    focus_min: Number(focus),
    break_min: Number(rest),
    long_break_min: Number(long),
    rounds: Number(rounds),
  });
  const changed =
    parsed.success &&
    (["focus_min", "break_min", "long_break_min", "rounds"] as const).some((key) => parsed.data[key] !== settings[key]);

  return (
    <Section title="Custom">
      <form
        className="flex flex-col gap-3"
        aria-label="Custom lengths"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed.success) save.mutate(parsed.data);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <NumberField id="focus-min" label="Focus (min)" value={focus} bounds={FOCUS_MINUTES} onChange={setFocus} />
          <NumberField id="break-min" label="Break (min)" value={rest} bounds={BREAK_MINUTES} onChange={setRest} />
          <NumberField
            id="long-break-min"
            label="Long break (min)"
            value={long}
            bounds={LONG_BREAK_MINUTES}
            onChange={setLong}
          />
          <NumberField id="rounds" label="Long break after" value={rounds} bounds={FOCUS_ROUNDS} onChange={setRounds} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" disabled={!parsed.success || !changed || save.isPending}>
            Use these
          </Button>
          <span className="text-13 text-secondary" role="status">
            {!parsed.success
              ? `Focus ${FOCUS_MINUTES.min}-${FOCUS_MINUTES.max}, break ${BREAK_MINUTES.min}-${BREAK_MINUTES.max}, long break ${LONG_BREAK_MINUTES.min}-${LONG_BREAK_MINUTES.max} and not shorter than the break, rounds ${FOCUS_ROUNDS.min}-${FOCUS_ROUNDS.max}.`
              : save.isError
                ? "Not saved. Try again."
                : save.isSuccess && !changed
                  ? "Saved."
                  : ""}
          </span>
        </div>
      </form>
      <form
        className="flex flex-wrap items-end gap-2 pt-3"
        aria-label="Save as my preset"
        onSubmit={(event) => {
          event.preventDefault();
          if (!parsed.success) return;
          const ok = custom.save(name, parsed.data);
          setKept(ok ? "Saved to your presets in this browser." : "This browser would not keep it.");
          if (ok) setName("");
        }}
      >
        <div className="flex min-w-40 flex-1 flex-col gap-1.5">
          <Label htmlFor="preset-name" className="block">
            Preset name
          </Label>
          <Input
            id="preset-name"
            value={name}
            maxLength={40}
            placeholder={parsed.success ? lengthsText(parsed.data) : "My preset"}
            onChange={(event) => {
              setName(event.target.value);
              setKept(null);
            }}
          />
        </div>
        <Button type="submit" variant="outline" disabled={!parsed.success}>
          Save as my preset
        </Button>
        <p className="w-full text-12 text-secondary" role="status">
          {kept ?? (custom.full ? "Saving another replaces your oldest preset." : "")}
        </p>
      </form>
    </Section>
  );
}
