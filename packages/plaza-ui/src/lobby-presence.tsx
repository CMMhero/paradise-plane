import { trimTrailingSlashes } from "@plaza/contracts";
import { lazy, Suspense } from "react";
import { HostChatProvider, type HostChat } from "./host-chat";
import type { GetToken } from "./lib/api-client";
import { PlazaRoot } from "./plaza-app";

const LobbyPresenceMenu = lazy(() =>
  import("./features/lobby/lobby-presence").then((module) => ({ default: module.LobbyPresenceMenu })),
);

export type LobbyPresenceProps = {
  /** Where the host mounts `PlazaApp`, as for `PlazaAppProps.basePath`; "Open lobby" links into it. */
  basePath: string;
  workspaceSlug: string;
  /** The same token getter the host gives `PlazaApp`. */
  getToken: GetToken;
  apiBase?: string;
  /** The enabled feature keys, as for `PlazaAppProps.features`. */
  features?: readonly string[];
  /** The host's direct messages, as for `PlazaAppProps.hostChat`: their unread count joins the lobby's. */
  hostChat?: HostChat;
};

/**
 * The lobby as an icon button for the host's app header, next to the radio. While the person is
 * signed in it keeps them in their lobby room (unless they turned that off), shows unread chat
 * and lets them answer from any page. It brings its own `PlazaRoot` but shares the tab's realtime
 * socket and lobby session with the lobby page. The lobby code loads on its own, after the header.
 */
export function LobbyPresence({ basePath, workspaceSlug, getToken, apiBase, features, hostChat }: LobbyPresenceProps) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: trimTrailingSlashes(basePath), workspaceSlug, mode: "app" }}
      features={features}
    >
      <HostChatProvider value={hostChat ?? null}>
        <Suspense fallback={<div className="size-8 shrink-0" aria-hidden />}>
          <LobbyPresenceMenu />
        </Suspense>
      </HostChatProvider>
    </PlazaRoot>
  );
}
