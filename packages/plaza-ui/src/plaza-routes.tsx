import type { PlazaFeature } from "@plaza/contracts";
import type { ReactNode } from "react";
import type { RouteObject } from "react-router";
import { PersonProfilePage, ProfileAuditPage, ProfileEditorPage } from "./features/profiles";
import { RadioPage } from "./features/radio";
import { ArenaArea } from "./pages/areas/arena-area";
import { FocusArea } from "./pages/areas/focus-area";
import { GamesArea } from "./pages/areas/games-area";
import { CardsPage } from "./pages/cards/cards-page";
import { OpenPacksPage } from "./pages/cards/open-packs-page";
import { FittingFitPage } from "./pages/games/fitting-fit-page";
import { GroupUpPage } from "./pages/games/group-up-page";
import { KataPipaPage } from "./pages/games/kata-pipa-page";
import { SambungPipaPage } from "./pages/games/sambung-pipa-page";
import { SpecMatchPage } from "./pages/games/spec-match-page";
import { NotFoundPage } from "./pages/not-found-page";
import { OfficeCalendarPage } from "./pages/office-calendar/office-calendar-page";
import { ProfilePage } from "./pages/profile/profile-page";
import { SapDailyPage, SapPracticePage } from "./pages/sap-lab";
import { Gate, Moved, ToHostHome } from "./route-guards";
import { StandbyDevicesPage } from "./standby/devices-page";
import { PairPage } from "./standby/pair-page";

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
  gated("arena", "arena", <ArenaArea />),
  { path: "games", element: <GamesArea /> },
  gated("games/kata-pipa", "games", <KataPipaPage />),
  gated("games/sambung-pipa", "games", <SambungPipaPage />),
  gated("games/group-up", "games", <GroupUpPage />),
  gated("games/spec-match", "games", <SpecMatchPage />),
  gated("games/fitting-fit", "games", <FittingFitPage />),
  gated("sap-lab/daily", "sap-lab", <SapDailyPage />),
  gated("sap-lab/practice/:track", "sap-lab", <SapPracticePage />),
  gated("cards", "arena", <CardsPage />),
  gated("cards/open", "arena", <OpenPacksPage />),
  { path: "focus", element: <FocusArea /> },
  gated("radio", "radio", <RadioPage />),
  gated("display", "display", <StandbyDevicesPage />),
  gated("standby/pair", "display", <PairPage />),
  gated("profile", "profiles", <ProfilePage />),
  gated("profile/edit", "profiles", <ProfileEditorPage />),
  gated("profile/audit", "profiles", <ProfileAuditPage />),
  gated("profile/:key", "profiles", <PersonProfilePage />),
  { path: "office-calendar", element: <OfficeCalendarPage /> },
  // Paths from before the menus were merged.
  { path: "xp", element: <Moved to="/arena?tab=xp" /> },
  { path: "leaderboard", element: <Moved to="/arena?tab=leaderboard" /> },
  { path: "sap-lab", element: <Moved to="/games?tab=sap-lab" /> },
  { path: "notes", element: <Moved to="/focus" /> },
  { path: "standby/devices", element: <Moved to="/display" /> },
  { path: "*", element: <NotFoundPage /> },
];
