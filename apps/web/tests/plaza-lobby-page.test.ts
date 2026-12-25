/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: halaman Space di dalam lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { RouteConfigEntry } from "@react-router/dev/routes";
import { matchRoutes, type RouteObject } from "react-router";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { FRAMES, lobbyPageRoutes } from "@/components/plaza/lobby-page-routes";

/** The route tree as the running router holds it, from Space's own route file. */
const asRoutes = (entries: readonly RouteConfigEntry[]): RouteObject[] =>
  entries.map((entry) => ({
    id: entry.file.replace(/^\.\//, "").replace(/\.tsx?$/, ""),
    path: entry.path,
    ...(entry.index ? { index: true as const } : { children: entry.children && asRoutes(entry.children) }),
  })) as RouteObject[];

const Frame = () => null;
let routes: RouteObject[] = [];
let shown: RouteObject[] = [];
const ids = (path: string) => matchRoutes(shown, path)?.map(({ route }) => route.id) ?? [];

beforeAll(async () => {
  Object.assign(globalThis, { __reactRouterAppDirectory: `${process.cwd()}/app` });
  const { coreRoutes } = await import("@/app/routes/core");
  routes = asRoutes(coreRoutes);
  shown = lobbyPageRoutes(routes, { page: Frame, settings: Frame }, Frame);
});

describe("lobbyPageRoutes", () => {
  it.each([
    "/acme/",
    "/acme/chat",
    "/acme/kinerja",
    "/acme/kinerja/laporan-progres",
    "/acme/persetujuan",
    "/acme/drafts",
    "/acme/wiki/folder-1",
    "/acme/browse/WH-1",
    "/acme/profile/u1/assigned",
    "/acme/workspace-views/all-issues",
    "/acme/projects",
    "/acme/projects/p1/issues",
    "/acme/projects/p1/pages/x1",
    "/acme/projects/p1/archives/issues",
    "/acme/settings",
    "/acme/settings/members",
    "/acme/settings/projects/p1/trash",
    "/settings/profile/security",
    "/acme/analytics",
  ])("shows %s", (path) => {
    const matched = ids(path);
    expect(matched).not.toContain("lobby-outside");
    expect(matched.at(-1)).toMatch(/^(\(all\)|routes\/redirects)\//);
  });

  it("keeps the sign-in wrapper, the sidebar and Plaza out", () => {
    const all: string[] = [];
    const walk = (list: readonly RouteObject[]) =>
      list.forEach((route) => {
        all.push(route.id!);
        if (route.children) walk(route.children);
      });
    walk(shown);
    expect(all).not.toContain("(all)/layout");
    expect(all).not.toContain("(all)/[workspaceSlug]/layout");
    expect(all.filter((id) => /plaza|sign-up|accounts|onboarding/.test(id))).toEqual([]);
    for (const path of ["/acme/plaza/lobby", "/acme/plaza/standby", "/sign-up", "/god-mode/general"])
      expect(ids(path)).toEqual(["lobby-outside"]);
  });

  it("still knows the frames of the route file by name", () => {
    const top: string[] = [];
    const walk = (list: readonly RouteObject[]) =>
      list.forEach((route) => {
        top.push(route.id!);
        if (route.children) walk(route.children);
      });
    walk(routes);
    for (const id of [...Object.keys(FRAMES), "(all)/layout", "(all)/[workspaceSlug]/layout"])
      expect(top).toContain(id);
  });
});
