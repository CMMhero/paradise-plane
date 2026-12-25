import type { HostScreenApp } from "../../../host-lobby-tools";
import { safeHref } from "../../../lib/safe-href";
import { LOBBY_APPS, type LobbyAppId } from "../apps/lobby-apps";

/**
 * The Screen's tabs as plain data: what each tab shows, opening, closing, switching and moving
 * them, and reading them back from storage. The panel (screen-panel.tsx) only draws this.
 *
 * A tab shows one of four things: the start page (shortcuts), one of the lobby's work panels, a
 * Plaza app, or a host destination (a host page or an internal app) the host handed over. Nothing
 * else: there is no free URL. A saved destination is only shown again once the host lists it or
 * accepts it again (see screen-panel.tsx), so a stale or edited save cannot frame anything.
 */

/** The work panels a tab can hold (the Screen itself cannot hold a Screen). */
export const SCREEN_TOOLS = ["board", "create", "wiki", "links", "department", "nas", "inbox"] as const;
export type ScreenTool = (typeof SCREEN_TOOLS)[number];

export type ScreenTarget =
  | { kind: "start" }
  | { kind: "tool"; tool: ScreenTool }
  | { kind: "plaza"; app: LobbyAppId }
  | { kind: "page"; page: HostScreenApp };

export type ScreenTab = { id: string; target: ScreenTarget };
export type ScreenState = { tabs: readonly ScreenTab[]; active: string };

/** More tabs than this and the strip stops being readable in a side panel. */
export const MAX_TABS = 8;

let counter = 0;
const newId = () => `t${Date.now().toString(36)}${(counter++).toString(36)}`;

export const emptyScreen = (): ScreenState => {
  const tab = { id: newId(), target: { kind: "start" } as const };
  return { tabs: [tab], active: tab.id };
};

export const activeTab = (state: ScreenState): ScreenTab =>
  state.tabs.find((tab) => tab.id === state.active) ?? state.tabs[0]!;

/** Opens `target` in a new tab after the active one and switches to it. At the limit, replaces the active tab. */
export function openTab(state: ScreenState, target: ScreenTarget): ScreenState {
  if (state.tabs.length >= MAX_TABS) return navigate(state, target);
  const tab = { id: newId(), target };
  const at = state.tabs.findIndex((candidate) => candidate.id === state.active) + 1;
  const tabs = [...state.tabs.slice(0, at), tab, ...state.tabs.slice(at)];
  return { tabs, active: tab.id };
}

/** Shows `page` in the tab that already has it, else in a new one. */
export function openPageTab(state: ScreenState, page: HostScreenApp): ScreenState {
  const open = state.tabs.find(({ target }) => target.kind === "page" && target.page.url === page.url);
  return open ? switchTab(state, open.id) : openTab(state, { kind: "page", page });
}

let asked: string | null = null;
/** The address of a host destination to show when the Screen opens next (the Go to list). */
export const askScreen = (url: string) => void (asked = url);
export const takeAsked = (): string | null => {
  const url = asked;
  asked = null;
  return url;
};

/** Shows `target` in the active tab, as a browser does when you follow a link. */
export function navigate(state: ScreenState, target: ScreenTarget): ScreenState {
  const current = activeTab(state);
  return { ...state, tabs: state.tabs.map((tab) => (tab.id === current.id ? { ...tab, target } : tab)) };
}

export function switchTab(state: ScreenState, id: string): ScreenState {
  return state.tabs.some((tab) => tab.id === id) ? { ...state, active: id } : state;
}

/** Closes a tab; the one to its right (else left) becomes active. The last tab becomes a start page. */
export function closeTab(state: ScreenState, id: string): ScreenState {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  if (tabs.length === 0) return emptyScreen();
  const active = state.active === id ? tabs[Math.min(index, tabs.length - 1)]!.id : state.active;
  return { tabs, active };
}

/** Moves a tab `by` places (negative: left), clamped to the strip. */
export function moveTab(state: ScreenState, id: string, by: number): ScreenState {
  const from = state.tabs.findIndex((tab) => tab.id === id);
  if (from < 0) return state;
  const to = Math.max(0, Math.min(state.tabs.length - 1, from + by));
  if (to === from) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  tabs.splice(to, 0, state.tabs[from]!);
  return { ...state, tabs };
}

