/**
 * Plaza's pages, in one chunk of its own: plaza-routes.tsx loads it when a page first opens, or once
 * the lobby stands and the browser is idle (the Collection and the games have their own, plaza-collection.ts and plaza-games.ts), so the lobby's first frame does not wait for pages nobody opened.
 */
export { PersonProfilePage, ProfileAuditPage, ProfileEditorPage } from "./features/profiles";
export { RadioPage } from "./features/radio";
export { ArenaArea } from "./pages/areas/arena-area";
export { FocusArea } from "./pages/areas/focus-area";
export { OfficeCalendarPage } from "./pages/office-calendar/office-calendar-page";
export { ProfilePage } from "./pages/profile/profile-page";
export { StandbyDevicesPage } from "./standby/devices-page";
export { WrappedPage } from "./pages/wrapped";
export { PairPage } from "./standby/pair-page";
