/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useSyncExternalStore } from "react";
import { useAppWindowWidth } from "@plane/hooks";

const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};

/** [width, height] to lay out for. The width is the page's own window when it shows in the lobby. */
const useSize = () => {
  const height = useSyncExternalStore(
    onResize,
    () => window.innerHeight,
    () => 800
  );
  return [useAppWindowWidth(), height];
};

export default useSize;
