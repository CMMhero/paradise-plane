import { cn } from "../../lib/utils";
import { Label } from "../ui/label";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";

/** Radio-style list: one option is picked, with arrow keys moving between them (Radix RadioGroup). */
export function Options({
  name,
  options,
  value,
  onChange,
  disabled,
  mark,
}: {
  name: string;
  options: { id: string; text: string; hint?: string }[];
  value: string | null;
  onChange: (id: string) => void;
  disabled: boolean;
  mark?: (id: string) => "right" | "wrong" | null;
}) {
  return (
    <RadioGroup
      name={name}
      value={value ?? ""}
      onValueChange={onChange}
      disabled={disabled}
      className="flex flex-col gap-2"
    >
      {options.map((option) => {
        const state = mark?.(option.id) ?? null;
        return (
          <Label
            key={option.id}
            className={cn(
              "cursor-pointer items-start gap-3 rounded-lg bg-layer-transparent-hover p-3 text-14 leading-normal font-regular has-focus-visible:ring-2 has-focus-visible:ring-accent-strong has-disabled:cursor-default",
              value === option.id && "bg-accent-subtle",
              state === "right" && "bg-success-subtle",
              state === "wrong" && "bg-danger-subtle",
            )}
          >
            <RadioGroupItem value={option.id} className="mt-0.5" />
            <span className="flex flex-col">
              <span>{option.text}</span>
              {option.hint && <span className="text-12 text-secondary">{option.hint}</span>}
            </span>
          </Label>
        );
      })}
    </RadioGroup>
  );
}
