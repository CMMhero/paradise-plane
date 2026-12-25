import { trimTrailingSlashes } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Outlet, useRoutes, type RouteObject } from "react-router";
import { BadgeToaster } from "./components/achievements/badge-toaster";
import { PackToaster } from "./components/cards/pack-toaster";
import { CoinToaster } from "./components/coins/coin-toaster";
import { XpToaster } from "./components/xp-toaster";
import { ClearToasts } from "./components/ui/toast-stack";
import { Skeleton } from "./components/ui/skeleton";
import { TooltipProvider } from "./components/ui/tooltip";
import { HostChatProvider, type HostChat } from "./host-chat";
import { HostLobbyToolsProvider, type HostLobbyTools } from "./host-lobby-tools";
import { HostWidgetsProvider, type HostWidgets } from "./host-widgets";
import { cn } from "./lib/utils";
import { whenIdle } from "./lib/when-idle";
import { RealtimeProvider } from "./lib/realtime-context";
import { createApiClient, DEFAULT_API_BASE, setApiClient, type GetToken } from "./lib/api-client";
import { useAppBackground } from "./hooks/use-app-background";
import { useFeatures } from "./hooks/use-features";
import { PlazaFeaturesContext, PlazaLocationProvider, serverBaseOf, type PlazaLocation } from "./plaza-context";
import { gated, loadCollection, loadGames, loadPages, PLAZA_PAGE_ROUTES } from "./plaza-routes";
import { StandbyLauncher } from "./standby/launcher";
import { StandbyScreen } from "./standby/standby-screen";

// Loaded on its own, after the root renders: the lobby session stays out of the host's first bundle.
const LobbyAutoPresence = lazy(() =>
  import("./features/lobby/auto-presence").then((module) => ({ default: module.LobbyAutoPresence })),
);
/** The lobby is most of Plaza's code: fetched at once when Plaza opens on it, and otherwise when it is entered. */
const loadLobby = () => import("./features/lobby");
const onLobby = typeof window !== "undefined" && /\/lobby\/?$/.test(window.location.pathname);
if (onLobby) void loadLobby().catch(() => {});
const LobbyPage = lazy(() => loadLobby().then((module) => ({ default: module.LobbyPage })));
const UnlockToaster = lazy(() =>
  import("./features/lobby/unlock-toaster").then((module) => ({ default: module.UnlockToaster })),
);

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
   * Stickies next to the timer on the same page, and Pin to Home can pin them.
   */
  hostWidgets?: HostWidgets;
  /**
   * The host's direct messages, for the lobby's Messages panel. Leave it out while the host's
   * chat is off: the lobby then offers no way to message anyone.
   */
  hostChat?: HostChat;
  /**
   * The host's work tools for the lobby: what the widget boards in the rooms show (your work
   * items, announcements, stickies, quick links) and the work panels (new work item, wiki library,
   * quick links, department work). Each member is optional; the lobby hides what is left out.
   */
  hostLobbyTools?: HostLobbyTools;
};

/**
 * The page frame inside the host's own layout: Standby's keys and auto enter, and toasts for newly earned badges.
 * `wide` (the lobby) uses the whole width the host gives it and less padding, so the room is as large as it can be.
 */
function PlazaFrame({ wide = false }: { wide?: boolean }) {
  const features = useFeatures();
  // The host lays the background behind this page; the page then stands on a panel of its own, so all text does too.
  const panel = useAppBackground() !== null && !wide;
  return (
    <div
      data-app-panel={panel || undefined}
      className={cn(
        "mx-auto flex w-full flex-col gap-3",
        wide ? "px-3 py-2 sm:px-4 sm:py-3" : "max-w-5xl px-4 py-3 sm:gap-4 sm:px-6 sm:py-6",
        panel && "min-h-full bg-surface-1 sm:my-4 sm:min-h-0 sm:rounded-2xl sm:shadow-raised-200",
      )}
    >
      {/* No header row of buttons: radio, lobby and notifications live in the host's top bar. Standby
          keeps its Shift+S key and auto enter without a button; the focus timer is the host's navbar FocusNavButton. */}
      {features.isOn("display") && <StandbyLauncher showButton={false} />}
      {/* Pages lay themselves out by the room they get (`@xl/page:`), here and in the lobby's panels. */}
      {wide ? (
        <Outlet />
      ) : (
        <div className="plaza-page @container/page flex min-w-0 flex-col gap-3 sm:gap-4">
          <Outlet />
        </div>
      )}
      <BadgeToaster />
      <XpToaster />
      <PackToaster />
      <CoinToaster />
      <ClearToasts />
      {features.isOn("lobby") && (
        <Suspense fallback={null}>
          <UnlockToaster />
        </Suspense>
      )}
    </div>
  );
}

const APP_ROUTES: RouteObject[] = [
  gated("standby", "display", <StandbyScreen />),
  {
    element: <PlazaFrame wide />,
    children: [
      gated(
        "lobby",
        "lobby",
        <Suspense fallback={<Skeleton className="h-[70dvh] rounded-xl bg-layer-1" aria-label="Loading" />}>
          <LobbyPage />
        </Suspense>,
      ),
    ],
  },
  { element: <PlazaFrame />, children: PLAZA_PAGE_ROUTES },
];

/** The other pages are fetched this long after the first one, so opening one from the lobby does not wait. */
const PAGES_AFTER_MS = 6_000;

function PlazaRoutes() {
  useEffect(() => {
    let timer = 0;
    let open = true;
    const ahead = async () => {
      await whenIdle();
      await loadPages();
      await whenIdle();
      await loadCollection();
      await whenIdle();
      await loadGames();
    };
    // On a slow line the lobby may still be on its way after that time: it does not share the line with the pages.
    const first: Promise<unknown> = onLobby ? loadLobby().catch(() => {}) : Promise.resolve();
    // A failure is met (and shown) when a page is opened.
    void first.then(() => {
      if (open) timer = window.setTimeout(() => void ahead().catch(() => {}), PAGES_AFTER_MS);
    });
    return () => {
      open = false;
      window.clearTimeout(timer);
    };
  }, []);
  return useRoutes(APP_ROUTES);
}

/**
 * Its own API client, query cache and location for whatever Plaza renders inside. In the app (not
 * on a paired screen) it also keeps the person in the lobby, see `LobbyAutoPresence`.
 */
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
  // The client holds no state of its own (just the base and the token source), so a new `getToken`
  // simply makes a new one, and every request asks the current token source.
  const client = useMemo(() => createApiClient({ apiBase, getToken }), [apiBase, getToken]);
  setApiClient(client);
  const [queries] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queries}>
      <PlazaLocationProvider value={{ ...location, serverBase: serverBaseOf(client.apiBase) }}>
        <PlazaFeaturesContext.Provider value={features ?? null}>
          <RealtimeProvider>
            <TooltipProvider>{children}</TooltipProvider>
            {location.mode === "app" && (
              <Suspense fallback={null}>
                <LobbyAutoPresence />
              </Suspense>
            )}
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
  hostLobbyTools,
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
          <HostLobbyToolsProvider value={hostLobbyTools ?? null}>
            <div className="plaza-app text-primary" data-theme={theme}>
              <PlazaRoutes />
            </div>
          </HostLobbyToolsProvider>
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
