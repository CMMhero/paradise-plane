import type { LobbyRoomId } from "@plaza/contracts";
import { createContext, useContext, type MouseEvent } from "react";
import type { ToolSection } from "./boards/lobby-tools-panel";

/** The lobby's own panels a list inside a panel can switch to. */
export type LobbyPanelId = "look" | "showcase" | "inventory" | "settings" | "messages";

/**
 * How something inside a lobby panel opens another one (the "Go to" list): each replaces the panel
 * that shows now, so the room stays where it is and Back closes it. Provided by the lobby page.
 */
export type LobbyOpeners = {
  /** A Plaza page in the side panel. */
  openPath: (path: string) => void;
  openTool: (tool: ToolSection) => void;
  openPanel: (panel: LobbyPanelId) => void;
  /** A page of the host in the page window. Null: the host shows none here, so its links open a tab. */
  openPage: ((href: string) => void) | null;
  goToRoom: (room: LobbyRoomId) => void;
  /** Closes the panel. */
  close: () => void;
  /** The room you are in. */
  room: LobbyRoomId | null;
  /** Direct messages run in the lobby (the host has a chat). */
  messages: boolean;
};

const nothing = () => {};
export const LobbyOpenersContext = createContext<LobbyOpeners>({
  openPath: nothing,
  openTool: nothing,
  openPanel: nothing,
  openPage: null,
  goToRoom: nothing,
  close: nothing,
  room: null,
  messages: false,
});
export const useLobbyOpeners = () => useContext(LobbyOpenersContext);

/**
 * For a link to a host page: a plain click opens it in the page window. A click with a key held (a
 * new tab, a new window), an address elsewhere, or no page window: the link works as links do.
 */
export function useHostPageClick(href: string) {
  const { openPage } = useLobbyOpeners();
  if (!openPage || !/^\/(?![/\\])/.test(href)) return undefined;
  return (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPage(href);
  };
}
