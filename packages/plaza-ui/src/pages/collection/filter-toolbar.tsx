import { useId, useState, type ReactNode } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Switch } from "../../components/ui/switch";
import { cn } from "../../lib/utils";
import type { OwnedMode } from "./filter-state";

export type ChipOption<V extends string> = { value: V; label: string; color?: string };

/** One toggle chip: `aria-pressed` carries the state, an optional colour dot carries the rarity. */
export function Chip({
  pressed,
  onClick,
  color,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  color?: string;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "gap-1.5 rounded-full px-3 text-13",
        pressed ? "border-accent-strong bg-accent-subtle font-medium text-primary" : "text-secondary",
      )}
    >
      {color && <span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />}
      {children}
    </Button>
  );
}

/** A labelled row of multi-select chips. */
export function ChipGroup<V extends string>({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: readonly ChipOption<V>[];
  selected: readonly V[];
  onChange: (next: V[]) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-1.5"
      data-testid={`filter-${label.toLowerCase()}`}
    >
      <span className="mr-1 text-12 font-semibold text-secondary">{label}</span>
      {options.map((option) => (
        <Chip
          key={option.value}
          color={option.color}
          pressed={selected.includes(option.value)}
          onClick={() =>
            onChange(
              selected.includes(option.value)
                ? selected.filter((v) => v !== option.value)
                : [...selected, option.value],
            )
          }
        >
          {option.label}
        </Chip>
      ))}
    </div>
  );
}

/** The sort picker. */
export function SortSelect<V extends string>({
  value,
  onChange,
  options,
}: {
  value: V;
  onChange: (next: V) => void;
  options: readonly ChipOption<V>[];
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as V)}>
      <SelectTrigger aria-label="Sort by" size="sm" className="w-auto">
        <span className="text-secondary">Sort:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The shared toolbar: search, "Show unlocked only", reset with a count badge, a results line in an aria-live
 * region, and the section's own controls (`children`) in a panel that is always open from `sm` and a
 * collapsible sheet-style block on a phone. Sticky so it stays in reach while a long list scrolls.
 */
export function FilterBar({
  label,
  text,
  onText,
  owned,
  onOwned,
  active,
  onReset,
  summary,
  children,
  sort,
}: {
  label: string;
  text: string;
  onText: (next: string) => void;
  owned: OwnedMode;
  onOwned: (next: OwnedMode) => void;
  active: number;
  onReset: () => void;
  summary: string;
  children?: ReactNode;
  sort?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const panelId = useId();
  const unlockedId = useId();
  return (
    <div
      role="search"
      aria-label={label}
      data-testid="filter-bar"
      className="sticky top-0 z-10 flex flex-col gap-2 rounded-xl border bg-surface-1/95 p-2.5 backdrop-blur"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-40 flex-1">
          <Label htmlFor={searchId} className="sr-only">
            Search {label.toLowerCase()}
          </Label>
          <Input
            id={searchId}
            type="search"
            value={text}
            onChange={(e) => onText(e.target.value)}
            placeholder="Search name, type, tags, collection"
            autoComplete="off"
            maxLength={80}
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch id={unlockedId} checked={owned === "owned"} onCheckedChange={(on) => onOwned(on ? "owned" : "all")} />
          <Label htmlFor={unlockedId} className="text-13">
            Show unlocked only
          </Label>
        </div>
        <Button
          variant="outline"
          className="sm:hidden"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          Filters
          {active > 0 && <Badge className="ml-1.5">{active}</Badge>}
        </Button>
        <Button variant="ghost" onClick={onReset} disabled={active === 0} data-testid="filter-reset">
          Reset
          {active > 0 && (
            <Badge variant="secondary" className="ml-1.5 max-sm:hidden" aria-label={`${active} filters on`}>
              {active}
            </Badge>
          )}
        </Button>
      </div>
      <div id={panelId} className={cn("flex-col gap-2.5", open ? "flex" : "hidden", "sm:flex")}>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip pressed={owned === "missing"} onClick={() => onOwned(owned === "missing" ? "all" : "missing")}>
            Not owned
          </Chip>
          {sort}
        </div>
        {children}
      </div>
      <p role="status" aria-live="polite" data-testid="filter-count" className="text-12 text-secondary tabular-nums">
        {summary}
      </p>
    </div>
  );
}

/** What the list shows when nothing matches. */
export function EmptyFilter({ onClear, what = "items" }: { onClear: () => void; what?: string }) {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center"
      data-testid="filter-empty"
    >
      <p className="text-14 font-medium">No {what} match these filters.</p>
      <Button variant="outline" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
