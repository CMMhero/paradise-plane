import { trimTrailingSlashes, type PlazaFeature } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router";
import { BadgeToaster } from "./components/achievements/badge-toaster";
import { TooltipProvider } from "./components/ui/tooltip";
import { FocusChip } from "./features/focus";
import { LobbyPage } from "./features/lobby";
import { NotificationBell } from "./features/notifications";
import { PersonProfilePage, ProfileAuditPage, ProfileEditorPage } from "./features/profiles";
import { RadioChip, RadioPage } from "./features/radio";
import { HostWidgetsProvider, type HostWidgets } from "./host-widgets";
import { RealtimeProvider } from "./lib/realtime-context";
import { createApiClient, DEFAULT_API_BASE, setApiClient, type GetToken } from "./lib/api-client";
import { useFeatures } from "./hooks/use-features";
import { KataPipaPage } from "./pages/games/kata-pipa-page";
import { SambungPipaPage } from "./pages/games/sambung-pipa-page";
import { NotFoundPage } from "./pages/not-found-page";
import { OfficeCalendarPage } from "./pages/office-calendar/office-calendar-page";
import { SapDailyPage, SapPracticePage } from "./pages/sap-lab";
import { ArenaArea } from "./pages/areas/arena-area";
import { FocusArea } from "./pages/areas/focus-area";
import { GamesArea } from "./pages/areas/games-area";
import { ProfilePage } from "./pages/profile/profile-page";
import {
  PlazaFeaturesContext,
  PlazaLocationProvider,
  serverBaseOf,
  usePlazaLocation,
  type PlazaLocation,
} from "./plaza-context";
import { StandbyDevicesPage } from "./standby/devices-page";
import { StandbyLauncher } from "./standby/launcher";
import { PairPage } from "./standby/pair-page";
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
};

/** Shows `children` while `feature` is on, and the not-found page otherwise. */
function Gate({ feature, children }: { feature: PlazaFeature; children: ReactNode }) {
  return useFeatures().isOn(feature) ? children : <NotFoundPage />;
}

/** The same area at its new address, for bookmarks and links from before the menus were merged. */
function Moved({ to }: { to: string }) {
  const { href } = usePlazaLocation();
  const { search } = useLocation();
  const target = new URL(to, "https://plaza.invalid");
  const params = new URLSearchParams(search);
  for (const [key, value] of target.searchParams) params.set(key, value);
  const query = params.toString();
  return <Navigate to={`${href(target.pathname)}${query ? `?${query}` : ""}`} replace />;
}

/** Plaza has no Home of its own: its widgets live on the host's home page, so `/plaza` goes there. */
function ToHostHome() {
  return <Navigate to={usePlazaLocation().home} replace />;
}

/**
 * The page frame inside the host's own layout: Pin to Home for the page on screen, the running focus timer, the radio chip while
 * music plays, the notification bell and the Standby button above the page, and toasts for newly earned badges.
 */
function PlazaFrame() {
  const features = useFeatures();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-3 sm:gap-4 sm:px-6 sm:py-6">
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
        <div className="plaza-app text-primary" data-theme={theme}>
          <Routes>
            <Route
              path="standby"
              element={
                <Gate feature="display">
                  <StandbyScreen />
                </Gate>
              }
            />
            <Route element={<PlazaFrame />}>
              <Route index element={<ToHostHome />} />
              <Route
                path="arena"
                element={
                  <Gate feature="arena">
                    <ArenaArea />
                  </Gate>
                }
              />
              <Route path="games" element={<GamesArea />} />
              <Route
                path="games/kata-pipa"
                element={
                  <Gate feature="games">
                    <KataPipaPage />
                  </Gate>
                }
              />
              <Route
                path="games/sambung-pipa"
                element={
                  <Gate feature="games">
                    <SambungPipaPage />
                  </Gate>
                }
              />
              <Route
                path="sap-lab/daily"
                element={
                  <Gate feature="sap-lab">
                    <SapDailyPage />
                  </Gate>
                }
              />
              <Route
                path="sap-lab/practice/:track"
                element={
                  <Gate feature="sap-lab">
                    <SapPracticePage />
                  </Gate>
                }
              />
              <Route path="focus" element={<FocusArea />} />
              <Route
                path="lobby"
                element={
                  <Gate feature="lobby">
                    <LobbyPage />
                  </Gate>
                }
              />
              <Route
                path="radio"
                element={
                  <Gate feature="radio">
                    <RadioPage />
                  </Gate>
                }
              />
              <Route
                path="display"
                element={
                  <Gate feature="display">
                    <StandbyDevicesPage />
                  </Gate>
                }
              />
              <Route
                path="standby/pair"
                element={
                  <Gate feature="display">
                    <PairPage />
                  </Gate>
                }
              />
              <Route
                path="profile"
                element={
                  <Gate feature="profiles">
                    <ProfilePage />
                  </Gate>
                }
              />
              <Route
                path="profile/edit"
                element={
                  <Gate feature="profiles">
                    <ProfileEditorPage />
                  </Gate>
                }
              />
              <Route
                path="profile/audit"
                element={
                  <Gate feature="profiles">
                    <ProfileAuditPage />
                  </Gate>
                }
              />
              <Route
                path="profile/:key"
                element={
                  <Gate feature="profiles">
                    <PersonProfilePage />
                  </Gate>
                }
              />
              <Route path="office-calendar" element={<OfficeCalendarPage />} />
              {/* Paths from before the menus were merged. */}
              <Route path="xp" element={<Moved to="/arena?tab=xp" />} />
              <Route path="leaderboard" element={<Moved to="/arena?tab=leaderboard" />} />
              <Route path="sap-lab" element={<Moved to="/games?tab=sap-lab" />} />
              <Route path="notes" element={<Moved to="/focus?tab=stickies" />} />
              <Route path="standby/devices" element={<Moved to="/display" />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </div>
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
