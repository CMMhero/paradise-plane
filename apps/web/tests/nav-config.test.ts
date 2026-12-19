/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: bilah bawah yang bisa diatur + menu favorit
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_NAV_CONFIG,
  NAV_BAR_MAX_SLOTS,
  NAV_CONFIG_STORAGE_KEY,
  defaultBar,
  editorOrder,
  effectiveBar,
  loadNavConfig,
  moveInBar,
  parseNavConfig,
  plazaNavKey,
  resetBar,
  saveNavConfig,
  STARRED_SHEET_KEY,
  toggleFavoriteMenu,
  toggleInBar,
  visibleFavorites,
  type TNavConfig,
} from "@/lib/nav-config";

const STAFF = ["home", "inbox", "your_work", "stickies", "chat", "wiki", plazaNavKey("/games"), STARRED_SHEET_KEY];
const APPROVER = [...STAFF, "persetujuan"];

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};

describe("default bar", () => {
  it("matches the old fixed bar: Home, Chat, Notifications, Favorites for staff", () => {
    expect(defaultBar(STAFF)).toEqual(["home", "chat", "inbox", STARRED_SHEET_KEY]);
  });

  it("gives approvers Approvals in the third slot", () => {
    expect(defaultBar(APPROVER)).toEqual(["home", "chat", "persetujuan", STARRED_SHEET_KEY]);
  });

  it("skips slots the person cannot open", () => {
    expect(defaultBar(["home", "inbox"])).toEqual(["home", "inbox"]);
  });
});

describe("filter by access", () => {
  it("drops stored destinations the person can no longer open, and caps the slots", () => {
    const config: TNavConfig = { bar: ["persetujuan", "wiki", "home", "chat", "stickies", "inbox"], favorites: [] };
    expect(effectiveBar(config, STAFF)).toEqual(["wiki", "home", "chat", "stickies"]);
    expect(effectiveBar(config, STAFF)).toHaveLength(NAV_BAR_MAX_SLOTS);
  });

  it("hides favorite menus that are not accessible", () => {
    const config: TNavConfig = { bar: null, favorites: ["persetujuan", "wiki"] };
    expect(visibleFavorites(config, STAFF)).toEqual(["wiki"]);
  });
});

describe("toggle and move", () => {
  it("adds to a bar with room and removes again", () => {
    const one: TNavConfig = { bar: ["home"], favorites: [] };
    const added = toggleInBar(one, "wiki", STAFF);
    expect(added.bar).toEqual(["home", "wiki"]);
    expect(toggleInBar(added, "home", STAFF).bar).toEqual(["wiki"]);
  });

  it("ignores adding to a full bar or adding something inaccessible", () => {
    expect(toggleInBar(DEFAULT_NAV_CONFIG, "wiki", STAFF)).toBe(DEFAULT_NAV_CONFIG);
    const one: TNavConfig = { bar: ["home"], favorites: [] };
    expect(toggleInBar(one, "persetujuan", STAFF)).toBe(one);
  });

  it("moves up and down within bounds", () => {
    const config: TNavConfig = { bar: ["home", "chat", "wiki"], favorites: [] };
    expect(moveInBar(config, "wiki", "up", STAFF).bar).toEqual(["home", "wiki", "chat"]);
    expect(moveInBar(config, "home", "down", STAFF).bar).toEqual(["chat", "home", "wiki"]);
    expect(moveInBar(config, "home", "up", STAFF)).toBe(config);
    expect(moveInBar(config, "wiki", "down", STAFF)).toBe(config);
    expect(moveInBar(config, "stickies", "up", STAFF)).toBe(config);
  });

  it("starts moving from the default order when nothing is stored", () => {
    expect(moveInBar(DEFAULT_NAV_CONFIG, "chat", "up", STAFF).bar).toEqual([
      "chat",
      "home",
      "inbox",
      STARRED_SHEET_KEY,
    ]);
  });
});

describe("reset and favorites", () => {
  it("reset returns to the default bar and keeps favorite menus", () => {
    const config: TNavConfig = { bar: ["wiki"], favorites: ["stickies"] };
    const reset = resetBar(config);
    expect(reset).toEqual({ bar: null, favorites: ["stickies"] });
    expect(effectiveBar(reset, STAFF)).toEqual(defaultBar(STAFF));
  });

  it("toggles favorite menus and lists them right after the bar in the editor", () => {
    const starred = toggleFavoriteMenu(toggleFavoriteMenu(DEFAULT_NAV_CONFIG, plazaNavKey("/games")), "stickies");
    expect(starred.favorites).toEqual([plazaNavKey("/games"), "stickies"]);
    expect(editorOrder(starred, STAFF).slice(0, 6)).toEqual([
      "home",
      "chat",
      "inbox",
      STARRED_SHEET_KEY,
      plazaNavKey("/games"),
      "stickies",
    ]);
    expect(toggleFavoriteMenu(starred, "stickies").favorites).toEqual([plazaNavKey("/games")]);
  });
});

describe("storage", () => {
  it("falls back to the default for corrupt or odd values", () => {
    expect(parseNavConfig("{not json")).toEqual(DEFAULT_NAV_CONFIG);
    expect(parseNavConfig("42")).toEqual(DEFAULT_NAV_CONFIG);
    expect(parseNavConfig('{"bar":"home","favorites":{}}')).toEqual(DEFAULT_NAV_CONFIG);
    expect(parseNavConfig('{"bar":["home",3,"home",""],"favorites":["wiki",null]}')).toEqual({
      bar: ["home"],
      favorites: ["wiki"],
    });
  });

  it("round-trips through storage and clears the key when back to default", () => {
    const storage = memoryStorage();
    saveNavConfig({ bar: ["wiki", "home"], favorites: ["stickies"] }, storage);
    expect(loadNavConfig(storage)).toEqual({ bar: ["wiki", "home"], favorites: ["stickies"] });
    saveNavConfig(DEFAULT_NAV_CONFIG, storage);
    expect(storage.data.has(NAV_CONFIG_STORAGE_KEY)).toBe(false);
  });

  it("survives storage that throws (private mode)", () => {
    const throwing = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(loadNavConfig(throwing)).toEqual(DEFAULT_NAV_CONFIG);
    expect(() => saveNavConfig({ bar: ["home"], favorites: [] }, throwing)).not.toThrow();
  });
});
