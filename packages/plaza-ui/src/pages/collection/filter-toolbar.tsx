import { useId, useState, type ReactNode } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../components/ui/sheet";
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
        "gap-1.5 rounded-full px-3 text-13 max-sm:h-11",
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
 * The shared toolbar: search, a results line in an aria-live region, and every other control (unlocked only,
 * not owned, sort, reset and the section's own chips in `children`). From `sm` the controls sit inline. On a
 * phone they collapse behind one "Filters" button (with the active count) into a bottom sheet, so the bar is one
 * row. Sticky so it stays in reach while a long list scrolls.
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
  const unlockedId = useId();
  const sheetUnlockedId = useId();
  const unlocked = (id: string) => (
    <div className="flex min-h-11 items-center gap-2 sm:min-h-0">
      <Switch id={id} checked={owned === "owned"} onCheckedChange={(on) => onOwned(on ? "owned" : "all")} />
      <Label htmlFor={id} className="text-13">
        Show unlocked only
      </Label>
    </div>
  );
  const rows = (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip pressed={owned === "missing"} onClick={() => onOwned(owned === "missing" ? "all" : "missing")}>
          Not owned
        </Chip>
        {sort}
      </div>
      {children}
    </>
  );
  return (
    <div
      role="search"
      aria-label={label}
      data-testid="filter-bar"
      className="sticky top-0 z-10 flex flex-col gap-2 rounded-xl border bg-surface-1/95 p-2.5 backdrop-blur"
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 sm:min-w-40">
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
            className="max-sm:h-11"
          />
        </div>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" className="shrink-0 max-sm:h-11 sm:hidden">
              Filters
              {active > 0 && <Badge className="ml-1.5">{active}</Badge>}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="gap-0 sm:hidden" data-testid="filter-sheet">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>{summary || `Filter ${label.toLowerCase()}`}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-3 px-4 pb-2">
              {unlocked(sheetUnlockedId)}
              {rows}
            </div>
            <SheetFooter className="flex-row gap-2">
              <Button variant="outline" className="max-sm:h-11 flex-1" onClick={onReset} disabled={active === 0}>
                Reset
              </Button>
              <Button className="max-sm:h-11 flex-1" onClick={() => setOpen(false)}>
                Done
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
        <div className="hidden items-center gap-2 sm:flex">
          {unlocked(unlockedId)}
          <Button variant="ghost" onClick={onReset} disabled={active === 0} data-testid="filter-reset">
            Reset
            {active > 0 && (
              <Badge variant="secondary" className="ml-1.5" aria-label={`${active} filters on`}>
                {active}
              </Badge>
            )}
          </Button>
        </div>
      </div>
      <div className="hidden flex-col gap-2.5 sm:flex">{rows}</div>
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
