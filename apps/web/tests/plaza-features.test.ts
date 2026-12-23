/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza feature flags
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { plazaNavFor } from "@plaza/ui/nav";
import { isPlazaFeatureOn, parsePlazaFeatures, PLAZA_FEATURES } from "@/lib/plaza-features";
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

const keys = (features: readonly string[] | undefined) => plazaNavFor(features).map((item) => item.key);

describe("plazaNavFor", () => {
  it("shows every area when the claim is missing", () => {
    expect(keys(undefined)).toEqual(["arena", "games", "collection", "focus", "lobby", "radio", "display", "profile"]);
  });

  it("hides areas of a disabled feature", () => {
    const features = PLAZA_FEATURES.filter((f) => f !== "arena" && f !== "display");
    expect(keys(features)).not.toContain("arena");
    expect(keys(features)).not.toContain("display");
    expect(keys(features)).toContain("games");
  });

  it("keeps a merged area while any of its features is on", () => {
    expect(keys(["focus"])).toContain("focus");
    expect(keys(["sap-lab"])).toContain("games");
  });

  it("shows nothing when everything is off: Plaza has no Home of its own", () => {
    expect(keys([])).toEqual([]);
  });
});

describe("isPlazaFeatureOn", () => {
  it("treats a missing claim as on", () => {
    expect(isPlazaFeatureOn(undefined, "radio")).toBe(true);
    expect(isPlazaFeatureOn([], "radio")).toBe(false);
  });
});

describe("token source features", () => {
  it("remembers the features of the last token and forgets them on clear", async () => {
    const source = createPlazaTokenSource({
      fetchToken: async () => ({
        token: "t",
        expires_at: "2000-01-01T00:00:00Z",
        features: ["radio", "bogus", "notes"],
      }),
      now: () => 0,
    });
    expect(source.features()).toBeUndefined();
    await source.token();
    expect(source.features()).toEqual(["radio"]);
    source.clear();
    expect(source.features()).toBeUndefined();
  });
});
