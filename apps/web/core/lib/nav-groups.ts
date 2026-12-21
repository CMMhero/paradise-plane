/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: menu yang digabung jadi satu entri sidebar
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Murni supaya bisa diuji tanpa store. Kelompoknya di `PARADISE_NAV_GROUPS`
 * (packages/constants/src/paradise-navigation.ts); alasannya di docs/menu-audit.md.
 */

import type { IWorkspaceSidebarNavigationItem } from "@plane/constants";
import { navGroupOf, WORKSPACE_SIDEBAR_NAVIGATION_ITEMS_BY_KEY } from "@plane/constants";
import { joinUrlPath } from "@plane/utils";

type TItem = IWorkspaceSidebarNavigationItem;

/** Full link of a sidebar item. Your work opens the person's own profile. */
export const navItemHref = (item: TItem, workspaceSlug: string, userId: string | undefined): string =>
  item.key === "your_work" && userId
    ? joinUrlPath(workspaceSlug, item.href, userId)
    : joinUrlPath(workspaceSlug, item.href);

/** `highlight` with or without the trailing slash the links carry. */
export const isNavItemActive = (item: TItem, pathname: string, href: string): boolean =>
  item.highlight(pathname, href) || item.highlight(`${pathname.replace(/\/+$/, "")}/`, href);

export type TNavGroup = {
  /** The first visible member, highlighted on every member's page. */
  item: TItem;
  /** Visible members in group order; tabs show when there are two or more. */
  members: TItem[];
};

/**
 * The sidebar entry for the group led by (or containing) `key`, or undefined when the person can
 * open none of its members. The entry takes the first visible member's key, label, icon and link.
 */
export const resolveNavGroup = (
  key: string,
  isVisible: (item: TItem) => boolean,
  hrefOf: (item: TItem) => string
): TNavGroup | undefined => {
  const members = navGroupOf(key)
    .map((k) => WORKSPACE_SIDEBAR_NAVIGATION_ITEMS_BY_KEY[k])
    .filter((item): item is TItem => !!item && isVisible(item));
  const [first, ...rest] = members;
  if (!first) return undefined;
  if (rest.length === 0) return { item: first, members };
  return {
    item: {
      ...first,
      highlight: (pathname, url) =>
        isNavItemActive(first, pathname, url) || rest.some((m) => isNavItemActive(m, pathname, hrefOf(m))),
    },
    members,
  };
};

/**
 * Whether a group entry sits in the sidebar: a row saved as unpinned hides a member, a missing
 * row means shown. The entry stays while any visible member is still pinned.
 */
export const isNavGroupPinned = (group: TNavGroup, isPinned: (key: string) => boolean): boolean =>
  group.members.some((member) => isPinned(member.key));
