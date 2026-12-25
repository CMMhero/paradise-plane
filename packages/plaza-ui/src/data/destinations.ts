import { isFeatureOn, type PlazaFeature } from "@plaza/contracts";
import { BOOK_TABS } from "../pages/collection/book-pages";

/**
 * Every place inside Plaza a host can link straight to, and the things it can do for the person,
 * as plain data. Space builds its command palette from this list, and a test (destinations.test.ts)
 * fails when a route, a tab or a game is added without an entry here, so a new page is never
 * forgotten. No React in this file: the host imports it through `data/nav.ts`.
 *
 * `path` is relative to the PlazaApp mount and may carry a query (`/arena?tab=xp`). `features` is
 * the any-of list behind the page, as for `NavItem`: it shows while one of them is on.
 */

/** The tabs of the merged areas. The area pages build their tab strip from these, so the keys never drift. */
export const ARENA_TABS = [
  { key: "leaderboard", label: "Leaderboard", feature: "arena" },
  { key: "xp", label: "XP", feature: "arena" },
] as const satisfies readonly { key: string; label: string; feature: PlazaFeature }[];

export const GAMES_TABS = [
  { key: "daily", label: "Daily games", feature: "games" },
  { key: "sap-lab", label: "SAP Lab", feature: "sap-lab" },
] as const satisfies readonly { key: string; label: string; feature: PlazaFeature }[];

/** The daily games, in the order the Games page lists them. */
export const GAME_PAGES = [
  { id: "kata-pipa", label: "Kata Pipa", keywords: ["word", "wordle", "guess", "kata"] },
  { id: "sambung-pipa", label: "Sambung Pipa", keywords: ["pipe", "puzzle", "connect", "sambung"] },
  { id: "group-up", label: "Group Up", keywords: ["connections", "groups", "words"] },
  { id: "spec-match", label: "Spec Match", keywords: ["item", "customer", "spec"] },
  { id: "fitting-fit", label: "Fitting Fit", keywords: ["sort", "bins", "parts"] },
  { id: "rack-run", label: "Rack Run", keywords: ["forklift", "warehouse", "pallets", "racks"] },
  { id: "whats-that-part", label: "What's That Part?", keywords: ["guess", "picture", "product", "parts"] },
  { id: "pipe-sort", label: "Pipe Sort", keywords: ["sort", "schedule", "grade", "pipes"] },
] as const;

export type PlazaDestination = {
  /** Stable id (`arena.leaderboard`), the host's command id. */
  key: string;
  /** The `plazaNav` key of the area it sits in. */
  area: string;
  label: string;
  path: string;
  features: readonly PlazaFeature[];
  /** Other words people look it up by. */
  keywords: readonly string[];
};

type Draft = Omit<PlazaDestination, "key" | "area"> & { key?: string };
const inArea = (area: string, drafts: readonly Draft[]): PlazaDestination[] =>
  drafts.map((draft) => ({ ...draft, key: draft.key ?? area, area }));

const tab = (area: string, path: string, entry: { key: string; label: string; feature: PlazaFeature }): Draft => ({
  key: `${area}.${entry.key}`,
  label: entry.label,
  path: `${path}?tab=${entry.key}`,
  features: [entry.feature],
  keywords: [],
});

/** The Collection bookmarks' extra search words, by tab key. */
const COLLECTION_TAB_WORDS = {
  cards: ["cards", "binder", "trading"],
  awards: ["achievements", "badges", "trophies", "prizes"],
  profile: ["borders", "styles", "backgrounds", "name style"],
  character: ["look", "outfit", "avatar", "clothes", "cosmetics"],
} as const satisfies Record<(typeof BOOK_TABS)[number]["key"], readonly string[]>;

