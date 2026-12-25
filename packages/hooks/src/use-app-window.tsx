/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: lebar jendela tempat halaman tampil
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

/**
 * Width of the window a page shows in, when that is not the browser's: a Space page in the lobby's
 * side panel. Null everywhere else. The CSS half is `window.css` of @plane/tailwind-config, where
 * `md:` and the like ask the same window.
 */
export const AppWindowContext = createContext<number | null>(null);

const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};

/** Width to lay a page out for: its own window's, else the browser's. */
export const useAppWindowWidth = (): number => {
  const own = useContext(AppWindowContext);
  const screen = useSyncExternalStore(
    onResize,
    () => window.innerWidth,
    () => 1280
  );
  return own ?? screen;
};

/** Whether the page's window is narrower than `px`. Renders again only when the answer changes. */
export const useNarrowerThan = (px: number): boolean => {
  const own = useContext(AppWindowContext);
  const narrow = useSyncExternalStore(
    onResize,
    useCallback(() => window.innerWidth < px, [px]),
    () => false
  );
  return own === null ? narrow : own < px;
};
