/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("profile settings detail pane gutter", () => {
  const root = read("core/components/settings/profile/content/root.tsx");

  it("gives every section a phone gutter with safe-area insets in the shared container", () => {
    expect(root).toContain("max-md:pl-[max(var(--padding-page-x),env(safe-area-inset-left))]");
    expect(root).toContain("max-md:pr-[max(var(--padding-page-x),env(safe-area-inset-right))]");
    expect(root).not.toMatch(/viewportClassName="px-0/);
  });

  it("keeps the desktop padding", () => {
    expect(root).toContain("md:px-8 md:py-9");
  });

  it("does not stack a second gutter on the standalone profile page", () => {
    const page = read("app/(all)/settings/profile/[profileTabId]/page.tsx");
    expect(page).toContain("md:px-page-x");
    expect(page).not.toMatch(/ px-page-x /);
  });

  it("hides the repeated section title on phones only", () => {
    const heading = read("core/components/settings/profile/heading.tsx");
    expect(heading).toContain("max-md:hidden");
    expect(read("core/components/settings/profile/content/pages/preferences/root.tsx")).toContain("hideTextOnPhone");
  });
});
