import type { FocusItemList } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SELECT_NONE } from "../../components/ui/select";

export const fieldClass =
  "h-10 w-full rounded-md bg-layer-transparent-hover px-3 text-14 outline-none hover:bg-layer-transparent-active max-sm:text-16 sm:h-9 focus-visible:ring-2 focus-visible:ring-accent-strong disabled:opacity-50";

/** The person's open Space work items, plus "none". A Radix select, so the list looks the same everywhere. */
export function WorkItemSelect({
  id,
  label,
  items,
  value,
  onChange,
  noneLabel = "No work item",
  disabled,
  className,
}: {
  id: string;
  label: string;
  /** Undefined while loading or when Space did not answer. */
  items: FocusItemList | undefined;
  value: string;
  onChange: (issueId: string) => void;
  noneLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} className="block">
        {label}
      </Label>
      <Select
        value={value === "" ? SELECT_NONE : value}
        disabled={disabled}
        onValueChange={(next) => onChange(next === SELECT_NONE ? "" : next)}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SELECT_NONE}>{noneLabel}</SelectItem>
          {items?.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.ref} · {item.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {items === undefined ? <p className="text-12 text-secondary">Work items unavailable.</p> : null}
    </div>
  );
}
