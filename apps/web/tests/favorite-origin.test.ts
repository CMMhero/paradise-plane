/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { isFavoriteNavigation, markFavoriteNavigation } from "@/lib/favorite-origin";

describe("favorite origin", () => {
  it("a page opened from Favorites is recognised by its path, ignoring the query", () => {
    markFavoriteNavigation("/acme/projects/p1/issues/?layout=list");
    expect(isFavoriteNavigation("/acme/projects/p1/issues/")).toBe(true);
    expect(isFavoriteNavigation("/acme/projects/p1/issues")).toBe(true);
    expect(isFavoriteNavigation("/acme/projects/p1/cycles/")).toBe(false);
  });
});
