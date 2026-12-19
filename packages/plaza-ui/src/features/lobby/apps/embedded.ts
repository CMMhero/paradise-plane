import { createContext, useContext } from "react";
import type { LobbyAppId } from "./lobby-apps";

/** What a page sees when it renders inside the lobby's app panel instead of on its own. */
export type Embedded = {
  /** The app the panel shows now, or `null` on a page the panel cannot show. */
  app: LobbyAppId | null;
  /** Switches the panel to another app's start page. */
  openApp: (id: LobbyAppId) => void;
  /** The full page for what the panel shows, under the host's own router (for a new tab). */
  newTabHref: string;
};

export const EmbeddedContext = createContext<Embedded | null>(null);

/** The lobby panel a page is embedded in, or `null` on a full page. Pages use it to drop big headers. */
export const useEmbedded = () => useContext(EmbeddedContext);
