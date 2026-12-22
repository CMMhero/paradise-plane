/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: a page opened from Favorites does not move the project list
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Opening a project page from the Favorites list must not scroll the sidebar to that project or light up its own
 * tab: the person is working from Favorites. The click records the target path; the project list and its tabs read
 * it while the page is still that path. Any other navigation moves the path on, which ends it.
 */

import { useEffect } from "react";
import { usePathname } from "next/navigation";

let openedPath: string | null = null;

/** The path of a link without query, hash or trailing slashes: Favorites links end in "/", the router's pathname does not. */
const pathOf = (href: string): string => {
  const path = (href.split(/[?#]/, 1)[0] ?? href).replace(/\/+$/, "");
  return path === "" ? "/" : path;
};

/** Called by a Favorites link's click, with the link's href. */
export function markFavoriteNavigation(href: string): void {
  openedPath = pathOf(href);
}

/** Whether `pathname` is a page the person opened from Favorites. */
export const isFavoriteNavigation = (pathname: string): boolean =>
  openedPath !== null && openedPath === pathOf(pathname);

/** True while the current page was opened from Favorites; clears itself once the person goes anywhere else. */
export function useOpenedFromFavorite(): boolean {
  const pathname = usePathname();
  useEffect(() => {
    if (openedPath !== null && openedPath !== pathOf(pathname)) openedPath = null;
  }, [pathname]);
  return isFavoriteNavigation(pathname);
}
