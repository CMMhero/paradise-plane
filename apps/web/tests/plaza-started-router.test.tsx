/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: halaman Space di dalam lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { StartedRouter } from "@/components/plaza/started-router";

const pageRouter = () =>
  createMemoryRouter([{ id: "page", path: "/", lazy: async () => ({ Component: () => <p>the page</p> }) }]);

describe("StartedRouter", () => {
  it("shows the fallback while the page's code loads", () => {
    const html = renderToStaticMarkup(<StartedRouter router={pageRouter()} fallback={<i>loading</i>} />);
    expect(html).toBe("<i>loading</i>");
  });

  it("shows a page whose router was ready before the window was drawn", async () => {
    const router = pageRouter();
    await new Promise<void>((done) => {
      router.subscribe((state) => state.initialized && done());
    });
    const html = renderToStaticMarkup(<StartedRouter router={router} fallback={<i>loading</i>} />);
    expect(html).toContain("the page");
  });
});
