/**
 * Every Plaza page, in one chunk of its own: plaza-routes.tsx loads it when a page first opens, or once
 * the lobby stands and the browser is idle, so the lobby's first frame does not wait for pages nobody opened.
 */
export { PersonProfilePage, ProfileAuditPage, ProfileEditorPage } from "./features/profiles";
export { RadioPage } from "./features/radio";
export { ArenaArea } from "./pages/areas/arena-area";
export { FocusArea } from "./pages/areas/focus-area";
export { GamesArea } from "./pages/areas/games-area";
export { CollectionPage } from "./pages/collection/collection-page";
export { ItemShopPage } from "./pages/collection/item-shop-page";
export { OpenPacksPage } from "./pages/collection/open-packs-page";
export { FittingFitPage } from "./pages/games/fitting-fit-page";
export { GroupUpPage } from "./pages/games/group-up-page";
export { KataPipaPage } from "./pages/games/kata-pipa-page";
export { RackRunPage } from "./pages/games/rack-run-page";
export { PipeSortPage } from "./pages/games/pipe-sort-page";
export { SambungPipaPage } from "./pages/games/sambung-pipa-page";
export { SpecMatchPage } from "./pages/games/spec-match-page";
export { WhatsThatPartPage } from "./pages/games/whats-that-part-page";
export { OfficeCalendarPage } from "./pages/office-calendar/office-calendar-page";
export { ProfilePage } from "./pages/profile/profile-page";
export { SapDailyPage, SapPracticePage } from "./pages/sap-lab";
export { StandbyDevicesPage } from "./standby/devices-page";
export { WrappedPage } from "./pages/wrapped";
export { PairPage } from "./standby/pair-page";
