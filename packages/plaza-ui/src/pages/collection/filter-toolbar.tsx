import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Skeleton } from "../../components/ui/skeleton";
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
        pressed ? "border-transparent bg-accent-subtle font-medium text-accent-primary" : "text-secondary",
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
      <span className="w-full text-12 font-semibold text-secondary">{label}</span>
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
      <SelectTrigger aria-label="Sort by" size="sm" className="w-auto shrink-0 max-sm:h-11">
        <span className="text-secondary @max-xl/page:hidden @max-[545px]/cb-hub:hidden">Sort:</span>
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
 * The shared toolbar, the same for every list: one row with search, sort and a Filters button (with the count of
 * filters on). Every other control (show all / unlocked / not owned, `extra` toggles and the section's chip groups
 * in `children`) lives in a side sheet, so the page itself stays quiet. A small results line sits underneath.
 * Not sticky: it scrolls away with the list.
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
  extra,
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
  /** The sort picker, shown in the main row. */
  sort?: ReactNode;
  /** Extra on / off chips, shown next to the owned choice in the sheet. */
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const searchId = useId();
  return (
    <div role="search" aria-label={label} data-testid="filter-bar" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Label htmlFor={searchId} className="sr-only">
            Search {label.toLowerCase()}
          </Label>
          <Input
            id={searchId}
            type="search"
            value={text}
            onChange={(e) => onText(e.target.value)}
            placeholder={`Search ${label.toLowerCase()}`}
            autoComplete="off"
            maxLength={80}
            className="max-sm:h-11"
          />
        </div>
        {sort}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              className="shrink-0 max-sm:h-11"
              data-testid="filter-open"
              aria-label={active > 0 ? `Filters, ${active} on` : "Filters"}
            >
              <SlidersHorizontal />
              <span className="@max-xl/page:hidden @max-[545px]/cb-hub:hidden">Filters</span>
              {active > 0 && <Badge className="ml-0.5">{active}</Badge>}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="gap-0" data-testid="filter-sheet">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>{summary || `Filter ${label.toLowerCase()}`}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
              <div role="group" aria-label="Show" className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-12 font-semibold text-secondary">Show</span>
                <Chip pressed={owned === "all"} onClick={() => onOwned("all")}>
                  All
                </Chip>
                <Chip pressed={owned === "owned"} onClick={() => onOwned(owned === "owned" ? "all" : "owned")}>
                  Unlocked
                </Chip>
                <Chip pressed={owned === "missing"} onClick={() => onOwned(owned === "missing" ? "all" : "missing")}>
                  Not owned
                </Chip>
                {extra}
              </div>
              {children}
            </div>
            <SheetFooter className="flex-row gap-2">
              <Button
                variant="outline"
                className="max-sm:h-11 flex-1"
                onClick={onReset}
                disabled={active === 0}
                data-testid="filter-reset"
              >
                Reset
              </Button>
              <Button className="max-sm:h-11 flex-1" onClick={() => setOpen(false)}>
                Done
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
      <p role="status" aria-live="polite" data-testid="filter-count" className="text-12 text-secondary tabular-nums">
        {summary}
      </p>
    </div>
  );
}

/** The toolbar's place while its list loads: the same row and results line, so the book under it does not move. */
export function FilterBarPlaceholder({ label }: { label: string }) {
  return (
    <div
      aria-busy="true"
      aria-label={`${label}, loading`}
      role="search"
      data-testid="filter-bar-placeholder"
      className="flex flex-col gap-2"
    >
      <Skeleton className="h-11 rounded-lg bg-layer-1 sm:h-9" />
      <p className="text-12 text-secondary">Loading…</p>
    </div>
  );
}

/** What the list shows when nothing matches. */
export function EmptyFilter({ onClear, what = "items" }: { onClear: () => void; what?: string }) {
  return (
    <div
      className="flex flex-col items-center gap-3 rounded-xl bg-layer-transparent-hover p-8 text-center"
      data-testid="filter-empty"
    >
      <p className="text-14 font-medium">No {what} match these filters.</p>
      <Button variant="outline" onClick={onClear}>
        Clear filters
      </Button>
    </div>
  );
}
