import { ChevronRight, ExternalLink, Search, Settings, Shirt, Sparkles, Backpack } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { PLAZA_DESTINATIONS } from "../../../data/destinations";
import { ICONS, plazaNav } from "../../../data/nav";
import { useHostLobbyTools } from "../../../host-lobby-tools";
import { useFeatures } from "../../../hooks/use-features";
import { safeHref } from "../../../lib/safe-href";
import { cn } from "../../../lib/utils";
import { usePlazaLocation } from "../../../plaza-context";
import { useLobbyOpeners, type LobbyOpeners } from "../lobby-openers";
import { goToGroups, searchGoTo, type GoTo, type GoToEntry, type GoToGroup } from "./go-to-list";
import { useLobbyTools } from "./lobby-tools-panel";
import { askScreen } from "./screen-tabs";

/**
 * "Go to": every page and room this person may open, with a search, on the work computers, the
 * screens by the lifts and the Apps menu. A page with a lobby panel opens there, a page of the host
 * opens whole in the page window, and what neither can show opens in a new tab (marked). See go-to-list.ts for what is on it.
 */

const YOURS = [
  { panel: "look", label: "Your look", icon: Shirt },
  { panel: "showcase", label: "Showcase", icon: Sparkles },
  { panel: "inventory", label: "Inventory", icon: Backpack },
  { panel: "settings", label: "Lobby settings", icon: Settings },
] as const;

const plazaIcon = (area: string) => {
  const nav = plazaNav.find((item) => item.key === area);
  return nav ? ICONS[nav.icon] : null;
};

/** Opens `goTo` in the lobby. A new tab is the link's own business (`href`). */
export function follow(goTo: GoTo, openers: LobbyOpeners): void {
  switch (goTo.kind) {
    case "path":
      return openers.openPath(goTo.path);
    case "tool":
      return openers.openTool(goTo.tool);
    case "panel":
      return openers.openPanel(goTo.panel);
    case "room":
      return openers.goToRoom(goTo.room);
    case "page":
      return openers.openPage?.(goTo.href);
    case "screen":
      askScreen(goTo.url);
      return openers.openTool("screen");
    case "href":
      return;
  }
}

function Row({ entry, openers }: { entry: GoToEntry; openers: LobbyOpeners }) {
  const { goTo, icon: Icon } = entry;
  const body: ReactNode = (
    <>
      <span aria-hidden className="grid size-5 shrink-0 place-items-center text-16 text-secondary">
        {entry.emoji ?? (Icon && <Icon className="size-4" />)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-14 font-medium">{entry.label}</span>
        {entry.detail && <span className="truncate text-12 font-regular text-secondary">{entry.detail}</span>}
      </span>
    </>
  );
  const look = "h-auto min-h-10 w-full justify-start gap-2.5 px-2.5 py-1.5 text-left pointer-coarse:min-h-11";
  if (goTo.kind !== "href")
    return (
      <Button variant="ghost" className={look} data-go-to={entry.id} onClick={() => follow(goTo, openers)}>
        {body}
      </Button>
    );
  const href = safeHref(goTo.href);
  if (!href) return null;
  return (
    <Button variant="ghost" className={look} asChild>
      <a href={href} target="_blank" rel="noopener" data-go-to={entry.id}>
        {body}
        <ExternalLink className="size-3.5 shrink-0 text-tertiary" aria-hidden />
        <span className="sr-only">Opens in a new tab</span>
      </a>
    </Button>
  );
}

function Rows({ group, openers }: { group: GoToGroup; openers: LobbyOpeners }) {
  return (
    <ul className="grid gap-0.5 @md:grid-cols-2">
      {group.entries.map((entry) => (
        <li key={entry.id} className="min-w-0">
          <Row entry={entry} openers={openers} />
        </li>
      ))}
    </ul>
  );
}

/** A department or a settings page list: its rows are made when it is opened. */
function Fold({ group, openers }: { group: GoToGroup; openers: LobbyOpeners }) {
  const [open, setOpen] = useState(false);
  const rows = useId();
  return (
    <section aria-label={group.title}>
      <Button
        variant="ghost"
        className="h-auto min-h-10 w-full justify-start gap-2.5 px-2.5 py-1.5 text-left pointer-coarse:min-h-11"
        aria-expanded={open}
        aria-controls={open ? rows : undefined}
        data-go-to={`fold:${group.title}`}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight className={cn("size-4 shrink-0 text-secondary", open && "rotate-90")} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-14 font-medium">{group.title}</span>
      </Button>
      {open && (
        <div id={rows} className="pl-4">
          <Rows group={group} openers={openers} />
        </div>
      )}
    </section>
  );
}

export function GoToPanel() {
  const openers = useLobbyOpeners();
  const host = useHostLobbyTools()?.destinations;
  const tools = useLobbyTools();
  const features = useFeatures();
  const { href } = usePlazaLocation();
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const { messages, room } = openers;
  const pages = openers.openPage !== null;
  const groups = useMemo(
    () =>
      goToGroups({
        yours: YOURS,
        tools,
        plaza: PLAZA_DESTINATIONS.filter((page) => page.features.some((key) => features.isOn(key))),
        plazaIcon,
        plazaHref: href,
        host: host ?? [],
        messages,
        pages,
        room,
      }),
    [tools, features, href, host, messages, pages, room],
  );
  const shown = searchGoTo(groups, query);

  const rows = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-go-to]") ?? [])];
  /** Arrows walk the rows from the search box and back; Enter in the box takes the first one. */
  const onKeyDown = (event: KeyboardEvent) => {
    const at = rows().indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = rows()[Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1))];
      next?.focus();
      next?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && at < 0 && query.trim()) {
      event.preventDefault();
      rows()[0]?.click();
    }
  };

  return (
    <div data-lobby-app className="@container flex flex-col gap-3 p-4 pt-1 max-sm:px-3" onKeyDown={onKeyDown}>
      <div className="sticky top-0 z-10 -mx-1 bg-surface-1 px-1 py-1.5">
        <Search
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-tertiary"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search pages and rooms"
          aria-label="Search pages and rooms"
          autoComplete="off"
          className="pl-9"
        />
      </div>
      <div ref={list} className="flex flex-col gap-4">
        {shown
          .filter((group) => !group.folded)
          .map((group) => (
            <section key={group.title} aria-label={group.title} className="flex flex-col gap-1">
              <h3 className="px-2.5 text-12 font-semibold text-secondary">{group.title}</h3>
              <Rows group={group} openers={openers} />
            </section>
          ))}
        <div className="flex flex-col gap-0.5">
          {shown
            .filter((group) => group.folded)
            .map((group) => (
              <Fold key={group.title} group={group} openers={openers} />
            ))}
        </div>
        {shown.length === 0 && (
          <p className="px-2.5 text-13 text-secondary" role="status">
            No page or room matches "{query.trim()}".
          </p>
        )}
      </div>
    </div>
  );
}
