import { createContext, useContext } from "react";

/**
 * The hook for private messages between members. The lobby offers a "Message" action on a person
 * (in the people list and when their character is tapped) only when a provider passes
 * `onMessagePerson`; without one the action is not shown. The messages feature wraps the lobby
 * page in `LobbyMessagingProvider` and opens its panel for that person. Its panel also binds the
 * M shortcut through `bindShortcut("messages", open)` (see `shortcuts.ts`).
 */
export type LobbyMessaging = {
  onMessagePerson: ((sub: string) => void) | null;
  /** The camera on someone in this room (camera-watch.ts): `null` for anyone it cannot follow. */
  camera?: ((sub: string) => { on: boolean; toggle: (name: string) => void } | null) | null;
  /** What you can open about yourself from your own card or row; left out where the lobby's panels are not there. */
  yours?: { inventory: () => void; look: () => void } | null;
};

const LobbyMessagingContext = createContext<LobbyMessaging>({ onMessagePerson: null });

export const LobbyMessagingProvider = LobbyMessagingContext.Provider;

export const useLobbyMessaging = () => useContext(LobbyMessagingContext);
