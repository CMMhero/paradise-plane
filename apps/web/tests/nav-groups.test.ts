/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: menu gabungan di sidebar (docs/menu-audit.md)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import type { IWorkspaceSidebarNavigationItem } from "@plane/constants";
import { isNavGroupPinned, isNavItemActive, navItemHref, resolveNavGroup } from "@/lib/nav-groups";

type TItem = IWorkspaceSidebarNavigationItem;

const semua = () => true;
const kecuali =
  (...keys: string[]) =>
  (item: TItem) =>
    !keys.includes(item.key);
const href = (item: TItem) => navItemHref(item, "ws", "u1");

describe("resolveNavGroup", () => {
  it("leads with the first member and lists every visible member", () => {
    const group = resolveNavGroup("persetujuan", semua, href);
    expect(group?.item.key).toBe("persetujuan");
    expect(group?.members.map((m) => m.key)).toEqual(["persetujuan", "tugas_lintas_divisi"]);
  });

  it("finds the group from any member", () => {
    expect(resolveNavGroup("drafts", semua, href)?.item.key).toBe("your_work");
  });

  it("falls back to the next member when the lead is hidden (staff see Requests, as before)", () => {
    const group = resolveNavGroup("persetujuan", kecuali("persetujuan"), href);
    expect(group?.item.key).toBe("tugas_lintas_divisi");
    expect(group?.item.labelTranslationKey).toBe("persetujuan_p29.nav_requests");
    expect(group?.members).toHaveLength(1);
  });

  it("is undefined when nothing in the group is visible (module switched off)", () => {
    expect(resolveNavGroup("chat", kecuali("chat", "pengumuman"), href)).toBeUndefined();
  });

  it("leaves a single visible member exactly as it was", () => {
    const group = resolveNavGroup("wiki", semua, href);
    expect(group?.members).toHaveLength(1);
    expect(group?.item.href).toBe("/wiki/");
  });

  it("highlights the entry on every member's page", () => {
    const group = resolveNavGroup("home", semua, href)!;
    const home = navItemHref(group.item, "ws", "u1");
    expect(isNavItemActive(group.item, "/ws/stickies", home)).toBe(true);
    expect(isNavItemActive(group.item, "/ws/quick-links/", home)).toBe(true);
    expect(isNavItemActive(group.item, "/ws/chat", home)).toBe(false);
  });

  it("highlights KPI on the Progress report tab, which now lives under /kinerja", () => {
    const group = resolveNavGroup("kinerja", semua, href)!;
    expect(isNavItemActive(group.item, "/ws/kinerja/laporan-progres", navItemHref(group.item, "ws", "u1"))).toBe(true);
  });
});

describe("navItemHref", () => {
  it("opens the person's own profile for Your work", () => {
    const yourWork = resolveNavGroup("your_work", semua, href)!.item;
    expect(navItemHref(yourWork, "ws", "u1")).toBe("/ws/profile/u1");
  });
});

describe("isNavGroupPinned (saved Customize navigation rows)", () => {
  const group = resolveNavGroup("your_work", semua, href)!;

  it("shows the entry while any member is still pinned", () => {
    expect(isNavGroupPinned(group, (k) => k !== "drafts")).toBe(true);
  });

  it("hides it only when every member was unpinned", () => {
    expect(isNavGroupPinned(group, () => false)).toBe(false);
  });

  it("ignores rows of members the person cannot see", () => {
    const staff = resolveNavGroup("persetujuan", kecuali("persetujuan"), href)!;
    expect(isNavGroupPinned(staff, (k) => k === "persetujuan")).toBe(false);
  });
});
