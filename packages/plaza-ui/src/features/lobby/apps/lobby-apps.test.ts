import { describe, expect, test } from "vite-plus/test";
import { appForPath, LOBBY_APPS } from "./lobby-apps";

describe("appForPath", () => {
  test.each([
    ["/radio", "radio"],
    ["/radio?room=main", "radio"],
    ["/games", "games"],
    ["/games?tab=sap-lab", "games"],
    ["/games/kata-pipa", "games"],
    ["/sap-lab/daily", "games"],
    ["/sap-lab/practice/mm", "games"],
    ["/sap-lab", "games"],
    ["/focus", "focus"],
    ["/focus/", "focus"],
    ["/notes", "focus"],
    ["/arena?tab=leaderboard", "leaderboard"],
    ["/arena", "leaderboard"],
    ["/leaderboard", "leaderboard"],
    ["/xp", "leaderboard"],
    ["/collection", "collection"],
    ["/collection?tab=borders", "collection"],
    ["/collection/open", "collection"],
    ["/display", "display"],
    ["/standby/pair", "display"],
    ["/standby/devices", "display"],
  ] as const)("%s opens in %s", (path, app) => {
    expect(appForPath(path)).toBe(app);
  });

  test.each(["/", "/lobby", "/profile", "/profile/u-2", "/standby", "/office-calendar", "/radios", "/nowhere"])(
    "%s stays outside the panel",
    (path) => {
      expect(appForPath(path)).toBeNull();
    },
  );

  test("every app's start page opens in that app", () => {
    for (const app of LOBBY_APPS) expect(appForPath(app.start)).toBe(app.id);
  });
});
