/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useSyncExternalStore } from "react";
import { useAppWindowWidth } from "@plane/hooks";

const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};

/**
 * [width, height] to lay out for. The width is the page's own window when it shows in the lobby. The same array until
 * one of them changes: effects depend on it (the sidebar closes itself when a narrow window changes size).
 */
const useSize = () => {
  const width = useAppWindowWidth();
  const height = useSyncExternalStore(
    onResize,
    () => window.innerHeight,
    () => 800
  );
  return useMemo(() => [width, height], [width, height]);
};

export default useSize;