/** Moves the tab `id` to where `onto` is (drag and drop). */
export function dropTab(state: ScreenState, id: string, onto: string): ScreenState {
  const to = state.tabs.findIndex((tab) => tab.id === onto);
  const from = state.tabs.findIndex((tab) => tab.id === id);
  return to < 0 || from < 0 ? state : moveTab(state, id, to - from);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.slice(0, max) : null;

/** A host destination from untrusted data (storage, the host), or null when any part is off. */
export function readPage(value: unknown): HostScreenApp | null {
  if (!isRecord(value)) return null;
  const id = text(value.id, 200);
  const title = text(value.title, 200);
  const url = typeof value.url === "string" ? safeHref(value.url) : undefined;
  const group = value.group === "space" || value.group === "app" ? value.group : null;
  const frame = value.frame === "try" || value.frame === "never" ? value.frame : null;
  if (!id || !title || !url || !group || !frame) return null;
  const description = text(value.description, 300);
  const icon = typeof value.icon === "string" ? (safeHref(value.icon) ?? null) : null;
  return { id, title, url, group, frame, description, icon };
}

function readTarget(value: unknown): ScreenTarget | null {
  if (!isRecord(value)) return null;
  switch (value.kind) {
    case "start":
      return { kind: "start" };
    case "tool":
      return SCREEN_TOOLS.includes(value.tool as ScreenTool) ? { kind: "tool", tool: value.tool as ScreenTool } : null;
    case "plaza":
      return LOBBY_APPS.some((app) => app.id === value.app) ? { kind: "plaza", app: value.app as LobbyAppId } : null;
    case "page": {
      const page = readPage(value.page);
      return page ? { kind: "page", page } : null;
    }
    default:
      return null;
  }
}

/** Saved tabs back from storage; anything it cannot read is dropped, never trusted. */
export function readScreen(value: unknown): ScreenState {
  if (!isRecord(value) || !Array.isArray(value.tabs)) return emptyScreen();
  const tabs: ScreenTab[] = [];
  for (const raw of value.tabs.slice(0, MAX_TABS)) {
    const target = isRecord(raw) ? readTarget(raw.target) : null;
    const id = isRecord(raw) ? text(raw.id, 40) : null;
    if (target && id && !tabs.some((tab) => tab.id === id)) tabs.push({ id, target });
  }
  if (tabs.length === 0) return emptyScreen();
  const active = tabs.some((tab) => tab.id === value.active) ? (value.active as string) : tabs[0]!.id;
  return { tabs, active };
}

/** Whether a destination may load inside the Screen: an `https:`/`http:` URL on another origin that allows it. */
export function mayFrame(page: HostScreenApp, origin: string): boolean {
  if (page.frame !== "try" || page.url.startsWith("/")) return false;
  try {
    const url = new URL(page.url);
    // Same origin would let the frame reach the lobby's page through the sandbox's allow-same-origin.
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin !== origin;
  } catch {
    return false;
  }
}

/** An address that leaves the company: a full `http(s):` URL the host did not accept. Opened in a new tab only. */
export function externalUrl(input: string): string | null {
  const value = input.trim();
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(value)
    ? value
    : /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(value)
      ? `https://${value}`
      : null;
  if (!withScheme) return null;
  const href = safeHref(withScheme);
  return href && !href.startsWith("/") ? href : null;
}

/** Matches typed text against names the Screen knows (work panels, Plaza apps, listed destinations). */
export function matchByName<T extends { title: string }>(input: string, candidates: readonly T[]): T | null {
  const query = input.trim().toLowerCase();
  if (!query) return null;
  return (
    candidates.find((candidate) => candidate.title.toLowerCase() === query) ??
    candidates.find((candidate) => candidate.title.toLowerCase().startsWith(query)) ??
    null
  );
}

/**
 * The computer at a seat, as the action button's words, or null: desks (Monitor Office, Focus
 * Library) have a monitor and the training room's stage has the presenter's laptop. Sitting there
 * offers the Screen.
 */
export function computerAt(seat: { kind: string } | null): string | null {
  if (seat?.kind === "desk") return "Use the computer";
  if (seat?.kind === "podium") return "Open the presenter laptop";
  return null;
}
