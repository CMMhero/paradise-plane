import type { FocusItemList } from "@plaza/contracts";
import { cn } from "../../lib/utils";

export const fieldClass =
  "h-10 w-full rounded-lg border bg-surface-1 px-3 text-14 outline-none max-sm:text-16 sm:h-9 focus-visible:ring-3 focus-visible:ring-accent-strong/50 disabled:opacity-50";

/** The person's open Space work items, plus "none". A native select: it works with every keyboard and screen reader. */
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
      <label htmlFor={id} className="text-13 font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
      >
        <option value="">{noneLabel}</option>
        {items?.map((item) => (
          <option key={item.id} value={item.id}>
            {item.ref} · {item.name}
          </option>
        ))}
      </select>
      {items === undefined ? <p className="text-12 text-secondary">Work items unavailable.</p> : null}
    </div>
  );
}
