import { roomsByFloor, type LobbyRoomId } from "@plaza/contracts";
import type { ComponentType } from "react";
import type { PlazaDestination } from "../../../data/destinations";
import type { HostDestination, HostDestinationPanel } from "../../../host-lobby-tools";
import { appForPath } from "../apps/lobby-apps";
import type { LobbyPanelId } from "../lobby-openers";
import { matchesQuery } from "../map-model";
import type { LobbyTool, ToolSection } from "./lobby-tools-panel";

/**
 * The "Go to" list as plain data: the lobby's panels, Plaza's pages (its own destinations list), the
 * host's pages (its own navigation, already without what this person may not open) and the rooms.
 * Everything a lobby panel can show opens there and the host's other pages open whole in the page
 * window; what neither can show opens in a new tab, so nobody loses their place. Nothing is listed by hand here except the panels that are about you.
 */

export type GoTo =
  | { kind: "path"; path: string }
  | { kind: "tool"; tool: ToolSection }
  | { kind: "panel"; panel: LobbyPanelId }
  | { kind: "room"; room: LobbyRoomId }
  /** The host's page, whole, in the page window. */
  | { kind: "page"; href: string }
  /** An internal app in a tab of the Screen. */
  | { kind: "screen"; url: string }
  /** A new tab. */
  | { kind: "href"; href: string };

export type GoToEntry = {
  id: string;
  label: string;
  detail: string | null;
  icon: ComponentType<{ className?: string }> | null;
  /** An emoji instead of an icon (the rooms). */
  emoji?: string;
  keywords: string;
  goTo: GoTo;
};
/** A folded group shows its heading only, until it is opened or a search finds something in it. */
export type GoToGroup = { title: string; entries: readonly GoToEntry[]; folded?: boolean };

type Input = {
  /** The panels about you, in order. */
  yours: readonly { panel: LobbyPanelId; label: string; icon: ComponentType<{ className?: string }> }[];
  tools: readonly LobbyTool[];
  /** Plaza's pages that are switched on for this person. */
  plaza: readonly PlazaDestination[];
  plazaIcon: (area: string) => ComponentType<{ className?: string }> | null;
  /** A Plaza path as an address for a new tab. */
  plazaHref: (path: string) => string;
  host: readonly HostDestination[];
  /** Direct messages run here. */
  messages: boolean;
  /** The host shows its pages in the lobby (`HostPage`). */
  pages: boolean;
  room: LobbyRoomId | null;
};

const toolOf = (panel: HostDestinationPanel): ToolSection | null =>
  panel === "messages" || panel === "screen" ? null : panel;

/** Where a host page opens: its lobby panel when that one is served here, else whole in the page window, else a new tab. */
export function hostGoTo(
  page: HostDestination,
  { tools, messages, pages }: Pick<Input, "tools" | "messages" | "pages">,
): GoTo {
  if (page.panel === "messages" && messages) return { kind: "panel", panel: "messages" };
  if (page.panel === "screen" && tools.some((entry) => entry.id === "screen"))
    return { kind: "screen", url: page.href };
  const tool = page.panel ? toolOf(page.panel) : null;
  if (tool && tools.some((entry) => entry.id === tool)) return { kind: "tool", tool };
  return { kind: pages && !page.newTab && page.href.startsWith("/") ? "page" : "href", href: page.href };
}

export function goToGroups(input: Input): GoToGroup[] {
  const { tools, host } = input;
  const hosted = host.map((page) => ({ page, goTo: hostGoTo(page, input) }));
  // A tool the host's own list already leads to is not listed a second time.
  const covered = new Set(hosted.flatMap(({ goTo }) => (goTo.kind === "tool" ? [goTo.tool] : [])));
  const groups: { title: string; entries: GoToEntry[]; folded?: boolean }[] = [
    {
      title: "Yours",
      entries: input.yours.map(({ panel, label, icon }) => ({
        id: `yours:${panel}`,
        label,
        detail: null,
        icon,
        keywords: "me my",
        goTo: { kind: "panel", panel },
      })),
    },
    {
      title: "Work panels",
      entries: tools
        .filter((tool) => tool.id !== "goto" && !covered.has(tool.id))
        .map((tool) => ({
          id: `tool:${tool.id}`,
          label: tool.label,
          detail: tool.blurb,
          icon: tool.icon,
          keywords: "",
          goTo: { kind: "tool", tool: tool.id },
        })),
    },
  ];
  for (const { page, goTo } of hosted) {
    let group = groups.find((one) => one.title === page.group);
    if (!group) groups.push((group = { title: page.group, entries: [], folded: page.folded }));
    group.entries.push({
      id: `host:${page.id}`,
      label: page.label,
      detail: page.detail ?? null,
      icon: page.icon ?? null,
      keywords: (page.keywords ?? []).join(" "),
      goTo,
    });
  }
  groups.push(
    {
      title: "Plaza",
      entries: input.plaza
        .filter((page) => page.area !== "lobby")
        .map((page) => ({
          id: `plaza:${page.key}`,
          label: page.label,
          detail: null,
          icon: input.plazaIcon(page.area),
          keywords: page.keywords.join(" "),
          goTo: appForPath(page.path)
            ? { kind: "path", path: page.path }
            : { kind: "href", href: input.plazaHref(page.path) },
        })),
    },
    {
      title: "Rooms",
      entries: [...roomsByFloor()].reverse().flatMap(({ floor, rooms }) =>
        rooms
          .filter((room) => room.id !== input.room)
          .map((room) => ({
            id: `room:${room.id}`,
            label: room.name,
            detail: floor.name,
            icon: null,
            emoji: room.emoji,
            keywords: "room walk",
            goTo: { kind: "room" as const, room: room.id },
          })),
      ),
    },
  );
  // The folded ones (departments, settings) last, under everything that shows at a glance.
  const filled = groups.filter((group) => group.entries.length > 0);
  return [...filled.filter((group) => !group.folded), ...filled.filter((group) => group.folded)];
}

/** The groups with only what matches `query` (every word, anywhere in the name, the group or its other words). */
export function searchGoTo(groups: readonly GoToGroup[], query: string): GoToGroup[] {
  if (!query.trim()) return [...groups];
  return groups.flatMap((group) => {
    const entries = group.entries.filter((entry) =>
      matchesQuery(`${entry.label} ${group.title} ${entry.detail ?? ""} ${entry.keywords}`, query),
    );
    return entries.length > 0 ? [{ title: group.title, entries }] : [];
  });
}
