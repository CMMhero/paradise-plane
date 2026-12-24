import { Search } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip";
import { cn } from "../../lib/utils";
import { matchesQuery } from "./map-model";
import { nextRow } from "./menu-nav";

/**
 * The one menu of the lobby (Apps, the rooms): the same surface, section titles, icon column and
 * row height, the key on the right, a search box when the list is long. It opens from its own
 * button, stays on screen (Radix moves it), and works from the keyboard: type to search, arrows to
 * move, Enter to pick, Esc to close.
 */

/** A key on a small cap, as menus, tooltips and the bar show it. */
export function KeyCap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      aria-hidden
      data-key-cap
      className={cn(
        "inline-grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-[5px] bg-layer-transparent-active px-1 [font-family:inherit] text-[11px] leading-none font-medium text-secondary",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** A tooltip's text with its key beside it. */
export const keyed = (text: string, key: string | null | undefined): ReactNode =>
  key ? (
    <span className="inline-flex items-center gap-2">
      {text}
      <KeyCap className="bg-white/20 text-inverse">{key}</KeyCap>
    </span>
  ) : (
    text
  );

export type MenuItem = {
  id: string;
  label: string;
  /** A second, quieter line. */
  detail?: string;
  icon: ReactNode;
  /** The key that does the same. */
  keys?: string | null;
  /** On the right, before the key: a count, a state. */
  end?: ReactNode;
  disabled?: boolean;
  /** Where you are, or what is open. */
  current?: "location" | "true";
  onPick: () => void;
};

export type MenuSection = {
  id: string;
  title: string;
  items: readonly MenuItem[];
  /** Rows (the default), rows in two columns, or a strip of small tiles (the recent ones). */
  as?: "rows" | "columns" | "tiles";
  /** A repeat of items further down: left out of a search. */
  repeat?: boolean;
};

const PLATE =
  "grid size-8 shrink-0 place-items-center rounded-lg bg-layer-transparent-hover text-18 leading-none text-secondary [&_svg]:size-4.5";

function Row({ item, tile }: { item: MenuItem; tile: boolean }) {
  return (
    <Button
      variant="ghost"
      data-menu-row
      disabled={item.disabled}
      aria-current={item.current}
      onClick={item.onPick}
      className={cn(
        "h-auto w-full rounded-lg font-regular text-primary whitespace-normal max-sm:h-auto",
        "focus-visible:bg-layer-transparent-hover focus-visible:ring-inset",
        tile
          ? "flex-col gap-1 px-1 py-1.5 text-12"
          : "min-h-10 justify-start gap-2.5 px-1.5 py-1 text-left text-13 max-sm:min-h-11 pointer-coarse:min-h-11",
        item.current && "bg-accent-subtle disabled:opacity-100",
      )}
    >
      <span aria-hidden className={cn(PLATE, item.current && "bg-transparent")}>
        {item.icon}
      </span>
      <span className={cn("min-w-0", !tile && "flex-1")}>
        <span className={cn("block font-medium", tile ? "line-clamp-1" : "truncate")}>{item.label}</span>
        {item.detail && !tile && <span className="block truncate text-12 text-secondary">{item.detail}</span>}
      </span>
      {!tile && item.end}
      {!tile && item.keys && <KeyCap>{item.keys}</KeyCap>}
    </Button>
  );
}

/** The menu's body: search, then the sections. */
export function MenuBody({
  label,
  sections,
  search,
  keyboard = true,
}: {
  label: string;
  sections: readonly MenuSection[];
  /** The search box's placeholder; without it there is no search. */
  search?: string;
  /** A keyboard is at hand: the search box takes focus when the menu opens. */
  keyboard?: boolean;
}) {
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLElement>(null);
  const id = useId();
  const looking = query.trim() !== "";
  const shown = useMemo(
    () =>
      sections
        .map((section) => ({
          ...section,
          items: looking
            ? section.repeat
              ? []
              : section.items.filter((item) => matchesQuery(`${item.label} ${item.detail ?? ""}`, query))
            : section.items,
        }))
        .filter((section) => section.items.length > 0),
    [sections, looking, query],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const rows = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[data-menu-row]:not(:disabled)") ?? [])];
    const field = event.target instanceof HTMLInputElement ? event.target : null;
    if (field) {
      if (event.key === "Enter") {
        event.preventDefault();
        rows[0]?.click();
        return;
      }
      // In the box, Left, Right, Home and End move the caret.
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    }
    const at = rows.indexOf(event.target as HTMLButtonElement);
    const input = ref.current?.querySelector<HTMLInputElement>("[data-menu-search]");
    if (!field && input && event.key.length === 1 && event.key !== " ") {
      // Typing on a row carries on in the search box: the character lands there.
      input.focus();
      return;
    }
    const next = nextRow(
      rows.map((row) => row.getBoundingClientRect()),
      at,
      event.key,
    );
    if (next === null) return;
    event.preventDefault();
    rows[next]?.focus();
  };

  return (
    <section ref={ref} aria-label={label} className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      {search && (
        <div className="relative shrink-0 border-b border-subtle">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-tertiary"
          />
          <Input
            data-menu-search
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={search}
            aria-label={search}
            autoComplete="off"
            autoFocus={keyboard}
            className="h-11 rounded-none border-0 bg-transparent pr-3 pl-10 text-13 focus-visible:ring-0 sm:h-11"
          />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5" data-menu-list>
        {shown.length === 0 && (
          <p className="px-2 py-6 text-center text-13 text-secondary" role="status">
            Nothing matches.
          </p>
        )}
        {shown.map((section) => (
          <div key={section.id} className="not-first:mt-1.5">
            <h2 id={`${id}-${section.id}`} className="px-1.5 pt-1.5 pb-1 text-12 font-medium text-secondary">
              {section.title}
            </h2>
            <ul
              aria-labelledby={`${id}-${section.id}`}
              className={cn(
                "grid",
                section.as === "tiles" ? "grid-cols-4" : section.as === "columns" && "gap-x-1 sm:grid-cols-2",
              )}
            >
              {section.items.map((item) => (
                <li key={item.id} className="min-w-0">
                  <Row item={item} tile={section.as === "tiles"} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The menu on its button (`children`, a button that forwards its ref and props). */
export function LobbyMenu({
  open,
  onOpenChange,
  hint,
  side = "bottom",
  align = "start",
  className,
  children,
  ...body
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button's tooltip. */
  hint: ReactNode;
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  className?: string;
  children: ReactElement;
} & Parameters<typeof MenuBody>[0]) {
  const [tip, setTip] = useState(false);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* No tooltip over the menu it opened; the button stays the same element, so it keeps its focus and place. */}
      <Tooltip open={tip && !open} onOpenChange={setTip}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>{children}</PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
      </Tooltip>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={8}
        data-lobby-menu
        className={cn(
          "flex max-h-[min(44rem,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl p-0",
          className,
        )}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const content = event.currentTarget as HTMLElement | null;
          const first =
            (body.keyboard !== false && content?.querySelector<HTMLElement>("[data-menu-search]")) ||
            content?.querySelector<HTMLElement>("[data-menu-row]:not(:disabled)");
          first?.focus({ preventScroll: true });
        }}
        // The keys go back to the room (or into the panel it opened), not to the button.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <MenuBody {...body} />
      </PopoverContent>
    </Popover>
  );
}
