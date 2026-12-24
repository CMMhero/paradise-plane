import { isFeatureOn, type PlazaFeature } from "@plaza/contracts";
import {
  isDestinationOn,
  PLAZA_ACTIONS,
  PLAZA_DESTINATIONS,
  type PlazaAction,
  type PlazaDestination,
} from "./destinations";
import {
  BookMarked,
  Gamepad2,
  MonitorSmartphone,
  Radio,
  Timer,
  Trophy,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

/** Lucide icon names (kebab case) Plaza's areas use. Space draws them with its own Lucide. */
export const ICONS = {
  trophy: Trophy,
  "book-marked": BookMarked,
  "gamepad-2": Gamepad2,
  timer: Timer,
  "users-round": UsersRound,
  radio: Radio,
  "monitor-smartphone": MonitorSmartphone,
  "user-round": UserRound,
} satisfies Record<string, LucideIcon>;
export type PlazaIconName = keyof typeof ICONS;

/**
 * One entry per Plaza area. The sidebar and the routes are both built from this list.
 *
 * `features` are the admin switches behind the area: it shows while any of them is on, and an
 * empty list means always on. There is no Home area: Plaza's widgets live on the host's home page,
 * and `/` under the mount goes there. Areas that merge several pages list one key per tab, and the
 * page decides which tabs to show (`TabbedPage`).
 */
export type NavItem = {
  /** Page path under the PlazaApp mount, starting with `/`. */
  path: string;
  label: string;
  icon: PlazaIconName;
  features: readonly PlazaFeature[];
};

export const NAV: readonly NavItem[] = [
  { path: "/arena", label: "Arena", icon: "trophy", features: ["arena"] },
  { path: "/games", label: "Games", icon: "gamepad-2", features: ["games", "sap-lab"] },
  { path: "/collection", label: "Collection", icon: "book-marked", features: ["arena"] },
  { path: "/focus", label: "Focus", icon: "timer", features: ["focus"] },
  { path: "/lobby", label: "Lobby", icon: "users-round", features: ["lobby"] },
  { path: "/radio", label: "Radio", icon: "radio", features: ["radio"] },
  { path: "/display", label: "Display", icon: "monitor-smartphone", features: ["display"] },
  { path: "/profile", label: "Profile", icon: "user-round", features: ["profiles"] },
];

/** Whether an area shows for a caller with these enabled features (`null`: no claim, all on). */
export const isAreaOn = (item: Pick<NavItem, "features">, enabled: readonly string[] | null | undefined) =>
  item.features.length === 0 || item.features.some((key) => isFeatureOn(enabled, key));

/** The areas that show for a caller with these enabled features. */
export const navFor = (enabled: readonly string[] | null | undefined): readonly NavItem[] =>
  NAV.filter((item) => isAreaOn(item, enabled));

/**
 * A sidebar entry for the host (Space). `path` is relative to the PlazaApp mount and starts with `/`.
 * `features` is the any-of list behind the entry: hide it when none of them is enabled (empty: always show).
 */
export type PlazaNavItem = {
  key: string;
  label: string;
  labelKey: string;
  path: string;
  icon: PlazaIconName;
  features: readonly PlazaFeature[];
};

const keyOf = (path: string) => path.slice(1).split("/")[0]!;

/** Plaza's areas, for Space's sidebar. `labelKey` is `plaza.nav.<key>` should Space translate them. */
export const plazaNav: readonly PlazaNavItem[] = NAV.map(({ path, label, icon, features }) => ({
  key: keyOf(path),
  label,
  labelKey: `plaza.nav.${keyOf(path)}`,
  path,
  icon,
  features,
}));

/** `plazaNav` without the entries switched off for a caller whose token carries `features`. */
export const plazaNavFor = (enabled: readonly string[] | null | undefined): readonly PlazaNavItem[] =>
  plazaNav.filter((item) => isAreaOn(item, enabled));

/**
 * Every page inside Plaza a host can link to (tabs, sub pages, each game, the pack opener, the
 * shop, the profile editor), for Space's command palette. `plazaNav` stays the sidebar's list of
 * areas; this is the finer one. `path` is relative to the mount and may carry a query.
 */
export const plazaDestinations: readonly PlazaDestination[] = PLAZA_DESTINATIONS;

/** `plazaDestinations` without the pages switched off for a caller whose token carries `features`. */
export const plazaDestinationsFor = (enabled: readonly string[] | null | undefined): readonly PlazaDestination[] =>
  PLAZA_DESTINATIONS.filter((item) => isDestinationOn(item, enabled));

/** What the person can do in Plaza (claim the daily pack, edit the look...), each as a link to where it happens. */
export const plazaActions: readonly PlazaAction[] = PLAZA_ACTIONS;

/** `plazaActions` without the ones switched off for a caller whose token carries `features`. */
export const plazaActionsFor = (enabled: readonly string[] | null | undefined): readonly PlazaAction[] =>
  PLAZA_ACTIONS.filter((item) => isDestinationOn(item, enabled));

export type { PlazaAction, PlazaDestination };
