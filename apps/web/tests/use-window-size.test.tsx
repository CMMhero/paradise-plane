/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: ukuran jendela yang stabil
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import useSize from "@/hooks/use-window-size";

// The sidebar closes itself in an effect on this value. A new array per draw closed it on a phone as soon as it opened.
it("the size is the same value until the window changes", () => {
  const seen: number[][] = [];
  const Probe = () => {
    const [draw, setDraw] = useState(0);
    seen.push(useSize());
    if (draw < 2) setDraw(draw + 1);
    return null;
  };
  renderToStaticMarkup(<Probe />);
  expect(seen).toHaveLength(3);
  expect(seen[2]).toBe(seen[0]);
});
