import {
  CalendarDays,
  Crown,
  FlaskConical,
  Gamepad2,
  House,
  MonitorSmartphone,
  NotebookPen,
  Radio,
  Sparkles,
  Timer,
  Trophy,
  UserRound,
  UsersRound,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

/** Lucide icon names (kebab case) Plaza's areas use. Space draws them with its own Lucide. */
export const ICONS = {
  house: House,
  crown: Crown,
  trophy: Trophy,
  "calendar-days": CalendarDays,
  sparkles: Sparkles,
  "gamepad-2": Gamepad2,
  "flask-conical": FlaskConical,
  timer: Timer,
  "notebook-pen": NotebookPen,
  "utensils-crossed": UtensilsCrossed,
  "users-round": UsersRound,
  radio: Radio,
  "monitor-smartphone": MonitorSmartphone,
  "user-round": UserRound,
} satisfies Record<string, LucideIcon>;
export type PlazaIconName = keyof typeof ICONS;

/** One entry per Plaza area. The sidebar and the routes are both built from this list. */
export type NavItem = {
  /** Page path under the PlazaApp mount, starting with `/`. */
  path: string;
  label: string;
  icon: PlazaIconName;
  /** Module(s) in docs/ARCHITECTURE.md that build this page. */
  module: string;
  summary: string;
  coming: readonly string[];
};

export const NAV: readonly NavItem[] = [
  {
    path: "/",
    label: "Home",
    icon: "house",
    module: "M1 to M3",
    summary: "Your day in Plaza at a glance.",
    coming: ["XP earned this week and your flange class", "Your work-day streak", "Today's games and what's on"],
  },
  {
    path: "/arena",
    label: "Arena",
    icon: "trophy",
    module: "M1 to M3",
    summary: "XP for finished work, streaks, badges and weekly leaderboards.",
    coming: [
      "XP for each finished work item, by weight, priority and timeliness",
      "Monday to Friday streak with freezes and a heatmap",
      "Weekly boards for people and divisions, with crowns for the top three",
    ],
  },
  {
    path: "/xp",
    label: "XP",
    icon: "sparkles",
    module: "M1",
    summary: "XP for finished work, your flange class and the season.",
    coming: [],
  },
  {
    path: "/leaderboard",
    label: "Leaderboard",
    icon: "crown",
    module: "M3",
    summary: "Weekly boards for people and divisions, with crowns for the top three.",
    coming: [],
  },
  {
    path: "/games",
    label: "Games",
    icon: "gamepad-2",
    module: "M4",
    summary: "One puzzle a day, the same for everyone.",
    coming: [
      "Kata Pipa: guess the five-letter word",
      "Sambung Pipa: rotate tiles to connect the pipe",
      "Game streak and a share grid",
    ],
  },
  {
    path: "/events",
    label: "Events",
    icon: "calendar-days",
    module: "M10",
    summary: "Sprint challenges, game tournaments and theme weeks, with badges as prizes.",
    coming: [],
  },
  {
    path: "/sap-lab",
    label: "SAP Lab",
    icon: "flask-conical",
    module: "M11",
    summary: "Practice how we use S/4HANA Cloud: a daily puzzle and tracks.",
    coming: [],
  },
  {
    path: "/focus",
    label: "Focus",
    icon: "timer",
    module: "M5",
    summary: "A focus timer that logs time to your Space work item.",
    coming: [],
  },
  {
    path: "/notes",
    label: "Notes",
    icon: "notebook-pen",
    module: "M5",
    summary: "Notes with reminders written the way you talk.",
    coming: [],
  },
  {
    path: "/pesan-bareng",
    label: "Pesan Bareng",
    icon: "utensils-crossed",
    module: "M6",
    summary: "Order food and drinks together, with one cutoff, per-person totals and who has paid.",
    coming: [],
  },
  {
    path: "/lobby",
    label: "Lobby",
    icon: "users-round",
    module: "M7",
    summary: "A shared room: walk around, chat and see who is in.",
    coming: [],
  },
  {
    path: "/radio",
    label: "Radio",
    icon: "radio",
    module: "M8",
    summary: "One live office radio: search or paste a YouTube or Spotify link, queue songs and vote to skip.",
    coming: [],
  },
  {
    path: "/standby/devices",
    label: "Standby",
    icon: "monitor-smartphone",
    module: "M12",
    summary: "A full-screen display for any screen.",
    coming: [],
  },
  {
    path: "/profile",
    label: "Profile",
    icon: "user-round",
    module: "M9",
    summary: "Your badges and streak, and a page you can make public.",
    coming: [],
  },
];

/** A sidebar entry for the host (Space). `path` is relative to the PlazaApp mount and starts with `/`. */
export type PlazaNavItem = { key: string; label: string; labelKey: string; path: string; icon: PlazaIconName };

const keyOf = (path: string) => (path === "/" ? "home" : path.slice(1).split("/")[0]!);

/** Plaza's areas, for Space's sidebar. `labelKey` is `plaza.nav.<key>` should Space translate them. */
export const plazaNav: readonly PlazaNavItem[] = NAV.map(({ path, label, icon }) => ({
  key: keyOf(path),
  label,
  labelKey: `plaza.nav.${keyOf(path)}`,
  path,
  icon,
}));
