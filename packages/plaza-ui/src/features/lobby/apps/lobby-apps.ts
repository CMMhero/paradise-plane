import type { PlazaFeature } from "@plaza/contracts";
import type { LucideIcon } from "lucide-react";
import { useMemo } from "react";
import { ICONS } from "../../../data/nav";
import { useFeatures } from "../../../hooks/use-features";

export type LobbyAppId = "radio" | "games" | "focus" | "leaderboard" | "collection" | "display" | "profile";

/** A Plaza area the lobby opens in its side panel instead of leaving the room. */
export type LobbyApp = {
  id: LobbyAppId;
  label: string;
  icon: LucideIcon;
  /** The admin switches behind it: it shows while any of them is on. */
  features: readonly PlazaFeature[];
  /** Plaza path (under the mount) the panel opens on. */
  start: string;
  /** Plaza paths this app hosts, each with everything below it. */
  paths: readonly string[];
};

export const LOBBY_APPS: readonly LobbyApp[] = [
  {
    id: "radio",
    label: "Radio",
    icon: ICONS.radio,
    features: ["radio"],
    start: "/radio",
    paths: ["/radio"],
  },
  {
    id: "games",
    label: "Games",
    icon: ICONS["gamepad-2"],
    features: ["games", "sap-lab"],
    start: "/games",
    paths: ["/games", "/sap-lab"],
  },
  {
    id: "focus",
    label: "Focus",
    icon: ICONS.timer,
    features: ["focus"],
    start: "/focus",
    paths: ["/focus", "/notes"],
  },
  {
    id: "leaderboard",
    label: "Leaderboard",
    icon: ICONS.trophy,
    features: ["arena"],
    start: "/arena?tab=leaderboard",
    paths: ["/arena", "/leaderboard", "/xp"],
  },
  {
    id: "collection",
    label: "Collection",
    icon: ICONS["book-marked"],
    features: ["arena"],
    start: "/collection",
    // Packs, the shop and Wrapped open in the panel too; `?tab=` deep-links the bookmarks (cards, awards, profile, character); achievements are on awards.
    paths: ["/collection", "/wrapped"],
  },
  {
    id: "display",
    label: "Display",
    icon: ICONS["monitor-smartphone"],
    features: ["display"],
    start: "/display",
    paths: ["/display", "/standby/pair", "/standby/devices"],
  },
  {
    id: "profile",
    label: "Profile",
    icon: ICONS["user-round"],
    features: ["profiles"],
    start: "/profile",
    // Your page, its editor and colleagues' pages; the managers' office calendar is linked from it.
    paths: ["/profile", "/office-calendar"],
  },
];

export const lobbyApp = (id: LobbyAppId): LobbyApp => LOBBY_APPS.find((app) => app.id === id)!;

/**
 * The app that hosts a Plaza path (`/games`, `/games/kata-pipa?x=1`, an area link from a room), or
 * `null` when the panel cannot show it: the lobby, Home, the full-screen Standby.
 */
export function appForPath(path: string): LobbyAppId | null {
  const pathname = path.split(/[?#]/, 1)[0]!.replace(/(.)\/+$/, "$1");
  const app = LOBBY_APPS.find((candidate) =>
    candidate.paths.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  );
  return app?.id ?? null;
}

/** The lobby apps that are switched on for the signed-in person, in menu order. */
export function useLobbyApps(): readonly LobbyApp[] {
  const features = useFeatures();
  return useMemo(() => LOBBY_APPS.filter((app) => app.features.some((key) => features.isOn(key))), [features]);
}
