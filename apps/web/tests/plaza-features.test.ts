/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza feature flags
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { isPlazaNavVisible, parsePlazaFeatures, PLAZA_FEATURES } from "@/lib/plaza-features";
import { createPlazaTokenSource } from "@/lib/plaza-token";

describe("parsePlazaFeatures", () => {
  it("treats a missing claim as undefined and keeps an empty list", () => {
    expect(parsePlazaFeatures(undefined)).toBeUndefined();
    expect(parsePlazaFeatures([])).toEqual([]);
  });

  it("drops unknown keys and keeps the contract order", () => {
    expect(parsePlazaFeatures(["radio", "bogus", "arena"])).toEqual(["arena", "radio"]);
  });
});

describe("isPlazaNavVisible", () => {
  it("shows everything when the claim is missing", () => {
    for (const key of ["home", "arena", "radio", "standby", "profile"])
      expect(isPlazaNavVisible(key, undefined)).toBe(true);
  });

  it("hides areas of a disabled feature, including the ones that share it", () => {
    const features = PLAZA_FEATURES.filter((f) => f !== "arena" && f !== "display");
    expect(isPlazaNavVisible("arena", features)).toBe(false);
    expect(isPlazaNavVisible("xp", features)).toBe(false);
    expect(isPlazaNavVisible("leaderboard", features)).toBe(false);
    expect(isPlazaNavVisible("standby", features)).toBe(false);
    expect(isPlazaNavVisible("games", features)).toBe(true);
  });

  it("keeps Home and the ungated areas when everything is off", () => {
    for (const key of ["home", "events", "pesan-bareng"]) expect(isPlazaNavVisible(key, [])).toBe(true);
    expect(isPlazaNavVisible("radio", [])).toBe(false);
  });
});

describe("token source features", () => {
  it("remembers the features of the last token and forgets them on clear", async () => {
    const source = createPlazaTokenSource({
      fetchToken: async () => ({ token: "t", expires_at: "2000-01-01T00:00:00Z", features: ["notes", "bogus"] }),
      now: () => 0,
    });
    expect(source.features()).toBeUndefined();
    await source.token();
    expect(source.features()).toEqual(["notes"]);
    source.clear();
    expect(source.features()).toBeUndefined();
  });
});
