import { trimTrailingSlashes } from "@plaza/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { Outlet, Route, Routes } from "react-router";
import { BadgeToaster } from "./components/achievements/badge-toaster";
import { TooltipProvider } from "./components/ui/tooltip";
import { NAV } from "./data/nav";
import { EventPage, EventsPage } from "./features/events";
import { FocusChip, FocusPage } from "./features/focus";
import { LobbyPage } from "./features/lobby";
import { NotesPage } from "./features/notes";
import { NotificationBell } from "./features/notifications";
import { PesanBarengOrderPage, PesanBarengPage } from "./features/pesan-bareng";
import { PersonProfilePage, ProfileAuditPage, ProfileEditorPage } from "./features/profiles";
import { RadioChip, RadioPage } from "./features/radio";
import { RealtimeProvider } from "./lib/realtime-context";
import { createApiClient, DEFAULT_API_BASE, setApiClient, type GetToken } from "./lib/api-client";
import { GamesPage } from "./pages/games/games-page";
import { KataPipaPage } from "./pages/games/kata-pipa-page";
import { HomePage } from "./pages/home/home-page";
import { LeaderboardPage } from "./pages/leaderboard";
import { SambungPipaPage } from "./pages/games/sambung-pipa-page";
import { NotFoundPage } from "./pages/not-found-page";
import { OfficeCalendarPage } from "./pages/office-calendar/office-calendar-page";
import { SapDailyPage, SapLabPage, SapPracticePage } from "./pages/sap-lab";
import { PlaceholderPage } from "./pages/placeholder-page";
import { ProfilePage } from "./pages/profile/profile-page";
import { XpPage } from "./pages/xp-page";
import { PlazaLocationProvider, serverBaseOf, type PlazaLocation } from "./plaza-context";
import { StandbyDevicesPage } from "./standby/devices-page";
import { StandbyLauncher } from "./standby/launcher";
import { PairPage } from "./standby/pair-page";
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
};

/** Built pages by nav path. Areas not listed here still show their placeholder. */
const PAGES: Partial<Record<string, ReactNode>> = {
  "/": <HomePage />,
  "/events": <EventsPage />,
  "/focus": <FocusPage />,
  "/games": <GamesPage />,
  "/leaderboard": <LeaderboardPage />,
  "/lobby": <LobbyPage />,
  "/notes": <NotesPage />,
  "/sap-lab": <SapLabPage />,
  "/pesan-bareng": <PesanBarengPage />,
  "/profile": <ProfilePage />,
  "/radio": <RadioPage />,
  "/xp": <XpPage />,
  "/standby/devices": <StandbyDevicesPage />,
};

/**
 * The page frame inside the host's own layout: the running focus timer, the radio chip while music plays, the notification bell and
 * the Standby button above the page, and toasts for newly earned badges. The timer chip stays
 * mounted on every Plaza page, so it also fades ambient sound out at a break.
 */
function PlazaFrame() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 sm:px-6">
      <div className="flex items-center justify-end gap-1">
        <StandbyLauncher />
        <RadioChip />
        <FocusChip />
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
  children,
}: {
  apiBase?: string;
  getToken: GetToken;
  location: Omit<PlazaLocation, "serverBase">;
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
        <RealtimeProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </RealtimeProvider>
      </PlazaLocationProvider>
    </QueryClientProvider>
  );
}

/**
 * All of Plaza for a host page. Renders nested routes, so mount it on a splat route
 * (`/:workspaceSlug/plaza/*` in Space). Full-screen pages (Standby) ask for full screen
 * themselves; everything else fits inside the host's layout.
 */
export function PlazaApp({ basePath, getToken, workspaceSlug, apiBase, theme }: PlazaAppProps) {
  const mount = trimTrailingSlashes(basePath);
  return (
    <PlazaRoot apiBase={apiBase} getToken={getToken} location={{ basePath: mount, workspaceSlug, mode: "app" }}>
      <div className="plaza-app text-primary" data-theme={theme}>
        <Routes>
          <Route path="standby" element={<StandbyScreen />} />
          <Route element={<PlazaFrame />}>
            {NAV.map((item) =>
              item.path === "/" ? (
                <Route key="index" index element={PAGES[item.path] ?? <PlaceholderPage item={item} />} />
              ) : (
                <Route
                  key={item.path}
                  path={item.path.slice(1)}
                  element={PAGES[item.path] ?? <PlaceholderPage item={item} />}
                />
              ),
            )}
            <Route path="events/:id" element={<EventPage />} />
            <Route path="games/kata-pipa" element={<KataPipaPage />} />
            <Route path="games/sambung-pipa" element={<SambungPipaPage />} />
            <Route path="sap-lab/daily" element={<SapDailyPage />} />
            <Route path="sap-lab/practice/:track" element={<SapPracticePage />} />
            <Route path="standby/pair" element={<PairPage />} />
            <Route path="pesan-bareng/:id" element={<PesanBarengOrderPage />} />
            <Route path="office-calendar" element={<OfficeCalendarPage />} />
            <Route path="profile/edit" element={<ProfileEditorPage />} />
            <Route path="profile/audit" element={<ProfileAuditPage />} />
            <Route path="profile/:key" element={<PersonProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </div>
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
