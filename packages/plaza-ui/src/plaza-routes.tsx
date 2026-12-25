import type { PlazaFeature } from "@plaza/contracts";
import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import { Button } from "./components/ui/button";
import { Skeleton } from "./components/ui/skeleton";
import { NotFoundPage } from "./pages/not-found-page";
import { Gate, Moved, ToHostHome } from "./route-guards";

type Pages = typeof import("./plaza-pages");

let loading: Promise<Pages> | null = null;
/** The pages' chunk, asked for once; a failed load may be tried again. */
export const loadPages = (): Promise<Pages> =>
  (loading ??= import("./plaza-pages").catch((error: unknown) => {
    loading = null;
    throw error;
  }));

type CollectionPages = typeof import("./plaza-collection");
let loadingCollection: Promise<CollectionPages> | null = null;
/** The Collection's own chunk, the same way. */
export const loadCollection = (): Promise<CollectionPages> =>
  (loadingCollection ??= import("./plaza-collection").catch((error: unknown) => {
    loadingCollection = null;
    throw error;
  }));
type GamePages = typeof import("./plaza-games");
let loadingGames: Promise<GamePages> | null = null;
/** The games' own chunk, the same way. */
export const loadGames = (): Promise<GamePages> =>
  (loadingGames ??= import("./plaza-games").catch((error: unknown) => {
    loadingGames = null;
    throw error;
  }));
// Opened straight on the Collection: fetch its pages beside the sign-in check, not after it.
if (typeof window !== "undefined" && /\/collection(\/|$)/.test(window.location.pathname))
  void loadCollection().catch(() => {});
if (typeof window !== "undefined" && /\/(games|sap-lab)(\/|$)/.test(window.location.pathname))
  void loadGames().catch(() => {});

/** Plaza was released while this tab was open, so its old chunk is gone (or the network is). */
function PageUnavailable() {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl bg-layer-1 p-4" role="alert">
      <p className="text-14 text-primary">This page could not load. Reload to get the latest version.</p>
      <Button variant="outline" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  );
}

const lazyPage = (load: () => Promise<ComponentType>): ReactNode => {
  const Page = lazy(() =>
    load().then(
      (Loaded): { default: ComponentType } => ({ default: Loaded }),
      (): { default: ComponentType } => ({ default: PageUnavailable }),
    ),
  );
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl bg-layer-1" aria-label="Loading" />}>
      <Page />
    </Suspense>
  );
};

const page = (name: keyof Pages): ReactNode => lazyPage(async () => (await loadPages())[name] as ComponentType);
const gamePage = (name: keyof GamePages): ReactNode => lazyPage(async () => (await loadGames())[name]);
const collectionPage = (name: keyof CollectionPages): ReactNode => lazyPage(async () => (await loadCollection())[name]);

/** A route that shows `page` while `feature` is on, and the not-found page otherwise. */
export const gated = (path: string, feature: PlazaFeature, page: ReactNode): RouteObject => ({
  path,
  element: <Gate feature={feature}>{page}</Gate>,
});

/**
 * Plaza's pages, relative to the mount. `PlazaApp` renders them inside its frame and the lobby's
 * app panel renders them under its own router, so both always know the same pages. The lobby and
 * the full-screen Standby are not here: only `PlazaApp` has them.
 */
export const PLAZA_PAGE_ROUTES: RouteObject[] = [
  { index: true, element: <ToHostHome /> },
  gated("arena", "arena", page("ArenaArea")),
  { path: "games", element: gamePage("GamesArea") },
  gated("games/kata-pipa", "games", gamePage("KataPipaPage")),
  gated("games/sambung-pipa", "games", gamePage("SambungPipaPage")),
  gated("games/group-up", "games", gamePage("GroupUpPage")),
  gated("games/spec-match", "games", gamePage("SpecMatchPage")),
  gated("games/fitting-fit", "games", gamePage("FittingFitPage")),
  gated("games/rack-run", "games", gamePage("RackRunPage")),
  gated("games/whats-that-part", "games", gamePage("WhatsThatPartPage")),
  gated("games/pipe-sort", "games", gamePage("PipeSortPage")),
  gated("sap-lab/daily", "sap-lab", gamePage("SapDailyPage")),
  gated("sap-lab/practice/:track", "sap-lab", gamePage("SapPracticePage")),
  gated("collection", "arena", collectionPage("CollectionPage")),
  gated("collection/open", "arena", collectionPage("OpenPacksPage")),
  gated("collection/shop", "arena", collectionPage("ItemShopPage")),
  gated("wrapped", "arena", page("WrappedPage")),
  gated("wrapped/:year", "arena", page("WrappedPage")),
  { path: "focus", element: page("FocusArea") },
  gated("radio", "radio", page("RadioPage")),
  gated("display", "display", page("StandbyDevicesPage")),
  gated("standby/pair", "display", page("PairPage")),
  gated("profile", "profiles", page("ProfilePage")),
  gated("profile/edit", "profiles", page("ProfileEditorPage")),
  gated("profile/audit", "profiles", page("ProfileAuditPage")),
  gated("profile/:key", "profiles", page("PersonProfilePage")),
  { path: "office-calendar", element: page("OfficeCalendarPage") },
  // Paths from before the menus were merged.
  { path: "cards", element: <Moved to="/collection" /> },
  { path: "cards/open", element: <Moved to="/collection/open" /> },
  { path: "xp", element: <Moved to="/arena?tab=xp" /> },
  { path: "leaderboard", element: <Moved to="/arena?tab=leaderboard" /> },
  { path: "sap-lab", element: <Moved to="/sap-lab/daily" /> },
  { path: "notes", element: <Moved to="/focus" /> },
  { path: "standby/devices", element: <Moved to="/display" /> },
  { path: "*", element: <NotFoundPage /> },
];
