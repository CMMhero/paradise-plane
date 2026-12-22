/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: satu indikator Wrapped di beranda Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");

describe("one Wrapped indicator on the Space home page", () => {
  it("marks the Plaza home board and hides Plaza's own Wrapped banner and overlay inside it", () => {
    expect(read("core/components/plaza/plaza-home-board.tsx")).toContain("data-space-home-board");
    const css = read("styles/globals.css");
    expect(css).toMatch(/\[data-space-home-board\] :is\(\.wr-banner, \.wr-welcome\)\s*\{\s*display: none !important;/);
  });

  it("keeps Space's own banner mounted on the home page", () => {
    expect(read("core/components/home/root.tsx")).toContain("<WrappedBanner");
  });
});
