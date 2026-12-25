/**
 * `?open=` on the lobby's address: what to open on arrival, for links from the host (Space's
 * command palette: "Edit my look", "Set my status", "What's new"). The look and the release notes
 * open their panel, and so do Pipo's quests (the Collection's "Open the quest"); the status fills the chat box with `/status `, so the person only types.
 * Anything else is ignored.
 */
export const LOBBY_OPEN = ["look", "status", "changelog", "quests"] as const;
export type LobbyOpen = (typeof LOBBY_OPEN)[number];

/** The `?open=` value of a query string, or null when it is missing or unknown. */
export function lobbyOpenFromSearch(search: string): LobbyOpen | null {
  const value = new URLSearchParams(search).get("open");
  return LOBBY_OPEN.find((known) => known === value) ?? null;
}
