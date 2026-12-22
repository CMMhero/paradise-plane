/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const W = "core/components/workspace/sidebar/";

describe("sidebar overflow on narrow screens", () => {
  it("caps the workspace switcher popover to the viewport", () => {
    const s = read(`${W}workspace-menu-root.tsx`);
    expect(s).toContain("max-w-[calc(100vw-4.5rem)]");
    expect(s).toContain("max-h-[min(24rem,70dvh)]");
  });

  it("caps the user menu and wraps name and email", () => {
    const s = read(`${W}user-menu-root.tsx`);
    expect(s).toContain("max-w-[calc(100vw-1rem)]");
    expect(s).toContain("[overflow-wrap:anywhere]");
  });

  it("truncates nav labels and keeps badges fixed", () => {
    for (const f of ["sidebar-item.tsx", "user-menu-item.tsx", "plaza-menu.tsx"]) {
      expect(read(`${W}${f}`)).toMatch(/min-w-0 items-center gap-1\.5/);
      expect(read(`${W}${f}`)).toContain("truncate text-13 leading-5");
    }
    expect(read("ce/components/workspace/sidebar/chat-unread-badge.tsx")).toContain("ml-auto shrink-0");
  });

  it("keeps project row actions reachable", () => {
    expect(read(`${W}projects-list-item.tsx`)).toContain("flex shrink-0 items-center gap-1");
  });

  it("never lets the sidebars exceed the screen", () => {
    expect(read("core/components/sidebar/resizable-sidebar.tsx")).toContain("calc(100vw - 2rem)");
    expect(read("app/(all)/[workspaceSlug]/(projects)/extended-sidebar-wrapper.tsx")).toContain(
      "calc(100vw - ${EXTENDED_SIDEBAR_WIDTH}px)"
    );
  });
});
