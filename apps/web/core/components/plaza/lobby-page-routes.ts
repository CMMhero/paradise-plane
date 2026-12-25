/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: halaman Space di dalam lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Space's own route tree, cut down for a page window in the lobby (lobby-page.tsx). The routes
 * come from the running router, so a new page works there by itself. What goes: the workspace
 * wrapper (sign-in, sockets, calls and dialogs already run around the lobby), the sidebar and bottom
 * bar, and Plaza itself. What stays: every page with its header, its own layouts and redirects.
 */

import type { ComponentType } from "react";
import type { RouteObject } from "react-router";

const WORKSPACE = "(all)/[workspaceSlug]";
/** Wrappers that already run around the lobby: their pages move up a level. */
const OPENED = new Set(["root", "(all)/layout", `${WORKSPACE}/layout`]);
/** Layouts that only draw the app's frame, and the plain frame that takes their place. */
export const FRAMES = {
  [`${WORKSPACE}/(projects)/layout`]: "page",
  [`${WORKSPACE}/(settings)/layout`]: "settings",
  "(all)/settings/profile/layout": "settings",
} as const satisfies Record<string, "page" | "settings">;
export type TLobbyFrame = (typeof FRAMES)[keyof typeof FRAMES];

const isPlaza = (id: string) =>
  id.startsWith(`${WORKSPACE}/(projects)/plaza/`) || id.startsWith(`${WORKSPACE}/(layar-penuh)/`);
/** Old addresses of a workspace page. The others are sign-in and invitations. */
const isRedirect = ({ id, path }: RouteObject) =>
  !!id?.startsWith("routes/redirects/") && !!path?.startsWith(":workspaceSlug/");

/**
 * A router ticks off what it has loaded in the route's own `lazy` object. Shared, that empties it for
 * every other router: the next window that needs the route, and Space itself, would show nothing.
 */
const ownLazy = (route: RouteObject): RouteObject =>
  typeof route.lazy === "object" ? ({ ...route, lazy: { ...route.lazy } } as RouteObject) : route;

/** The routes a page window may show; anything else falls through to `Outside`. */
export function lobbyPageRoutes(
  routes: readonly RouteObject[],
  frames: Record<TLobbyFrame, ComponentType>,
  Outside: ComponentType
): RouteObject[] {
  const walk = (list: readonly RouteObject[], framed: boolean): RouteObject[] =>
    list.flatMap((route): RouteObject[] => {
      const id = route.id ?? "";
      if (isPlaza(id)) return [];
      if (OPENED.has(id)) return walk(route.children ?? [], framed);
      if (id in FRAMES) {
        const Component = frames[FRAMES[id as keyof typeof FRAMES]];
        return [{ id, Component, children: walk(route.children ?? [], true) }];
      }
      if (!framed && !isRedirect(route)) {
        if (route.children) return walk(route.children, false);
        // Sign-in, invitations and the like: named here, or `:workspaceSlug` would take them for a workspace.
        const named = route.path && route.path !== "*" && !route.path.startsWith(":workspaceSlug");
        return named ? [{ id, path: route.path, Component: Outside }] : [];
      }
      const own = ownLazy(route);
      if (own.index || !own.children) return [own];
      return [{ ...own, children: walk(own.children, framed) }];
    });
  return [
    ...walk(routes, false),
    { id: "lobby-god-mode", path: "god-mode/*", Component: Outside },
    { id: "lobby-outside", path: "*", Component: Outside },
  ];
}
