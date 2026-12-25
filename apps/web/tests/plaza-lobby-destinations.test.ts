/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: daftar "Go to" di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import {
  EUserPermissionsLevel,
  GROUPED_WORKSPACE_SETTINGS,
  WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS,
  WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS,
} from "@plane/constants";
import type { IInstanceConfig, IPartialProject } from "@plane/types";
import { LOBBY_PANELS, lobbyDestinations } from "@/components/plaza/lobby-destinations";
import { navItemHref } from "@/lib/nav-groups";
import { projectNavigationItems } from "@/plane-web/components/navigations/use-navigation-items";

const ADMIN = 20;
const MEMBER = 15;
const GUEST = 5;

const NAV = [
  ...Object.values(WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS),
  ...WORKSPACE_SIDEBAR_DYNAMIC_NAVIGATION_ITEMS_LINKS,
];

const project = (id: string, over: Partial<IPartialProject> = {}) =>
  ({
    id,
    name: `Dept ${id}`,
    identifier: id.toUpperCase(),
    module_view: true,
    issue_views_view: true,
    page_view: true,
    inbox_view: true,
    ...over,
  }) as IPartialProject;

/** One person: a workspace role and a role per department. */
const listFor = (
  role: number,
  roles: Record<string, number>,
  extra: { godMode?: string; config?: IInstanceConfig; materials?: string[] } = {}
) => {
  const allowPermissions = (
    access: readonly (number | string)[],
    level: EUserPermissionsLevel,
    _slug: string,
    id?: string
  ) => access.includes(level === EUserPermissionsLevel.WORKSPACE ? role : (roles[id ?? ""] ?? -1));
  const sidebar = NAV.filter((item) => (item.access as number[]).includes(role)).map((item) => ({
    key: item.key,
    label: item.labelTranslationKey,
    href: navItemHref(item, "acme", "u1"),
  }));
  const projects = Object.keys(roles).map((id) => project(id));
  const list = lobbyDestinations({
    slug: "acme",
    t: (key) => key,
    sidebar,
    projects,
    hasMaterials: (id) => !!extra.materials?.includes(id),
    allowPermissions,
    config: extra.config,
    apps: [{ id: "app:sap", title: "SAP Export", url: "https://sap.test", group: "app", frame: "try" }],
    godMode: extra.godMode ?? null,
  });
  return { list, sidebar, allowPermissions, projects };
};

const PEOPLE = {
  guest: listFor(GUEST, { a: GUEST }),
  member: listFor(MEMBER, { a: MEMBER, b: GUEST }),
  manager: listFor(MEMBER, { a: ADMIN, b: MEMBER }, { materials: ["a"] }),
  admin: listFor(ADMIN, { a: ADMIN, b: ADMIN }, { godMode: "/god-mode" }),
};

describe("lobbyDestinations", () => {
  it.each(Object.entries(PEOPLE))("lists exactly the sidebar and department tabs of a %s", (_, person) => {
    const { list, sidebar, allowPermissions, projects } = person;
    expect(list.filter((d) => d.id.startsWith("nav:")).map((d) => d.href)).toEqual(sidebar.map((d) => d.href));
    for (const one of projects) {
      const tabs = projectNavigationItems({
        workspaceSlug: "acme",
        projectId: one.id,
        project: one,
        allowPermissions,
        hasMaterials: person === PEOPLE.manager && one.id === "a",
        config: undefined,
      }).map((tab) => tab.href);
      const listed = list.filter((d) => d.id.startsWith(`project:${one.id}:`)).map((d) => d.href);
      expect(listed.slice(0, tabs.length)).toEqual(tabs);
    }
  });

  it("never lists a page above someone's role", () => {
    const ids = (who: keyof typeof PEOPLE) => PEOPLE[who].list.map((d) => d.id);
    expect(ids("member")).not.toContain("nav:views");
    expect(ids("member")).not.toContain("settings:webhooks");
    expect(ids("member")).not.toContain("god-mode");
    expect(ids("member")).not.toContain("project:a:settings:trash");
    expect(ids("member")).not.toContain("project:b:modules");
    expect(ids("member")).not.toContain("project:b:archives");
    expect(ids("guest").filter((id) => id.startsWith("settings:"))).toEqual([]);
    expect(ids("manager")).toContain("project:a:settings:trash");
    expect(ids("manager")).not.toContain("project:b:settings:trash");
    expect(ids("manager")).toContain("project:a:wiki_materials");
    expect(ids("manager")).not.toContain("project:b:wiki_materials");
    expect(ids("admin")).toContain("nav:views");
    expect(ids("admin")).toContain("god-mode");
    const settings = Object.values(GROUPED_WORKSPACE_SETTINGS).flat();
    expect(ids("admin").filter((id) => id.startsWith("settings:"))).toHaveLength(settings.length);
  });

  it("gives every entry its own id, a label and an address", () => {
    for (const { list } of Object.values(PEOPLE)) {
      expect(new Set(list.map((d) => d.id)).size).toBe(list.length);
      for (const d of list) {
        expect(d.label, d.id).toBeTruthy();
        expect(d.group, d.id).toBeTruthy();
        expect(d.href, d.id).toMatch(/^(\/|https:)/);
      }
    }
  });

  it("maps only sidebar keys that exist to lobby panels", () => {
    const keys = NAV.map((item) => item.key);
    for (const key of Object.keys(LOBBY_PANELS)) expect(keys).toContain(key);
    expect(PEOPLE.member.list.find((d) => d.id === "nav:inbox")?.panel).toBe("inbox");
    expect(PEOPLE.member.list.find((d) => d.id === "nav:chat")?.panel).toBeUndefined();
    expect(PEOPLE.admin.list.filter((d) => d.newTab).map((d) => d.id)).toEqual(["god-mode"]);
  });

  it("drops the pages of a module that is off in God Mode", () => {
    const config = { paradise_modules: { modules: false, archives: false } } as unknown as IInstanceConfig;
    const { list } = listFor(ADMIN, { a: ADMIN }, { config });
    const ids = list.map((d) => d.id);
    expect(ids).not.toContain("project:a:modules");
    expect(ids).not.toContain("project:a:archives");
  });
});
