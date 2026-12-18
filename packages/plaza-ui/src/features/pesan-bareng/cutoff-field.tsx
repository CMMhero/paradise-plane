import { useId } from "react";
import { Button } from "../../components/ui/button";
import { fieldClass } from "../common/work-item-select";
import { addMinutesInput } from "./jakarta";

const CHIPS = [
  { minutes: 15, label: "+15 min" },
  { minutes: 30, label: "+30 min" },
  { minutes: 60, label: "+1 h" },
] as const;

/**
 * Cutoff as a Jakarta wall-time input (WIB, UTC+7, whatever the browser's zone) with quick chips.
 * `getBase` gives the instant the chips add to: now when opening an order, the current cutoff when extending.
 */
export function CutoffField({
  label = "Cutoff (WIB)",
  value,
  onChange,
  getBase,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  getBase: () => Date;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-14 font-medium">
        {label}
      </label>
      <input
        id={id}
        type="datetime-local"
        value={value}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
      />
      <div className="flex flex-wrap items-center gap-2">
        {CHIPS.map((chip) => (
          <Button
            key={chip.minutes}
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onChange(addMinutesInput(getBase(), chip.minutes))}
          >
            {chip.label}
          </Button>
        ))}
      </div>
      <p id={`${id}-hint`} className="text-12 text-secondary">
        Jakarta time. People can add items until then.
      </p>
    </div>
  );
}
