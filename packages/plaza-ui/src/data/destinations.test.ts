import { GameId, PLAZA_FEATURES } from "@plaza/contracts";
import { describe, expect, test } from "vite-plus/test";
import { BOOK_TABS } from "../pages/collection/book-pages";
import { PLAZA_PAGE_ROUTES } from "../plaza-routes";
import {
  ARENA_TABS,
  GAMES_TABS,
  PLAZA_ACTIONS,
  PLAZA_DESTINATIONS,
  PLAZA_EXTRA_PATHS,
  isDestinationOn,
} from "./destinations";
import { NAV, plazaActionsFor, plazaDestinationsFor } from "./nav";

const pathnameOf = (path: string) => path.split("?")[0]!;
const known = new Set(PLAZA_DESTINATIONS.map((item) => pathnameOf(item.path)));

/** Routes outside PLAZA_PAGE_ROUTES that PlazaApp itself serves (plaza-app.tsx). */
const APP_PATHS = ["/lobby", "/standby"];
/** Old addresses that only redirect (plaza-routes.tsx "Paths from before the menus were merged"). */
const REDIRECTS = ["/cards", "/cards/open", "/xp", "/leaderboard", "/sap-lab", "/notes", "/standby/devices"];
/** Routes that need a parameter, so no fixed command can point at them. */
const DYNAMIC = /[:*]/;

describe("Plaza destinations", () => {
  test("keys are unique and paths are inside the mount", () => {
    const keys = PLAZA_DESTINATIONS.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const item of PLAZA_DESTINATIONS) {
      expect(item.path.startsWith("/"), item.key).toBe(true);
      expect(item.label, item.key).not.toBe("");
      for (const feature of item.features) expect(PLAZA_FEATURES, item.key).toContain(feature);
    }
    const actionKeys = PLAZA_ACTIONS.map((item) => item.key);
    expect(new Set(actionKeys).size).toBe(actionKeys.length);
  });

  test("every sidebar area has its own entry", () => {
    for (const area of NAV) {
      const own = PLAZA_DESTINATIONS.find((item) => item.area === area.path.slice(1) && item.path === area.path);
      expect(own, area.path).toBeDefined();
      expect(own?.features, area.path).toEqual(area.features);
    }
  });

  test("every page route is a destination (a new page cannot be forgotten)", () => {
    const missing = [...PLAZA_PAGE_ROUTES.flatMap((route) => (route.path ? [`/${route.path}`] : [])), ...APP_PATHS]
      .filter((path) => !DYNAMIC.test(path) && !REDIRECTS.includes(path))
      .filter((path) => !known.has(path) && !(PLAZA_EXTRA_PATHS as readonly string[]).includes(path));
    expect(missing).toEqual([]);
  });

  test("every tab, bookmark and game is a destination", () => {
    const keys = new Set(PLAZA_DESTINATIONS.map((item) => item.key));
    for (const tab of ARENA_TABS) expect(keys, tab.key).toContain(`arena.${tab.key}`);
    for (const tab of GAMES_TABS) expect(keys, tab.key).toContain(`games.${tab.key}`);
    for (const tab of BOOK_TABS) expect(keys, tab.key).toContain(`collection.${tab.key}`);
    for (const game of GameId.options) expect(keys, game).toContain(`games.${game}`);
  });

  test("the pages the person asked for exist", () => {
    const keys = PLAZA_DESTINATIONS.map((item) => item.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "arena.leaderboard",
        "arena.xp",
        "collection.open",
        "collection.shop",
        "collection.wrapped",
        "focus",
        "lobby",
        "radio",
        "display",
        "profile",
        "profile.edit",
      ]),
    );
  });

  test("features switch destinations and actions off the same way as the sidebar", () => {
    expect(plazaDestinationsFor(null)).toHaveLength(PLAZA_DESTINATIONS.length);
    expect(plazaDestinationsFor([])).toHaveLength(0);
    const arenaOnly = plazaDestinationsFor(["arena"]).map((item) => item.key);
    expect(arenaOnly).toContain("arena.xp");
    expect(arenaOnly).toContain("collection.open");
    expect(arenaOnly).not.toContain("radio");
    expect(arenaOnly).not.toContain("games.kata-pipa");
    expect(plazaDestinationsFor(["sap-lab"]).map((item) => item.key)).toEqual([
      "games",
      "games.sap-lab",
      "games.sap-daily",
    ]);
    expect(plazaActionsFor(["focus"]).map((item) => item.key)).toEqual(["start-focus"]);
    expect(isDestinationOn({ features: [] }, [])).toBe(true);
  });
});