export const PLAZA_DESTINATIONS: readonly PlazaDestination[] = [
  ...inArea("arena", [
    { label: "Arena", path: "/arena", features: ["arena"], keywords: ["scores", "xp", "ranking", "season"] },
    {
      ...tab("arena", "/arena", ARENA_TABS[0]),
      keywords: ["leaderboard", "ranking", "top", "season", "scores", "who is winning"],
    },
    { ...tab("arena", "/arena", ARENA_TABS[1]), keywords: ["experience", "points", "level", "my xp", "history"] },
  ]),
  ...inArea("games", [
    { label: "Games", path: "/games", features: ["games", "sap-lab"], keywords: ["play", "puzzles", "daily"] },
    { ...tab("games", "/games", GAMES_TABS[0]), keywords: ["puzzles", "play", "today"] },
    { ...tab("games", "/games", GAMES_TABS[1]), keywords: ["sap", "training", "practice", "study", "learn"] },
    ...GAME_PAGES.map((game): Draft => ({
      key: `games.${game.id}`,
      label: game.label,
      path: `/games/${game.id}`,
      features: ["games"],
      keywords: [...game.keywords, "game", "daily"],
    })),
    {
      key: "games.sap-daily",
      label: "SAP Lab daily question",
      path: "/sap-lab/daily",
      features: ["sap-lab"],
      keywords: ["sap", "question", "quiz", "today"],
    },
  ]),
  ...inArea("collection", [
    {
      label: "Collection",
      path: "/collection",
      features: ["arena"],
      keywords: ["cards", "book", "binder", "collect", "daily pack"],
    },
    ...BOOK_TABS.map((entry): Draft => ({
      key: `collection.${entry.key}`,
      label: entry.label,
      path: `/collection?tab=${entry.key}`,
      features: ["arena"],
      keywords: COLLECTION_TAB_WORDS[entry.key],
    })),
    {
      key: "collection.open",
      label: "Open packs",
      path: "/collection/open",
      features: ["arena"],
      keywords: ["pack", "packs", "booster", "open", "cards", "reveal"],
    },
    {
      key: "collection.shop",
      label: "Item shop",
      path: "/collection/shop",
      features: ["arena"],
      keywords: ["shop", "store", "buy", "spend", "coins", "cosmetics"],
    },
    {
      key: "collection.wrapped",
      label: "Wrapped",
      path: "/wrapped",
      features: ["arena"],
      keywords: ["year", "recap", "review", "story", "annual"],
    },
  ]),
  ...inArea("focus", [
    { label: "Focus", path: "/focus", features: ["focus"], keywords: ["timer", "pomodoro", "concentrate", "stickies"] },
  ]),
  ...inArea("lobby", [
    { label: "Lobby", path: "/lobby", features: ["lobby"], keywords: ["office", "rooms", "world", "chat", "people"] },
  ]),
  ...inArea("radio", [
    { label: "Radio", path: "/radio", features: ["radio"], keywords: ["music", "listen", "station", "songs"] },
  ]),
  ...inArea("display", [
    {
      label: "Display",
      path: "/display",
      features: ["display"],
      keywords: ["standby", "screen", "tv", "tablet", "devices"],
    },
    {
      key: "display.standby",
      label: "Standby screen",
      path: "/standby",
      features: ["display"],
      keywords: ["screensaver", "fullscreen", "idle", "clock"],
    },
    {
      key: "display.pair",
      label: "Pair a display",
      path: "/standby/pair",
      features: ["display"],
      keywords: ["connect", "code", "tablet", "tv", "device"],
    },
  ]),
  ...inArea("profile", [
    { label: "Profile", path: "/profile", features: ["profiles"], keywords: ["me", "my page", "card", "bio"] },
    {
      key: "profile.edit",
      label: "Edit profile",
      path: "/profile/edit",
      features: ["profiles"],
      keywords: ["change", "bio", "page", "links", "about me", "customise"],
    },
  ]),
];

/**
 * Pages that belong to no sidebar area and need no feature, or only admins may read. Listed so the
 * route test knows them; the host decides whether to offer them.
 */
export const PLAZA_EXTRA_PATHS = ["/office-calendar", "/profile/audit"] as const;

/** Something the person can do in Plaza, not only open: it lands on a page or a panel that does it. */
export type PlazaAction = {
  key: string;
  label: string;
  /** Where it happens: a path (with its query) under the mount. */
  path: string;
  features: readonly PlazaFeature[];
  keywords: readonly string[];
  /**
   * Set when the host can do it without opening the page, through an API `@plaza/ui` exports:
   * `toggle-radio` is `toggleRadio()`, which pauses or resumes the radio (false: no room to toggle,
   * so open `path`). Without it, the host opens `path`.
   */
  run?: "toggle-radio";
};

export const PLAZA_ACTIONS: readonly PlazaAction[] = [
  {
    key: "claim-daily-pack",
    label: "Claim today's free pack",
    path: "/collection",
    features: ["arena"],
    keywords: ["daily", "pack", "free", "streak", "claim", "cards", "reward"],
  },
  {
    key: "edit-look",
    label: "Edit my look",
    path: "/lobby?open=look",
    features: ["lobby"],
    keywords: ["avatar", "outfit", "character", "clothes", "dress", "customise", "appearance"],
  },
  {
    key: "start-focus",
    label: "Start a focus timer",
    path: "/focus",
    features: ["focus"],
    keywords: ["pomodoro", "timer", "concentrate", "work session", "start"],
  },
  {
    key: "toggle-radio",
    label: "Play or pause the radio",
    path: "/radio",
    features: ["radio"],
    keywords: ["music", "listen", "pause", "resume", "play", "stop", "station", "mute"],
    run: "toggle-radio",
  },
  {
    key: "set-status",
    label: "Set my lobby status",
    path: "/lobby?open=status",
    features: ["lobby"],
    keywords: ["status", "away", "busy", "note", "presence", "message"],
  },
  {
    key: "lobby-changelog",
    label: "What's new in the lobby",
    path: "/lobby?open=changelog",
    features: ["lobby"],
    keywords: ["changelog", "release notes", "updates", "whatsnew", "news"],
  },
];

/** Whether a destination or action shows for a caller with these enabled features. */
export const isDestinationOn = (
  item: { features: readonly PlazaFeature[] },
  enabled: readonly string[] | null | undefined,
) => item.features.length === 0 || item.features.some((feature) => isFeatureOn(enabled, feature));
