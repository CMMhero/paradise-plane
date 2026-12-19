import { trimTrailingSlashes } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { Outlet, useRoutes, type RouteObject } from "react-router";
import { BadgeToaster } from "./components/achievements/badge-toaster";
import { TooltipProvider } from "./components/ui/tooltip";
import { FocusChip } from "./features/focus";
import { LobbyPage } from "./features/lobby";
import { NotificationBell } from "./features/notifications";
import { RadioChip } from "./features/radio";
import { HostChatProvider, type HostChat } from "./host-chat";
import { HostWidgetsProvider, type HostWidgets } from "./host-widgets";
import { cn } from "./lib/utils";
import { RealtimeProvider } from "./lib/realtime-context";
import { createApiClient, DEFAULT_API_BASE, setApiClient, type GetToken } from "./lib/api-client";
import { useFeatures } from "./hooks/use-features";
import { PlazaFeaturesContext, PlazaLocationProvider, serverBaseOf, type PlazaLocation } from "./plaza-context";
import { gated, PLAZA_PAGE_ROUTES } from "./plaza-routes";
import { StandbyLauncher } from "./standby/launcher";
import { PinButton } from "./standby/pin-button";
import { StandbyScreen } from "./standby/standby-screen";

export type PlazaAppProps = {
  /**
   * Router path where the host mounts PlazaApp, relative to the host router's basename:
   * `/${workspaceSlug}/plaza` in Space (route `/:workspaceSlug/plaza/*`), `""` in the dev host.
   */
  basePath: string;
  /** Plaza token for the signed-in person; see `GetToken`. Read on every request, so it may change. */
  getToken: GetToken;
  workspaceSlug: string;
  /** Plaza API base. Default `/plaza/api`, where Caddy routes Space's origin to the Plaza server. */
  apiBase?: string;
  /**
   * Forces Plaza's `dark:` styles on or off. Leave it unset in Space: Plaza follows Space's
   * `<html data-theme>` and the colour variables Space sets there.
   */
  theme?: "light" | "dark";
  /**
   * The enabled feature keys (`PLAZA_FEATURES`), from the `features` claim of the Space token.
   * Leave it out to show everything; `[]` turns everything off. Plaza also asks its server, and an
   * area shows only while both say it is on.
   */
  features?: readonly string[];
  /**
   * The host's own widgets, as for `PlazaHomeBoardProps.hostWidgets`. Focus shows the host's
   * Stickies as a tab, and Pin to Home can pin them.
   */
  hostWidgets?: HostWidgets;
  /**
   * The host's direct messages, for the lobby's Messages panel. Leave it out while the host's
   * chat is off: the lobby then offers no way to message anyone.
   */
  hostChat?: HostChat;
};

/**
 * The page frame inside the host's own layout: Pin to Home for the page on screen, the running focus timer, the radio chip while
 * music plays, the notification bell and the Standby button above the page, and toasts for newly earned badges.
 * `wide` (the lobby) uses the whole width the host gives it and less padding, so the room is as large as it can be.
 */
function PlazaFrame({ wide = false }: { wide?: boolean }) {
  const features = useFeatures();
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-3",
        wide ? "px-3 py-2 sm:px-4 sm:py-3" : "max-w-5xl px-4 py-3 sm:gap-4 sm:px-6 sm:py-6",
      )}
    >
      <div className="flex flex-wrap items-center justify-end gap-1">
        <PinButton />
        {features.isOn("display") && <StandbyLauncher />}
        {features.isOn("radio") && <RadioChip />}
        {features.isOn("focus") && <FocusChip />}
        <NotificationBell />
      </div>
      <Outlet />
      <BadgeToaster />
    </div>
  );
}

const APP_ROUTES: RouteObject[] = [
  gated("standby", "display", <StandbyScreen />),
  { element: <PlazaFrame wide />, children: [gated("lobby", "lobby", <LobbyPage />)] },
  { element: <PlazaFrame />, children: PLAZA_PAGE_ROUTES },
];

function PlazaRoutes() {
  return useRoutes(APP_ROUTES);
}

/** Its own API client, query cache and location for whatever Plaza renders inside. */
export function PlazaRoot({
  apiBase = DEFAULT_API_BASE,
  getToken,
  location,
  features,
  children,
}: {
  apiBase?: string;
  getToken: GetToken;
  location: Omit<PlazaLocation, "serverBase">;
  features?: readonly string[];
  children: ReactNode;
}) {
  const latest = useRef(getToken);
  latest.current = getToken;
  const [client] = useState(() => createApiClient({ apiBase, getToken: (options) => latest.current(options) }));
  setApiClient(client);
  const [queries] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queries}>
      <PlazaLocationProvider value={{ ...location, serverBase: serverBaseOf(client.apiBase) }}>
        <PlazaFeaturesContext.Provider value={features ?? null}>
          <RealtimeProvider>
            <TooltipProvider>{children}</TooltipProvider>
          </RealtimeProvider>
        </PlazaFeaturesContext.Provider>
      </PlazaLocationProvider>
    </QueryClientProvider>
  );
}

/**
 * All of Plaza for a host page. Renders nested routes, so mount it on a splat route
 * (`/:workspaceSlug/plaza/*` in Space). Full-screen pages (Standby) ask for full screen
 * themselves; everything else fits inside the host's layout.
 */
export function PlazaApp({
  basePath,
  getToken,
  workspaceSlug,
  apiBase,
  theme,
  features,
  hostWidgets = {},
  hostChat,
}: PlazaAppProps) {
  const mount = trimTrailingSlashes(basePath);
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={getToken}
      location={{ basePath: mount, workspaceSlug, mode: "app" }}
      features={features}
    >
      <HostWidgetsProvider value={hostWidgets}>
        <HostChatProvider value={hostChat ?? null}>
          <div className="plaza-app text-primary" data-theme={theme}>
            <PlazaRoutes />
          </div>
        </HostChatProvider>
      </HostWidgetsProvider>
    </PlazaRoot>
  );
}

/**
 * The standalone paired-screen page (`/plaza/standby/device`) for docked tablets and room
 * boards. It has no Space session: a paired screen signs its requests with its device token.
 */
export function StandbyDevicePage({ apiBase }: { apiBase?: string }) {
  return (
    <PlazaRoot
      apiBase={apiBase}
      getToken={async () => null}
      location={{ basePath: "", workspaceSlug: "", mode: "device" }}
    >
      <StandbyScreen />
    </PlazaRoot>
  );
}
